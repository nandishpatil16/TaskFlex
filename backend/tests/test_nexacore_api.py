"""Comprehensive backend verification tests: dual login RBAC, auto workflow split, 2-day reminders, 10-min meeting broadcast, and reports."""

from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
import pytest

from app.db import store
from app.main import app
from app.seed import ensure_seed_data
from app.services.reminders import run_deadline_reminder_sweep


@pytest.fixture(autouse=True)
def reset_store(tmp_path):
    orig_path = store._db_path
    store._db_path = tmp_path / "test_demo_db.json"
    store.reset_local()
    ensure_seed_data(force=True)
    yield
    store._db_path = orig_path
    store._load_local()


client = TestClient(app)


def _login(email: str, password: str, portal: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": password, "portal": portal})
    assert res.status_code == 200, res.text
    return res.json()["accessToken"]


def test_dual_portal_login_rbac():
    # Manager cannot sign in via Employee portal and vice versa
    r1 = client.post(
        "/api/auth/login",
        json={"email": "elena.vance@nexacore.io", "password": "Manager@2026", "portal": "employee"},
    )
    assert r1.status_code == 403

    r2 = client.post(
        "/api/auth/login",
        json={"email": "marcus.chen@nexacore.io", "password": "Employee@2026", "portal": "manager"},
    )
    assert r2.status_code == 403

    mgr_token = _login("elena.vance@nexacore.io", "Manager@2026", "manager")
    emp_token = _login("marcus.chen@nexacore.io", "Employee@2026", "employee")
    assert mgr_token and emp_token


def test_open_register_manager_and_employee():
    reg_mgr = client.post(
        "/api/auth/register",
        json={
            "displayName": "Vaibhav Kshirasagar",
            "email": "vaibhav.manager@company.com",
            "password": "Password123",
            "portal": "manager",
        },
    )
    assert reg_mgr.status_code == 200, reg_mgr.text
    assert reg_mgr.json()["user"]["role"] == "manager"

    reg_emp = client.post(
        "/api/auth/register",
        json={
            "displayName": "Riya Sharma",
            "email": "riya.dev@company.com",
            "password": "Password123",
            "portal": "employee",
            "skills": ["React", "TypeScript", "CSS"],
        },
    )
    assert reg_emp.status_code == 200, reg_emp.text
    assert reg_emp.json()["user"]["role"] == "employee"

    # Logging in with wrong portal fails, right portal succeeds
    bad = client.post(
        "/api/auth/login",
        json={"email": "vaibhav.manager@company.com", "password": "Password123", "portal": "employee"},
    )
    assert bad.status_code == 403
    ok = _login("vaibhav.manager@company.com", "Password123", "manager")
    assert ok


def test_registration_form_project_auto_division_and_progress():
    mgr_token = _login("elena.vance@nexacore.io", "Manager@2026", "manager")
    emp_token = _login("marcus.chen@nexacore.io", "Employee@2026", "employee")

    deadline = (datetime.now(timezone.utc) + timedelta(days=6)).isoformat().replace("+00:00", "Z")
    # Employee cannot create project
    emp_create = client.post(
        "/api/projects",
        headers={"Authorization": f"Bearer {emp_token}"},
        json={"title": "Employee Registration Form", "deadline": deadline, "autoDivide": True},
    )
    assert emp_create.status_code == 403

    # Manager creates registration form project -> auto-divided into Frontend, Backend, DB, QA
    mgr_create = client.post(
        "/api/projects",
        headers={"Authorization": f"Bearer {mgr_token}"},
        json={
            "title": "Enterprise Registration Form v3",
            "description": "Multi-step registration form with frontend validation and backend auth API.",
            "priority": "high",
            "deadline": deadline,
            "requiredSkills": ["React", "FastAPI", "Firestore", "Testing"],
            "autoDivide": True,
        },
    )
    assert mgr_create.status_code == 200, mgr_create.text
    data = mgr_create.json()
    tasks = data["tasks"]
    assert len(tasks) >= 4
    stages = {t["stage"] for t in tasks}
    assert "Frontend" in stages
    assert "Backend API" in stages
    assert all(t["assigneeId"] for t in tasks)

    # Employee updates their assigned task progress
    marcus_task = next((t for t in tasks if t["assigneeId"] == "emp_marcus"), tasks[0])
    target_token = _login(
        store.get_doc("users", marcus_task["assigneeId"])["email"],
        "Employee@2026",
        "employee",
    )
    upd = client.patch(
        f"/api/tasks/{marcus_task['id']}",
        headers={"Authorization": f"Bearer {target_token}"},
        json={"progress": 80, "status": "in_progress", "comment": "Implemented validation."},
    )
    assert upd.status_code == 200
    assert upd.json()["task"]["progress"] == 80


def test_two_day_advance_deadline_reminder():
    mgr_token = _login("elena.vance@nexacore.io", "Manager@2026", "manager")
    due_in_2_days = (datetime.now(timezone.utc) + timedelta(days=2)).replace(hour=17, minute=0, second=0, microsecond=0).isoformat().replace("+00:00", "Z")

    proj = client.post(
        "/api/projects",
        headers={"Authorization": f"Bearer {mgr_token}"},
        json={
            "title": "Urgent API Patch",
            "deadline": due_in_2_days,
            "autoDivide": False,
            "tasks": [
                {
                    "title": "Patch JWT validation",
                    "stage": "Backend API",
                    "priority": "critical",
                    "assigneeId": "emp_priya",
                    "dueDate": due_in_2_days,
                    "requiredSkills": ["Python"],
                    "estimatedHours": 4,
                }
            ],
        },
    )
    assert proj.status_code == 200

    # Sweep runs automatically and is idempotent on repeat
    sweep_again = run_deadline_reminder_sweep()
    assert sweep_again["newRemindersSent"] == 0

    priya_token = _login("priya.nair@nexacore.io", "Employee@2026", "employee")
    notifs = client.get("/api/notifications", headers={"Authorization": f"Bearer {priya_token}"}).json()
    titles = [n["title"] for n in notifs["notifications"]]
    assert any("2-Day Deadline Reminder" in t for t in titles)


def test_urgent_10min_hall_meeting_and_report_workflow():
    mgr_token = _login("elena.vance@nexacore.io", "Manager@2026", "manager")
    emp_token = _login("marcus.chen@nexacore.io", "Employee@2026", "employee")

    # Manager triggers 10-minute hall meeting broadcast
    summon = client.post(
        "/api/meetings/urgent-hall-summon",
        headers={"Authorization": f"Bearer {mgr_token}"},
        json={"hall": "Grand Hall B", "topic": "Architecture Alignment", "minutesUntilStart": 10},
    )
    assert summon.status_code == 200
    mtg = summon.json()["meeting"]
    assert summon.json()["notifiedCount"] >= 5

    # Employee sees urgent 10-min notification and acknowledges
    notifs = client.get("/api/notifications", headers={"Authorization": f"Bearer {emp_token}"}).json()
    assert any("Come to Grand Hall B in 10 minutes" in n["title"] for n in notifs["notifications"])

    ack = client.post(
        f"/api/meetings/{mtg['id']}/ack",
        headers={"Authorization": f"Bearer {emp_token}"},
        json={"status": "on_my_way", "note": "Wrapping up commit"},
    )
    assert ack.status_code == 200
    assert "emp_marcus" in ack.json()["meeting"]["acks"]

    # Employee submits report -> Manager reviews it
    rep = client.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {emp_token}"},
        json={
            "title": "UI Validation Complete",
            "category": "progress",
            "content": "All form validation states verified.",
            "projectId": "proj_portal",
        },
    )
    assert rep.status_code == 200
    rep_id = rep.json()["report"]["id"]

    rev = client.patch(
        f"/api/reports/{rep_id}/review",
        headers={"Authorization": f"Bearer {mgr_token}"},
        json={"status": "reviewed", "feedback": "Approved for QA handoff."},
    )
    assert rev.status_code == 200
    assert rev.json()["report"]["status"] == "reviewed"


def test_manager_directives_and_meetings_visible_to_employees():
    mgr_token = _login("elena.vance@nexacore.io", "Manager@2026", "manager")
    emp_token = _login("marcus.chen@nexacore.io", "Employee@2026", "employee")

    # Manager posts a directive -> Employee sees it immediately
    post = client.post(
        "/api/directives",
        headers={"Authorization": f"Bearer {mgr_token}"},
        json={"title": "Release Freeze Friday", "message": "All QA tests due Thursday 6 PM.", "category": "sprint_goal"},
    )
    assert post.status_code == 200

    emp_dirs = client.get("/api/directives", headers={"Authorization": f"Bearer {emp_token}"}).json()["directives"]
    assert any(d["title"] == "Release Freeze Friday" for d in emp_dirs)

    emp_notifs = client.get("/api/notifications", headers={"Authorization": f"Bearer {emp_token}"}).json()["notifications"]
    assert any("Release Freeze Friday" in n["title"] for n in emp_notifs)


def test_leave_request_and_approval_flow():
    mgr_token = _login("elena.vance@nexacore.io", "Manager@2026", "manager")
    emp_token = _login("marcus.chen@nexacore.io", "Employee@2026", "employee")

    req = client.post(
        "/api/leaves",
        headers={"Authorization": f"Bearer {emp_token}"},
        json={"leaveType": "wfh", "startDate": "2026-12-15", "endDate": "2026-12-16", "reason": "Focused sprint work from home"},
    )
    assert req.status_code == 200
    leave_id = req.json()["leave"]["id"]

    dec = client.patch(
        f"/api/leaves/{leave_id}",
        headers={"Authorization": f"Bearer {mgr_token}"},
        json={"status": "approved", "note": "Approved"},
    )
    assert dec.status_code == 200
    assert dec.json()["leave"]["status"] == "approved"


def test_cors_and_private_network_access_headers():
    for origin in ("null", "https://app.taskflex.company", "http://127.0.0.1:5500", "http://localhost:5174"):
        preflight = client.options(
            "/api/auth/login",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
                "Access-Control-Request-Private-Network": "true",
            },
        )
        assert preflight.status_code == 200, f"{origin}: {preflight.text}"
        assert preflight.headers.get("access-control-allow-origin") == origin
        assert preflight.headers.get("access-control-allow-private-network") == "true"

    missing_api = client.get("/api/does-not-exist")
    assert missing_api.status_code == 404
