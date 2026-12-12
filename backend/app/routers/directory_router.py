"""Employee Directory, Workload Intelligence, Availability, and Direct Contact router."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user, sanitize_user
from app.db import new_id, store, utc_now_iso
from app.models import AvailabilityUpdate, DirectMessageRequest, ProfileUpdate


router = APIRouter(prefix="/api/directory", tags=["directory"])


@router.get("")
def list_directory(current_user: dict = Depends(get_current_user)):
    users = [u for u in store.list_collection("users") if u.get("active", True)]
    tasks = store.list_collection("tasks")

    members = []
    for u in users:
        uid = u["uid"]
        u_tasks = [t for t in tasks if t.get("assigneeId") == uid]
        active_tasks = [t for t in u_tasks if t.get("status") != "done"]
        done_tasks = [t for t in u_tasks if t.get("status") == "done"]
        blocked_tasks = [t for t in u_tasks if t.get("status") == "blocked"]
        avg_progress = round(sum(int(t.get("progress", 0)) for t in u_tasks) / len(u_tasks)) if u_tasks else 0
        workload_pct = min(100, len(active_tasks) * 28)

        clean = sanitize_user(u)
        members.append(
            {
                **clean,
                "stats": {
                    "totalTasks": len(u_tasks),
                    "activeTasks": len(active_tasks),
                    "doneTasks": len(done_tasks),
                    "blockedTasks": len(blocked_tasks),
                    "avgProgress": avg_progress,
                    "workloadPct": workload_pct,
                },
            }
        )

    members.sort(key=lambda m: (m.get("role") != "manager", m.get("displayName", "")))
    return {"members": members}


@router.patch("/me/availability")
def update_my_availability(payload: AvailabilityUpdate, current_user: dict = Depends(get_current_user)):
    updated = store.update_doc(
        "users",
        current_user["uid"],
        {"availabilityStatus": payload.availabilityStatus, "updatedAt": utc_now_iso()},
    )
    return {"user": sanitize_user(updated)}


@router.patch("/me/profile")
def update_my_profile(payload: ProfileUpdate, current_user: dict = Depends(get_current_user)):
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    updates["updatedAt"] = utc_now_iso()
    updated = store.update_doc("users", current_user["uid"], updates)
    return {"user": sanitize_user(updated)}


@router.get("/messages")
def list_direct_messages(current_user: dict = Depends(get_current_user)):
    uid = current_user["uid"]
    msgs = [
        m
        for m in store.list_collection("direct_messages")
        if m.get("senderId") == uid or m.get("recipientId") == uid
    ]
    msgs.sort(key=lambda m: m.get("createdAt", ""), reverse=True)
    return {"messages": msgs}


@router.post("/messages")
def send_direct_message(payload: DirectMessageRequest, current_user: dict = Depends(get_current_user)):
    recipient = store.get_doc("users", payload.recipientId)
    if not recipient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Recipient not found.")

    mid = new_id("msg")
    now_iso = utc_now_iso()
    doc = {
        "id": mid,
        "senderId": current_user["uid"],
        "senderName": current_user["displayName"],
        "senderRole": current_user["role"],
        "recipientId": recipient["uid"],
        "recipientName": recipient["displayName"],
        "subject": payload.subject.strip() or "Direct Message",
        "message": payload.message.strip(),
        "urgent": payload.urgent,
        "createdAt": now_iso,
    }
    store.set_doc("direct_messages", mid, doc)

    store.create_notification(
        recipient_id=recipient["uid"],
        notif_type="direct_message",
        title=f"{'[URGENT] ' if payload.urgent else ''}Direct message from {current_user['displayName']}",
        message=f"{doc['subject']}: {doc['message'][:140]}",
        link_view="directory",
        entity_id=mid,
        priority="urgent" if payload.urgent else "normal",
    )
    return {"message": doc}
