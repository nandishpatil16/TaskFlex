"""Notifications, 2-day reminder sweep triggers, and live activity feed router."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user
from app.db import store, utc_now_iso
from app.services.reminders import get_deadline_radar, run_deadline_reminder_sweep


router = APIRouter(prefix="/api/notifications", tags=["notifications"])


@router.get("")
def list_notifications(current_user: dict = Depends(get_current_user)):
    uid = current_user["uid"]
    all_notifs = [
        n for n in store.list_collection("notifications") if n.get("recipientId") == uid
    ]
    all_notifs.sort(key=lambda n: n.get("createdAt", ""), reverse=True)
    unread_count = sum(1 for n in all_notifs if not n.get("read", False))

    activity = store.list_collection("activity_logs")
    activity.sort(key=lambda a: a.get("createdAt", ""), reverse=True)

    return {
        "notifications": all_notifs[:60],
        "unreadCount": unread_count,
        "deadlineRadar": get_deadline_radar(current_user),
        "activityFeed": activity[:25],
    }


@router.post("/check-deadlines")
def check_deadlines(current_user: dict = Depends(get_current_user)):
    result = run_deadline_reminder_sweep()
    return result


@router.patch("/{notif_id}/read")
def mark_notification_read(notif_id: str, current_user: dict = Depends(get_current_user)):
    notif = store.get_doc("notifications", notif_id)
    if not notif or notif.get("recipientId") != current_user["uid"]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")

    updated = store.update_doc("notifications", notif_id, {"read": True, "readAt": utc_now_iso()})
    return {"notification": updated}


@router.post("/read-all")
def mark_all_read(current_user: dict = Depends(get_current_user)):
    uid = current_user["uid"]
    now_iso = utc_now_iso()
    count = 0
    for n in store.list_collection("notifications"):
        if n.get("recipientId") == uid and not n.get("read", False):
            store.update_doc("notifications", n["id"], {"read": True, "readAt": now_iso})
            count += 1
    return {"markedRead": count}
