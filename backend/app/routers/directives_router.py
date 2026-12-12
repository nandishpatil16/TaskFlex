"""Company Directives / Announcements & Team Recognition router (Manager -> All Employees)."""

from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user, require_manager
from app.db import new_id, store, utc_now_iso


router = APIRouter(prefix="/api/directives", tags=["directives"])


class DirectiveCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=140)
    message: str = Field(min_length=2, max_length=1500)
    category: str = Field(default="announcement")  # announcement | sprint_goal | kudos | policy
    targetEmployeeId: str | None = None


@router.get("")
def list_directives(current_user: dict = Depends(get_current_user)):
    items = store.list_collection("directives")
    items.sort(key=lambda d: d.get("createdAt", ""), reverse=True)
    return {"directives": items[:25]}


@router.post("")
def create_directive(payload: DirectiveCreateRequest, manager: dict = Depends(require_manager)):
    now_iso = utc_now_iso()
    did = new_id("dir")
    target_name = None
    if payload.targetEmployeeId:
        emp = store.get_doc("users", payload.targetEmployeeId)
        if emp:
            target_name = emp.get("displayName")

    doc = {
        "id": did,
        "title": payload.title.strip(),
        "message": payload.message.strip(),
        "category": payload.category,
        "targetEmployeeId": payload.targetEmployeeId,
        "targetEmployeeName": target_name,
        "authorId": manager["uid"],
        "authorName": manager["displayName"],
        "createdAt": now_iso,
    }
    store.set_doc("directives", did, doc)

    # Notify all active employees so manager updates appear immediately on employee portal
    employees = [
        u for u in store.list_collection("users")
        if u.get("role") == "employee" and u.get("active", True)
    ]
    for emp in employees:
        store.create_notification(
            recipient_id=emp["uid"],
            notif_type="company_directive",
            title=f"Manager Update: {doc['title']}",
            message=doc["message"][:160],
            link_view="dashboard",
            entity_id=did,
            priority="high" if payload.category == "sprint_goal" else "normal",
        )

    store.log_activity(
        manager["uid"],
        manager["displayName"],
        "directive_posted",
        f"Posted '{doc['title']}' to all employees.",
        "directive",
        did,
    )
    return {"directive": doc}


@router.delete("/{directive_id}")
def delete_directive(directive_id: str, manager: dict = Depends(require_manager)):
    existing = store.get_doc("directives", directive_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Directive not found.")
    store.delete_doc("directives", directive_id)
    return {"deleted": True}
