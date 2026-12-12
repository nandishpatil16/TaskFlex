"""Firebase Cloud Functions (2nd Gen) for automated 2-day deadline sweeps and urgent meeting triggers."""

from datetime import datetime, timezone
import os
from firebase_admin import firestore, initialize_app
from firebase_functions import firestore_fn, scheduler_fn


initialize_app()


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


@scheduler_fn.on_schedule(schedule="every 6 hours")
def scheduled_deadline_reminders(event: scheduler_fn.ScheduledEvent) -> None:
    """Scan Firestore tasks & projects every 6 hours and dispatch 2-day, 1-day, today & overdue alerts."""
    db = firestore.client()
    now = datetime.now(timezone.utc)
    tasks_snap = db.collection("tasks").where("status", "!=", "done").stream()

    for doc in tasks_snap:
        task = doc.to_dict() or {}
        due_raw = task.get("dueDate")
        if not due_raw:
            continue
        try:
            due_dt = datetime.fromisoformat(due_raw.replace("Z", "+00:00")).astimezone(timezone.utc)
        except Exception:
            continue

        days_left = (due_dt.date() - now.date()).days
        if days_left > 2:
            continue

        assignee_id = task.get("assigneeId")
        if not assignee_id:
            continue

        due_day = due_dt.date().isoformat()
        if days_left == 2:
            kind, notif_type, prefix, prio = "two_day", "deadline_upcoming", "2-Day Deadline Reminder", "high"
        elif days_left == 1:
            kind, notif_type, prefix, prio = "one_day", "deadline_tomorrow", "Due Tomorrow", "urgent"
        elif days_left == 0:
            kind, notif_type, prefix, prio = "due_today", "deadline_today", "Due Today", "urgent"
        else:
            kind, notif_type, prefix, prio = "overdue", "deadline_overdue", f"Overdue ({abs(days_left)}d late)", "critical"

        log_id = f"task:{doc.id}:{kind}:{assignee_id}:{due_day}"
        log_ref = db.collection("reminder_logs").document(log_id)
        if log_ref.get().exists:
            continue

        log_ref.set(
            {
                "entityType": "task",
                "entityId": doc.id,
                "kind": kind,
                "recipientId": assignee_id,
                "dueDate": due_day,
                "claimedAt": _utc_now_iso(),
            }
        )
        db.collection("notifications").add(
            {
                "recipientId": assignee_id,
                "type": notif_type,
                "title": f"{prefix}: {task.get('title', 'Task')}",
                "message": f"Task '{task.get('title', '')}' due {due_day}. Current progress: {task.get('progress', 0)}%.",
                "linkView": "tasks",
                "entityId": doc.id,
                "priority": prio,
                "read": False,
                "readAt": None,
                "createdAt": _utc_now_iso(),
            }
        )


@firestore_fn.on_document_created(document="meetings/{meetingId}")
def on_urgent_meeting_created(event: firestore_fn.Event[firestore_fn.DocumentSnapshot | None]) -> None:
    """Broadcast push-ready Firestore notifications when a manager triggers an urgent 10-min hall summon."""
    if not event.data:
        return
    meeting = event.data.to_dict() or {}
    if not meeting.get("isUrgentHallCall"):
        return

    db = firestore.client()
    hall = meeting.get("location", "Main Conference Hall")
    mins = meeting.get("minutesUntilStart", 10)
    for uid in meeting.get("attendeeIds", []):
        db.collection("notifications").add(
            {
                "recipientId": uid,
                "type": "meeting_urgent_10min",
                "title": f"URGENT: Come to {hall} in {mins} minutes!",
                "message": meeting.get("agenda", "Immediate meeting requested by Manager."),
                "linkView": "meetings",
                "entityId": event.params["meetingId"],
                "priority": "critical",
                "read": False,
                "readAt": None,
                "createdAt": _utc_now_iso(),
            }
        )
