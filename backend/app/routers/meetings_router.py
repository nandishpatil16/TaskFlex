"""Dedicated Meeting Dashboard & Instant 10-Minute Hall Summons router."""

from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user, require_manager
from app.db import new_id, store, utc_now_iso
from app.models import MeetingAckRequest, MeetingCreateRequest, UrgentHallMeetingRequest


router = APIRouter(prefix="/api/meetings", tags=["meetings"])


def _active_employees() -> list[dict]:
    return [
        u
        for u in store.list_collection("users")
        if u.get("role") == "employee" and u.get("active", True)
    ]


@router.get("")
def list_meetings(current_user: dict = Depends(get_current_user)):
    meetings = store.list_collection("meetings")
    users_map = {u["uid"]: u for u in store.list_collection("users")}

    enriched = []
    for m in meetings:
        attendees = [
            {
                "uid": uid,
                "displayName": users_map[uid].get("displayName", "Unknown"),
                "jobTitle": users_map[uid].get("jobTitle", ""),
                "team": users_map[uid].get("team", "Engineering"),
                "ack": (m.get("acks") or {}).get(uid),
            }
            for uid in m.get("attendeeIds", [])
            if uid in users_map
        ]
        teams = sorted({a["team"] for a in attendees if a.get("team")})
        org = users_map.get(m.get("organizerId", ""), {})
        enriched.append(
            {
                **m,
                "organizerName": org.get("displayName", "Manager"),
                "attendees": attendees,
                "teams": teams,
            }
        )

    enriched.sort(key=lambda m: m.get("urgentSentAt") or m.get("createdAt", ""), reverse=True)
    return {"meetings": enriched}


@router.post("")
def create_meeting(payload: MeetingCreateRequest, manager: dict = Depends(require_manager)):
    now_iso = utc_now_iso()
    mid = new_id("mtg")
    attendee_ids = payload.attendeeIds or [e["uid"] for e in _active_employees()]

    doc = {
        "id": mid,
        "title": payload.title.strip(),
        "agenda": payload.agenda.strip(),
        "scheduledAt": payload.scheduledAt,
        "location": payload.location.strip(),
        "attendeeIds": attendee_ids,
        "organizerId": manager["uid"],
        "urgentSentAt": None,
        "isUrgentHallCall": False,
        "acks": {},
        "createdAt": now_iso,
    }
    store.set_doc("meetings", mid, doc)

    if payload.notifyImmediately:
        for uid in attendee_ids:
            store.create_notification(
                recipient_id=uid,
                notif_type="meeting_scheduled",
                title=f"Meeting scheduled: {doc['title']}",
                message=f"{manager['displayName']} scheduled '{doc['title']}' at {doc['location']} ({doc['scheduledAt'][:16].replace('T', ' ')}).",
                link_view="meetings",
                entity_id=mid,
                priority="normal",
            )

    store.log_activity(manager["uid"], manager["displayName"], "meeting_scheduled", f"Scheduled '{doc['title']}' at {doc['location']}.", "meeting", mid)
    return {"meeting": doc}


@router.post("/urgent-hall-summon")
def urgent_hall_summon(payload: UrgentHallMeetingRequest, manager: dict = Depends(require_manager)):
    """One-click Manager broadcast: 'Come to meeting in the hall in 10 minutes'."""
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat().replace("+00:00", "Z")
    start_iso = (now + timedelta(minutes=payload.minutesUntilStart)).isoformat().replace("+00:00", "Z")
    attendee_ids = payload.attendeeIds or [e["uid"] for e in _active_employees()]

    mid = new_id("mtg")
    doc = {
        "id": mid,
        "title": f"URGENT HALL MEETING: {payload.topic.strip()}",
        "agenda": f"Immediate team sync requested by {manager['displayName']}. Please assemble at {payload.hall.strip()} within {payload.minutesUntilStart} minutes.",
        "scheduledAt": start_iso,
        "location": payload.hall.strip(),
        "attendeeIds": attendee_ids,
        "organizerId": manager["uid"],
        "urgentSentAt": now_iso,
        "minutesUntilStart": payload.minutesUntilStart,
        "isUrgentHallCall": True,
        "acks": {},
        "createdAt": now_iso,
    }
    store.set_doc("meetings", mid, doc)

    for uid in attendee_ids:
        store.create_notification(
            recipient_id=uid,
            notif_type="meeting_urgent_10min",
            title=f"URGENT: Come to {payload.hall.strip()} in {payload.minutesUntilStart} minutes!",
            message=f"{manager['displayName']} called an immediate meeting '{payload.topic.strip()}' in {payload.hall.strip()}. Starts in {payload.minutesUntilStart} mins.",
            link_view="meetings",
            entity_id=mid,
            priority="critical",
            extra={
                "hall": payload.hall.strip(),
                "startsAt": start_iso,
                "minutesUntilStart": payload.minutesUntilStart,
            },
        )

    store.log_activity(
        manager["uid"],
        manager["displayName"],
        "meeting_urgent_10min",
        f"Summoned {len(attendee_ids)} employees to {payload.hall.strip()} in {payload.minutesUntilStart} minutes.",
        "meeting",
        mid,
    )
    return {"meeting": doc, "notifiedCount": len(attendee_ids)}


@router.post("/{meeting_id}/notify-10min")
def trigger_10min_for_meeting(meeting_id: str, manager: dict = Depends(require_manager)):
    """Trigger the 10-minute hall alert for an existing scheduled meeting."""
    meeting = store.get_doc("meetings", meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found.")

    now = datetime.now(timezone.utc)
    now_iso = now.isoformat().replace("+00:00", "Z")
    start_iso = (now + timedelta(minutes=10)).isoformat().replace("+00:00", "Z")
    attendee_ids = meeting.get("attendeeIds") or [e["uid"] for e in _active_employees()]

    updated = store.update_doc(
        "meetings",
        meeting_id,
        {
            "urgentSentAt": now_iso,
            "scheduledAt": start_iso,
            "minutesUntilStart": 10,
            "isUrgentHallCall": True,
        },
    )

    for uid in attendee_ids:
        store.create_notification(
            recipient_id=uid,
            notif_type="meeting_urgent_10min",
            title=f"URGENT: Come to {meeting['location']} in 10 minutes!",
            message=f"{manager['displayName']} is starting '{meeting['title']}' in {meeting['location']} in 10 minutes. Please join now.",
            link_view="meetings",
            entity_id=meeting_id,
            priority="critical",
            extra={
                "hall": meeting["location"],
                "startsAt": start_iso,
                "minutesUntilStart": 10,
            },
        )

    store.log_activity(
        manager["uid"],
        manager["displayName"],
        "meeting_urgent_10min",
        f"Sent 10-minute hall call for '{meeting['title']}' ({meeting['location']}).",
        "meeting",
        meeting_id,
    )
    return {"meeting": updated, "notifiedCount": len(attendee_ids)}


@router.post("/{meeting_id}/ack")
def acknowledge_meeting(meeting_id: str, payload: MeetingAckRequest, current_user: dict = Depends(get_current_user)):
    meeting = store.get_doc("meetings", meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found.")

    acks = dict(meeting.get("acks") or {})
    acks[current_user["uid"]] = {
        "status": payload.status,
        "note": payload.note.strip(),
        "displayName": current_user["displayName"],
        "updatedAt": utc_now_iso(),
    }
    updated = store.update_doc("meetings", meeting_id, {"acks": acks})

    # Notify manager of RSVP
    org_id = meeting.get("organizerId", "mgr_elena")
    if org_id != current_user["uid"]:
        label = payload.status.replace("_", " ").title()
        store.create_notification(
            recipient_id=org_id,
            notif_type="meeting_rsvp",
            title=f"{current_user['displayName']}: {label}",
            message=f"Responded to '{meeting['title']}'" + (f" — {payload.note.strip()}" if payload.note.strip() else "."),
            link_view="meetings",
            entity_id=meeting_id,
            priority="normal",
        )

    return {"meeting": updated}


@router.delete("/{meeting_id}")
def delete_meeting(meeting_id: str, manager: dict = Depends(require_manager)):
    meeting = store.get_doc("meetings", meeting_id)
    if not meeting:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting not found.")
    store.delete_doc("meetings", meeting_id)
    return {"deleted": True}
