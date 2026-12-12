"""Projects, intelligent workflow division, and round-graph completion analytics router."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user, require_manager
from app.db import new_id, store, utc_now_iso
from app.models import ProjectCreateRequest, WorkflowPreviewRequest
from app.services.reminders import get_deadline_radar, run_deadline_reminder_sweep
from app.services.workflow_engine import generate_workflow_plan


router = APIRouter(prefix="/api/projects", tags=["projects"])


def _enrich_project(project: dict, all_tasks: list[dict], users_map: dict[str, dict]) -> dict:
    p_tasks = [t for t in all_tasks if t.get("projectId") == project["id"]]
    total = len(p_tasks)
    done_count = sum(1 for t in p_tasks if t.get("status") == "done")
    in_progress_count = sum(1 for t in p_tasks if t.get("status") in ("in_progress", "review"))
    blocked_count = sum(1 for t in p_tasks if t.get("status") == "blocked")
    todo_count = sum(1 for t in p_tasks if t.get("status") == "todo")

    completion_pct = round(sum(int(t.get("progress", 0)) for t in p_tasks) / total) if total > 0 else 0

    assignee_ids = list({t.get("assigneeId") for t in p_tasks if t.get("assigneeId")})
    assignees = [
        {
            "uid": uid,
            "displayName": users_map[uid].get("displayName", "Unknown"),
            "jobTitle": users_map[uid].get("jobTitle", ""),
            "availabilityStatus": users_map[uid].get("availabilityStatus", "available"),
        }
        for uid in assignee_ids
        if uid in users_map
    ]

    return {
        **project,
        "completionPct": completion_pct,
        "taskStats": {
            "total": total,
            "done": done_count,
            "inProgress": in_progress_count,
            "blocked": blocked_count,
            "todo": todo_count,
        },
        "assignees": assignees,
    }


@router.get("")
def list_projects(current_user: dict = Depends(get_current_user)):
    all_projects = store.list_collection("projects")
    all_tasks = store.list_collection("tasks")
    users_map = {u["uid"]: u for u in store.list_collection("users")}

    enriched = [_enrich_project(p, all_tasks, users_map) for p in all_projects]
    enriched.sort(key=lambda p: p.get("deadline", ""))

    # Overall organization metrics for round donut charts visible to everyone
    total_tasks = len(all_tasks)
    overall_pct = round(sum(int(t.get("progress", 0)) for t in all_tasks) / total_tasks) if total_tasks > 0 else 0
    done_tasks = sum(1 for t in all_tasks if t.get("status") == "done")
    in_progress_tasks = sum(1 for t in all_tasks if t.get("status") in ("in_progress", "review"))
    blocked_tasks = sum(1 for t in all_tasks if t.get("status") == "blocked")
    todo_tasks = sum(1 for t in all_tasks if t.get("status") == "todo")

    return {
        "projects": enriched,
        "summary": {
            "totalProjects": len(enriched),
            "overallCompletionPct": overall_pct,
            "totalTasks": total_tasks,
            "doneTasks": done_tasks,
            "inProgressTasks": in_progress_tasks,
            "blockedTasks": blocked_tasks,
            "todoTasks": todo_tasks,
        },
        "deadlineRadar": get_deadline_radar(current_user),
    }


@router.post("/preview-workflow")
def preview_workflow(payload: WorkflowPreviewRequest, manager: dict = Depends(require_manager)):
    plan = generate_workflow_plan(
        title=payload.title,
        description=payload.description,
        deadline_str=payload.deadline,
        start_date_str=payload.startDate,
        category=payload.category,
        priority=payload.priority,
        required_skills=payload.requiredSkills,
    )
    return {"plan": plan}


@router.post("")
def create_project(payload: ProjectCreateRequest, manager: dict = Depends(require_manager)):
    now_iso = utc_now_iso()
    project_id = new_id("proj")

    if payload.tasks is not None and len(payload.tasks) > 0:
        draft_tasks = [t.model_dump() for t in payload.tasks]
        detected_category = payload.category or "Custom Workflow"
    elif payload.autoDivide:
        plan = generate_workflow_plan(
            title=payload.title,
            description=payload.description,
            deadline_str=payload.deadline,
            start_date_str=payload.startDate,
            category=payload.category,
            priority=payload.priority,
            required_skills=payload.requiredSkills,
        )
        draft_tasks = plan["tasks"]
        detected_category = payload.category or plan["blueprintLabel"]
    else:
        draft_tasks = []
        detected_category = payload.category or "General"

    project_doc = {
        "id": project_id,
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "category": detected_category,
        "priority": payload.priority,
        "status": "active",
        "startDate": payload.startDate or now_iso,
        "deadline": payload.deadline,
        "requiredSkills": payload.requiredSkills,
        "managerId": manager["uid"],
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    store.set_doc("projects", project_id, project_doc)

    created_tasks = []
    notified_assignees = set()
    for t in draft_tasks:
        tid = new_id("task")
        task_doc = {
            "id": tid,
            "projectId": project_id,
            "stage": t.get("stage", "Engineering"),
            "title": t["title"].strip(),
            "description": t.get("description", "").strip(),
            "priority": t.get("priority", payload.priority),
            "status": "todo",
            "progress": 0,
            "assigneeId": t["assigneeId"],
            "dueDate": t["dueDate"],
            "requiredSkills": t.get("requiredSkills", []),
            "estimatedHours": int(t.get("estimatedHours", 8)),
            "assignmentReason": t.get("assignmentReason", "Assigned by Manager"),
            "comments": [],
            "createdBy": manager["uid"],
            "createdAt": now_iso,
            "updatedAt": now_iso,
        }
        store.set_doc("tasks", tid, task_doc)
        created_tasks.append(task_doc)

        if t["assigneeId"] not in notified_assignees:
            notified_assignees.add(t["assigneeId"])
            store.create_notification(
                recipient_id=t["assigneeId"],
                notif_type="task_assigned",
                title=f"New project workflow assigned: {payload.title}",
                message=f"{manager['displayName']} divided '{payload.title}' and assigned you '{task_doc['title']}' (due {task_doc['dueDate'][:10]}).",
                link_view="tasks",
                entity_id=tid,
                priority="high",
            )

    store.log_activity(
        manager["uid"],
        manager["displayName"],
        "project_launched",
        f"Created '{project_doc['title']}' and auto-divided into {len(created_tasks)} workflow tasks.",
        "project",
        project_id,
    )

    # Run reminder check immediately in case deadline is <= 2 days
    run_deadline_reminder_sweep()

    all_tasks = store.list_collection("tasks")
    users_map = {u["uid"]: u for u in store.list_collection("users")}
    return {
        "project": _enrich_project(project_doc, all_tasks, users_map),
        "tasks": created_tasks,
    }


@router.get("/{project_id}")
def get_project(project_id: str, current_user: dict = Depends(get_current_user)):
    project = store.get_doc("projects", project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    all_tasks = store.list_collection("tasks")
    users_map = {u["uid"]: u for u in store.list_collection("users")}
    project_tasks = [t for t in all_tasks if t.get("projectId") == project_id]
    return {
        "project": _enrich_project(project, all_tasks, users_map),
        "tasks": project_tasks,
    }


@router.delete("/{project_id}")
def delete_project(project_id: str, manager: dict = Depends(require_manager)):
    project = store.get_doc("projects", project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    for t in store.list_collection("tasks"):
        if t.get("projectId") == project_id:
            store.delete_doc("tasks", t["id"])
    store.delete_doc("projects", project_id)
    store.log_activity(manager["uid"], manager["displayName"], "project_deleted", f"Archived project '{project['title']}'.", "project", project_id)
    return {"deleted": True}
