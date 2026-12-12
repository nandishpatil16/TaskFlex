"""In-website Report Submission & Manager Review Center router."""

from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.auth import get_current_user, require_manager
from app.config import settings
from app.db import new_id, store, utc_now_iso
from app.models import ReportCreateRequest, ReportReviewRequest


router = APIRouter(prefix="/api/reports", tags=["reports"])


def _enrich_report(rep: dict, projects_map: dict, tasks_map: dict) -> dict:
    proj = projects_map.get(rep.get("projectId") or "", {})
    task = tasks_map.get(rep.get("taskId") or "", {})
    return {
        **rep,
        "projectTitle": proj.get("title", ""),
        "taskTitle": task.get("title", ""),
    }


@router.get("")
def list_reports(current_user: dict = Depends(get_current_user)):
    reports = store.list_collection("reports")
    if current_user.get("role") != "manager":
        reports = [r for r in reports if r.get("authorId") == current_user["uid"]]

    projects_map = {p["id"]: p for p in store.list_collection("projects")}
    tasks_map = {t["id"]: t for t in store.list_collection("tasks")}

    enriched = [_enrich_report(r, projects_map, tasks_map) for r in reports]
    enriched.sort(key=lambda r: r.get("submittedAt", ""), reverse=True)
    return {"reports": enriched}


@router.post("")
def submit_report(payload: ReportCreateRequest, current_user: dict = Depends(get_current_user)):
    now_iso = utc_now_iso()
    rid = new_id("rep")
    doc = {
        "id": rid,
        "title": payload.title.strip(),
        "category": payload.category,
        "content": payload.content.strip(),
        "projectId": payload.projectId,
        "taskId": payload.taskId,
        "authorId": current_user["uid"],
        "authorName": current_user["displayName"],
        "attachmentName": payload.attachmentName,
        "status": "pending_review",
        "feedback": "",
        "reviewedBy": None,
        "reviewedAt": None,
        "submittedAt": now_iso,
    }
    store.set_doc("reports", rid, doc)

    # Notify all active managers directly inside website
    managers = [u for u in store.list_collection("users") if u.get("role") == "manager" and u.get("active", True)]
    for mgr in managers:
        if mgr["uid"] != current_user["uid"]:
            store.create_notification(
                recipient_id=mgr["uid"],
                notif_type="report_submitted",
                title=f"New {payload.category.replace('_', ' ')} report from {current_user['displayName']}",
                message=f"'{doc['title']}' submitted for your review.",
                link_view="reports",
                entity_id=rid,
                priority="high" if payload.category == "blocker" else "normal",
            )

    store.log_activity(
        current_user["uid"],
        current_user["displayName"],
        "report_submitted",
        f"Submitted report '{doc['title']}' to management.",
        "report",
        rid,
    )
    projects_map = {p["id"]: p for p in store.list_collection("projects")}
    tasks_map = {t["id"]: t for t in store.list_collection("tasks")}
    return {"report": _enrich_report(doc, projects_map, tasks_map)}


@router.post("/upload")
async def submit_report_with_file(
    title: str = Form(...),
    category: str = Form("progress"),
    content: str = Form(...),
    projectId: Optional[str] = Form(None),
    taskId: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    current_user: dict = Depends(get_current_user),
):
    attachment_name = None
    if file and file.filename:
        safe_name = Path(file.filename).name
        upload_dir = Path(settings.upload_dir)
        upload_dir.mkdir(parents=True, exist_ok=True)
        raw = await file.read()
        dest = upload_dir / f"{new_id('att')}_{safe_name}"
        dest.write_bytes(raw[: 5 * 1024 * 1024])  # cap at 5MB
        attachment_name = safe_name

    payload = ReportCreateRequest(
        title=title,
        category=category if category in ("progress", "blocker", "qa_signoff", "release", "general") else "progress",
        content=content,
        projectId=projectId or None,
        taskId=taskId or None,
        attachmentName=attachment_name,
    )
    return submit_report(payload, current_user)


@router.patch("/{report_id}/review")
def review_report(report_id: str, payload: ReportReviewRequest, manager: dict = Depends(require_manager)):
    report = store.get_doc("reports", report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found.")

    now_iso = utc_now_iso()
    updated = store.update_doc(
        "reports",
        report_id,
        {
            "status": payload.status,
            "feedback": payload.feedback.strip(),
            "reviewedBy": manager["uid"],
            "reviewedAt": now_iso,
        },
    )

    store.create_notification(
        recipient_id=report["authorId"],
        notif_type="report_reviewed",
        title=f"Manager reviewed your report: {report['title']}",
        message=f"{manager['displayName']} marked it '{payload.status.replace('_', ' ')}'" + (f": {payload.feedback.strip()}" if payload.feedback.strip() else "."),
        link_view="reports",
        entity_id=report_id,
        priority="normal",
    )
    store.log_activity(
        manager["uid"],
        manager["displayName"],
        "report_reviewed",
        f"Reviewed '{report['title']}' -> {payload.status.replace('_', ' ')}.",
        "report",
        report_id,
    )

    projects_map = {p["id"]: p for p in store.list_collection("projects")}
    tasks_map = {t["id"]: t for t in store.list_collection("tasks")}
    return {"report": _enrich_report(updated, projects_map, tasks_map)}
