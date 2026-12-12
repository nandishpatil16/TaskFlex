"""Authentication router for dual animated Manager & Employee login portals."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    require_manager,
    sanitize_user,
    verify_password,
)
from app.db import new_id, store, utc_now_iso
from app.models import (
    InviteCreateRequest,
    LoginRequest,
    OpenRegisterRequest,
    RegisterEmployeeRequest,
)
from app.services.reminders import run_deadline_reminder_sweep


router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(payload: LoginRequest):
    email_lower = payload.email.strip().lower()
    users = store.list_collection("users")
    matched = next((u for u in users if u.get("email", "").lower() == email_lower), None)

    if not matched or not verify_password(payload.password, matched.get("passwordHash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not matched.get("active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account has been deactivated by an administrator.",
        )

    if matched.get("role") != payload.portal:
        expected = "Manager Command Portal" if matched.get("role") == "manager" else "Employee Workspace Portal"
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role mismatch: please sign in using the {expected}.",
        )

    # Trigger deadline sweep on login so 2-day reminders are always fresh
    run_deadline_reminder_sweep()

    token = create_access_token(matched)
    return {
        "accessToken": token,
        "tokenType": "bearer",
        "user": sanitize_user(matched),
    }


@router.post("/register-employee")
def register_employee(payload: RegisterEmployeeRequest):
    code = payload.inviteCode.strip()
    invite = store.get_doc("invitations", code)
    if not invite or invite.get("status") != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or already-used invitation code.",
        )

    email_lower = payload.email.strip().lower()
    if invite.get("email", "").lower() != email_lower:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email address does not match the issued invitation.",
        )

    existing = [u for u in store.list_collection("users") if u.get("email", "").lower() == email_lower]
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    uid = new_id("emp")
    now_iso = utc_now_iso()
    user_doc = {
        "uid": uid,
        "email": email_lower,
        "displayName": payload.displayName.strip(),
        "role": "employee",
        "jobTitle": payload.jobTitle or invite.get("jobTitle", "Software Engineer"),
        "team": payload.team or invite.get("team", "Frontend Team"),
        "skills": payload.skills if payload.skills is not None else invite.get("skills", []),
        "avatarUrl": "./avatars/employee.jpg",
        "availabilityStatus": "available",
        "timezone": invite.get("timezone", "UTC"),
        "location": payload.location or "",
        "phone": payload.phone or "",
        "bio": "",
        "active": True,
        "passwordHash": hash_password(payload.password),
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    store.set_doc("users", uid, user_doc)
    store.update_doc("invitations", code, {"status": "accepted", "usedAt": now_iso})
    store.log_activity(uid, user_doc["displayName"], "member_joined", f"{user_doc['displayName']} joined via invite.", "user", uid)

    token = create_access_token(user_doc)
    return {
        "accessToken": token,
        "tokenType": "bearer",
        "user": sanitize_user(user_doc),
    }


@router.post("/register")
def open_register(payload: OpenRegisterRequest):
    """Allow new managers or employees to create an account directly from the login portal."""
    email_lower = payload.email.strip().lower()
    existing = [u for u in store.list_collection("users") if u.get("email", "").lower() == email_lower]
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in instead.",
        )

    is_manager = payload.portal == "manager"
    uid = new_id("mgr" if is_manager else "emp")
    now_iso = utc_now_iso()
    default_skills = (
        payload.skills
        if payload.skills
        else (["Program Management", "Architecture"] if is_manager else ["JavaScript", "Python", "Testing"])
    )

    user_doc = {
        "uid": uid,
        "email": email_lower,
        "displayName": payload.displayName.strip(),
        "role": payload.portal,
        "jobTitle": (payload.jobTitle or "").strip() or ("Engineering Manager" if is_manager else "Software Engineer"),
        "team": (payload.team or "").strip() or ("Management" if is_manager else "Frontend Team"),
        "skills": default_skills,
        "avatarUrl": "./avatars/manager.jpg" if is_manager else "./avatars/employee.jpg",
        "availabilityStatus": "available",
        "timezone": "UTC",
        "location": (payload.location or "").strip(),
        "phone": (payload.phone or "").strip(),
        "bio": "",
        "active": True,
        "passwordHash": hash_password(payload.password),
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    store.set_doc("users", uid, user_doc)
    store.log_activity(
        uid,
        user_doc["displayName"],
        "member_joined",
        f"{user_doc['displayName']} registered as {payload.portal}.",
        "user",
        uid,
    )
    run_deadline_reminder_sweep()

    token = create_access_token(user_doc)
    return {
        "accessToken": token,
        "tokenType": "bearer",
        "user": sanitize_user(user_doc),
    }


@router.get("/me")
def get_me(current_user: dict = Depends(get_current_user)):
    return {"user": current_user}


@router.get("/invitations")
def list_invitations(manager: dict = Depends(require_manager)):
    invites = store.list_collection("invitations")
    invites.sort(key=lambda i: i.get("createdAt", ""), reverse=True)
    return {"invitations": invites}


@router.post("/invitations")
def create_invitation(payload: InviteCreateRequest, manager: dict = Depends(require_manager)):
    import secrets

    code = f"INV-{secrets.token_hex(3).upper()}"
    now_iso = utc_now_iso()
    doc = {
        "id": code,
        "inviteCode": code,
        "email": payload.email.strip().lower(),
        "displayName": payload.displayName.strip(),
        "role": "employee",
        "jobTitle": payload.jobTitle,
        "team": payload.team,
        "skills": payload.skills,
        "timezone": payload.timezone,
        "invitedBy": manager["uid"],
        "status": "pending",
        "createdAt": now_iso,
        "usedAt": None,
    }
    store.set_doc("invitations", code, doc)
    store.log_activity(manager["uid"], manager["displayName"], "invite_issued", f"Issued invite {code} for {doc['displayName']}.", "invitation", code)
    return {"invitation": doc}
