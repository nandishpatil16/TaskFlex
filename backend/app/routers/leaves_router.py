"""Leave, WFH, and Availability Planner router."""

from typing import Literal, Optional
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import get_current_user, require_manager
from app.db import new_id, store, utc_now_iso


router = APIRouter(prefix="/api/leaves", tags=["leaves"])


class LeaveCreateRequest(BaseModel):
    leaveType: Literal["annual_leave", "sick_leave", "wfh", "half_day"] = "annual_leave"
    startDate: str
    endDate: str
    reason: str = Field(min_length=3, max_length=500)


class LeaveDecisionRequest(BaseModel):
    status: Literal["approved", "declined"]
    note: str = Field(default="", max_length=400)


@router.get("")
def list_leaves(current_user: dict = Depends(get_current_user)):
    items = store.list_collection("leaves")
    if current_user.get("role") != "manager":
        items = [l for l in items if l.get("employeeId") == current_user["uid"] or l.get("status") == "approved"]
    items.sort(key=lambda l: l.get("createdAt", ""), reverse=True)
    return {"leaves": items}


@router.post("")
def request_leave(payload: LeaveCreateRequest, current_user: dict = Depends(get_current_user)):
    now_iso = utc_now_iso()
    lid = new_id("lv")
    doc = {
        "id": lid,
        "employeeId": current_user["uid"],
        "employeeName": current_user["displayName"],
        "team": current_user.get("team", "Engineering"),
        "leaveType": payload.leaveType,
        "startDate": payload.startDate,
        "endDate": payload.endDate,
        "reason": payload.reason.strip(),
        "status": "pending",
        "decisionNote": "",
        "reviewedBy": None,
        "createdAt": now_iso,
    }
    store.set_doc("leaves", lid, doc)

    managers = [u for u in store.list_collection("users") if u.get("role") == "manager" and u.get("active", True)]
    for mgr in managers:
        if mgr["uid"] != current_user["uid"]:
            store.create_notification(
                recipient_id=mgr["uid"],
                notif_type="leave_requested",
                title=f"Leave request from {current_user['displayName']}",
                message=f"{payload.leaveType.replace('_', ' ')}: {payload.startDate} to {payload.endDate}.",
                link_view="leave",
                entity_id=lid,
                priority="normal",
            )
    return {"leave": doc}


@router.patch("/{leave_id}")
def decide_leave(leave_id: str, payload: LeaveDecisionRequest, manager: dict = Depends(require_manager)):
    leave = store.get_doc("leaves", leave_id)
    if not leave:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave request not found.")
    updated = store.update_doc(
        "leaves",
        leave_id,
        {
            "status": payload.status,
            "decisionNote": payload.note.strip(),
            "reviewedBy": manager["displayName"],
        },
    )
    store.create_notification(
        recipient_id=leave["employeeId"],
        notif_type="leave_decision",
        title=f"Leave request {payload.status}",
        message=f"{manager['displayName']} {payload.status} your request ({leave['startDate']} to {leave['endDate']}).",
        link_view="leave",
        entity_id=leave_id,
        priority="normal",
    )
    return {"leave": updated}
