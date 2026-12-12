"""2-Day Advance Deadline Reminder Engine & Deadline Risk Radar."""

from datetime import datetime, timezone
from typing import Any, Optional

from app.db import store


def _parse_iso(dt_str: Optional[str]) -> Optional[datetime]:
    if not dt_str:
        return None
    try:
        cleaned = dt_str.replace("Z", "+00:00")
        parsed = datetime.fromisoformat(cleaned)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except Exception:
        return None


def compute_days_remaining(due_str: Optional[str], now: Optional[datetime] = None) -> Optional[int]:
    due_dt = _parse_iso(due_str)
    if not due_dt:
        return None
    ref = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    return (due_dt.date() - ref.date()).days


def _claim_reminder(
    entity_type: str,
    entity_id: str,
    kind: str,
    recipient_id: str,
    due_day: str,
) -> bool:
    key = f"{entity_type}:{entity_id}:{kind}:{recipient_id}:{due_day}"
    if store.get_doc("reminder_logs", key) is not None:
        return False
    store.set_doc(
        "reminder_logs",
        key,
        {
            "id": key,
            "entityType": entity_type,
            "entityId": entity_id,
            "kind": kind,
            "recipientId": recipient_id,
            "dueDate": due_day,
            "claimedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        },
    )
    return True


def run_deadline_reminder_sweep(now: Optional[datetime] = None) -> dict[str, Any]:
    """Scan all active tasks and projects and emit reminders starting 2 days before deadline."""
    ref = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    tasks = store.list_collection("tasks")
    projects = {p["id"]: p for p in store.list_collection("projects")}
    created_notifications: list[dict[str, Any]] = []

    for task in tasks:
        if task.get("status") == "done":
            continue
        days_left = compute_days_remaining(task.get("dueDate"), ref)
        if days_left is None or days_left > 2:
            continue

        due_dt = _parse_iso(task.get("dueDate"))
        due_day = due_dt.date().isoformat() if due_dt else "unknown"
        assignee_id = task.get("assigneeId")
        project = projects.get(task.get("projectId", ""), {})
        manager_id = project.get("managerId") or task.get("createdBy") or "mgr_elena"

        if days_left == 2:
            kind = "two_day"
            notif_type = "deadline_upcoming"
            title = f"2-Day Deadline Reminder: {task['title']}"
            msg = f"Task '{task['title']}' is due in 2 days ({due_day}). Current progress: {task.get('progress', 0)}%."
            priority = "high"
        elif days_left == 1:
            kind = "one_day"
            notif_type = "deadline_tomorrow"
            title = f"Due Tomorrow: {task['title']}"
            msg = f"Deadline is tomorrow ({due_day}) for '{task['title']}'. Please finalize deliverables."
            priority = "urgent"
        elif days_left == 0:
            kind = "due_today"
            notif_type = "deadline_today"
            title = f"Due Today: {task['title']}"
            msg = f"Task '{task['title']}' is due today ({due_day}). Update progress or submit completion report."
            priority = "urgent"
        else:
            kind = "overdue"
            notif_type = "deadline_overdue"
            title = f"Overdue Task ({abs(days_left)}d late): {task['title']}"
            msg = f"Task '{task['title']}' passed its deadline ({due_day}). Please update status or report blockers."
            priority = "critical"

        recipients = []
        if assignee_id:
            recipients.append(assignee_id)
        if kind in ("due_today", "overdue") and manager_id and manager_id not in recipients:
            recipients.append(manager_id)

        for rid in recipients:
            if _claim_reminder("task", task["id"], kind, rid, due_day):
                notif = store.create_notification(
                    recipient_id=rid,
                    notif_type=notif_type,
                    title=title,
                    message=msg,
                    link_view="tasks",
                    entity_id=task["id"],
                    priority=priority,
                )
                created_notifications.append(notif)

    # Also check project-level deadlines at T-2, T-1, T-0, overdue
    for project in projects.values():
        if project.get("status") == "completed":
            continue
        days_left = compute_days_remaining(project.get("deadline"), ref)
        if days_left is None or days_left > 2:
            continue

        due_dt = _parse_iso(project.get("deadline"))
        due_day = due_dt.date().isoformat() if due_dt else "unknown"
        proj_tasks = [t for t in tasks if t.get("projectId") == project["id"] and t.get("status") != "done"]
        if not proj_tasks:
            continue

        if days_left == 2:
            kind, notif_type, prefix, prio = "two_day", "deadline_upcoming", "Project deadline in 2 days", "high"
        elif days_left == 1:
            kind, notif_type, prefix, prio = "one_day", "deadline_tomorrow", "Project deadline tomorrow", "urgent"
        elif days_left == 0:
            kind, notif_type, prefix, prio = "due_today", "deadline_today", "Project deadline today", "urgent"
        else:
            kind, notif_type, prefix, prio = "overdue", "deadline_overdue", "Project overdue", "critical"

        involved = {project.get("managerId", "mgr_elena")}
        for t in proj_tasks:
            if t.get("assigneeId"):
                involved.add(t["assigneeId"])

        for rid in involved:
            if _claim_reminder("project", project["id"], kind, rid, due_day):
                notif = store.create_notification(
                    recipient_id=rid,
                    notif_type=notif_type,
                    title=f"{prefix}: {project['title']}",
                    message=f"Project '{project['title']}' target deadline is {due_day}. {len(proj_tasks)} task(s) remain open.",
                    link_view="projects",
                    entity_id=project["id"],
                    priority=prio,
                )
                created_notifications.append(notif)

    return {
        "checkedAt": ref.isoformat().replace("+00:00", "Z"),
        "newRemindersSent": len(created_notifications),
        "notifications": created_notifications,
    }


def get_deadline_radar(user: dict, now: Optional[datetime] = None) -> list[dict[str, Any]]:
    """Return active tasks within <= 2 days of deadline or overdue for quick visibility."""
    ref = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
    tasks = store.list_collection("tasks")
    projects = {p["id"]: p.get("title", "") for p in store.list_collection("projects")}
    users = {u["uid"]: u.get("displayName", "Unknown") for u in store.list_collection("users")}
    alerts: list[dict[str, Any]] = []

    for task in tasks:
        if task.get("status") == "done":
            continue
        if user.get("role") != "manager" and task.get("assigneeId") != user.get("uid"):
            continue
        days_left = compute_days_remaining(task.get("dueDate"), ref)
        if days_left is None or days_left > 2:
            continue

        if days_left < 0:
            urgency = "overdue"
            label = f"Overdue by {abs(days_left)}d"
        elif days_left == 0:
            urgency = "today"
            label = "Due Today"
        elif days_left == 1:
            urgency = "tomorrow"
            label = "Due Tomorrow"
        else:
            urgency = "two_days"
            label = "Due in 2 Days"

        alerts.append(
            {
                "taskId": task["id"],
                "title": task["title"],
                "projectId": task.get("projectId"),
                "projectTitle": projects.get(task.get("projectId", ""), ""),
                "assigneeId": task.get("assigneeId"),
                "assigneeName": users.get(task.get("assigneeId", ""), "Unassigned"),
                "dueDate": task.get("dueDate"),
                "progress": task.get("progress", 0),
                "status": task.get("status"),
                "daysLeft": days_left,
                "urgency": urgency,
                "label": label,
            }
        )

    alerts.sort(key=lambda a: (a["daysLeft"], a["progress"]))
    return alerts
