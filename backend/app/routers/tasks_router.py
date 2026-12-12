"""Tasks CRUD, live progress percentage updates, and comments router."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from typing import Optional

from app.auth import get_current_user, require_manager
from app.db import new_id, store, utc_now_iso
from app.models import TaskCreateRequest, TaskUpdateRequest
from app.services.reminders import compute_days_remaining, run_deadline_reminder_sweep


router = APIRouter(prefix="/api/tasks", tags=["tasks"])


def _enrich_task(task: dict, projects_map: dict[str, dict], users_map: dict[str, dict]) -> dict:
    proj = projects_map.get(task.get("projectId", ""), {})
    assignee = users_map.get(task.get("assigneeId", ""), {})
    days_left = compute_days_remaining(task.get("dueDate"))
    return {
        **task,
        "projectTitle": proj.get("title", "Unknown Project"),
        "assigneeName": assignee.get("displayName", "Unassigned"),
        "assigneeTitle": assignee.get("jobTitle", ""),
        "assigneeAvatarStatus": assignee.get("availabilityStatus", "available"),
        "daysRemaining": days_left,
        "isDeadlineAlert": task.get("status") != "done" and days_left is not None and days_left <= 2,
    }


@router.get("")
def list_tasks(
    project_id: Optional[str] = Query(default=None),
    assignee_id: Optional[str] = Query(default=None),
    mine_only: bool = Query(default=False),
    current_user: dict = Depends(get_current_user),
):
    tasks = store.list_collection("tasks")
    projects_map = {p["id"]: p for p in store.list_collection("projects")}
    users_map = {u["uid"]: u for u in store.list_collection("users")}

    if project_id:
        tasks = [t for t in tasks if t.get("projectId") == project_id]
    if assignee_id:
        tasks = [t for t in tasks if t.get("assigneeId") == assignee_id]
    if mine_only:
        tasks = [t for t in tasks if t.get("assigneeId") == current_user["uid"]]

    enriched = [_enrich_task(t, projects_map, users_map) for t in tasks]
    enriched.sort(key=lambda t: (t.get("status") == "done", t.get("dueDate", "")))
    return {"tasks": enriched}


@router.post("")
def create_task(payload: TaskCreateRequest, manager: dict = Depends(require_manager)):
    project = store.get_doc("projects", payload.projectId)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    assignee = store.get_doc("users", payload.assigneeId)
    if not assignee:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignee not found.")

    now_iso = utc_now_iso()
    tid = new_id("task")
    doc = {
        "id": tid,
        "projectId": payload.projectId,
        "stage": payload.stage,
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "priority": payload.priority,
        "status": "todo",
        "progress": 0,
        "assigneeId": payload.assigneeId,
        "dueDate": payload.dueDate,
        "requiredSkills": payload.requiredSkills,
        "estimatedHours": payload.estimatedHours,
        "assignmentReason": "Added by Manager",
        "comments": [],
        "createdBy": manager["uid"],
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    store.set_doc("tasks", tid, doc)
    store.create_notification(
        recipient_id=payload.assigneeId,
        notif_type="task_assigned",
        title=f"New task assigned: {doc['title']}",
        message=f"{manager['displayName']} assigned you '{doc['title']}' in {project['title']}.",
        link_view="tasks",
        entity_id=tid,
        priority="high",
    )
    store.log_activity(manager["uid"], manager["displayName"], "task_created", f"Added task '{doc['title']}' to {project['title']}.", "task", tid)
    run_deadline_reminder_sweep()

    projects_map = {p["id"]: p for p in store.list_collection("projects")}
    users_map = {u["uid"]: u for u in store.list_collection("users")}
    return {"task": _enrich_task(doc, projects_map, users_map)}


@router.patch("/{task_id}")
def update_task(task_id: str, payload: TaskUpdateRequest, current_user: dict = Depends(get_current_user)):
    task = store.get_doc("tasks", task_id)
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found.")

    is_manager = current_user.get("role") == "manager"
    if not is_manager and task.get("assigneeId") != current_user.get("uid"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Employees can only update tasks assigned to them.",
        )

    updates: dict = {"updatedAt": utc_now_iso()}

    if is_manager:
        if payload.title is not None:
            updates["title"] = payload.title.strip()
        if payload.description is not None:
            updates["description"] = payload.description.strip()
        if payload.priority is not None:
            updates["priority"] = payload.priority
        if payload.assigneeId is not None:
            updates["assigneeId"] = payload.assigneeId
        if payload.dueDate is not None:
            updates["dueDate"] = payload.dueDate
    else:
        # Reject manager-only field edits if an employee tries to reassign/re-deadline
        if payload.assigneeId is not None or payload.dueDate is not None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only managers can reassign tasks or alter deadlines.",
            )

    new_status = payload.status if payload.status is not None else task.get("status", "todo")
    new_progress = payload.progress if payload.progress is not None else task.get("progress", 0)

    if payload.status == "done":
        new_progress = 100
    elif payload.progress == 100 and payload.status is None:
        new_status = "done"
    elif payload.progress is not None and 0 < payload.progress < 100 and new_status == "todo":
        new_status = "in_progress"
    elif payload.status == "todo" and payload.progress is None:
        new_progress = 0

    updates["status"] = new_status
    updates["progress"] = new_progress

    if payload.comment and payload.comment.strip():
        comments = list(task.get("comments", []))
        comments.append(
            {
                "id": new_id("c"),
                "authorId": current_user["uid"],
                "authorName": current_user["displayName"],
                "text": payload.comment.strip(),
                "createdAt": utc_now_iso(),
            }
        )
        updates["comments"] = comments

    updated = store.update_doc("tasks", task_id, updates)

    # Sync project completion status automatically
    project = store.get_doc("projects", task.get("projectId", ""))
    if project:
        p_tasks = [t for t in store.list_collection("tasks") if t.get("projectId") == project["id"]]
        if p_tasks and all(t.get("status") == "done" for t in p_tasks):
            store.update_doc("projects", project["id"], {"status": "completed", "updatedAt": utc_now_iso()})
        elif project.get("status") == "completed":
            store.update_doc("projects", project["id"], {"status": "active", "updatedAt": utc_now_iso()})

        # Notify manager when employee finishes a task or marks blocked
        if not is_manager and new_status in ("done", "blocked") and new_status != task.get("status"):
            mgr_id = project.get("managerId", "mgr_elena")
            verb = "completed (100%)" if new_status == "done" else "flagged as BLOCKED"
            store.create_notification(
                recipient_id=mgr_id,
                notif_type="task_update",
                title=f"{current_user['displayName']} {verb}: {updated['title']}",
                message=f"Project '{project['title']}' task '{updated['title']}' is now {new_status.replace('_', ' ')} ({new_progress}%).",
                link_view="tasks",
                entity_id=task_id,
                priority="urgent" if new_status == "blocked" else "normal",
            )

    store.log_activity(
        current_user["uid"],
        current_user["displayName"],
        "task_progress",
        f"Updated '{updated['title']}' -> {new_status.replace('_', ' ')} ({new_progress}%).",
        "task",
        task_id,
    )

    projects_map = {p["id"]: p for p in store.list_collection("projects")}
    users_map = {u["uid"]: u for u in store.list_collection("users")}
    return {"task": _enrich_task(updated, projects_map, users_map)}
