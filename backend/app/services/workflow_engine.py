"""Intelligent IT project workflow division and skill-balanced employee auto-assignment."""

from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from app.db import store


BLUEPRINTS: dict[str, list[dict[str, Any]]] = {
    "registration_form": [
        {
            "stage": "UI / UX Design",
            "title": "UI/UX form wireframes & accessibility layout",
            "description": "Design responsive multi-step registration wireframes, field states, and WCAG contrast tokens.",
            "skills": ["UI Design", "UX", "Figma", "Accessibility", "CSS"],
            "ratio": 0.20,
            "priority": "high",
            "hours": 8,
        },
        {
            "stage": "Frontend",
            "title": "Frontend registration form & client validation",
            "description": "Build interactive form components, real-time field validation, password strength checks, and responsive animations.",
            "skills": ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Accessibility"],
            "ratio": 0.45,
            "priority": "high",
            "hours": 14,
        },
        {
            "stage": "Backend API",
            "title": "Backend registration API & auth security",
            "description": "Implement REST endpoints, server-side schema validation, password hashing, and role verification.",
            "skills": ["Python", "FastAPI", "REST API", "Authentication", "Security"],
            "ratio": 0.65,
            "priority": "high",
            "hours": 12,
        },
        {
            "stage": "Database & Firebase",
            "title": "Firebase Firestore schema & security rules",
            "description": "Configure user collection persistence, duplicate-email guards, and Firestore access rules.",
            "skills": ["Firebase", "Firestore", "Database", "Cloud Functions", "DevOps"],
            "ratio": 0.80,
            "priority": "medium",
            "hours": 10,
        },
        {
            "stage": "QA & Security",
            "title": "End-to-end validation, automated tests & sign-off",
            "description": "Execute automated regression tests, invalid input checks, and security penetration verification.",
            "skills": ["Testing", "Pytest", "Automation", "Security", "QA"],
            "ratio": 0.95,
            "priority": "high",
            "hours": 8,
        },
    ],
    "backend_api": [
        {
            "stage": "Architecture",
            "title": "API contract & OpenAPI schema specification",
            "description": "Define endpoint contracts, error payloads, rate limits, and authentication scopes.",
            "skills": ["REST API", "Python", "FastAPI", "Architecture"],
            "ratio": 0.20,
            "priority": "high",
            "hours": 6,
        },
        {
            "stage": "Backend API",
            "title": "Core service endpoints & business logic",
            "description": "Implement FastAPI/Cloud Function handlers, pagination, and input sanitization.",
            "skills": ["Python", "FastAPI", "REST API", "Authentication"],
            "ratio": 0.55,
            "priority": "critical",
            "hours": 16,
        },
        {
            "stage": "Database & Firebase",
            "title": "Firestore indexing & query optimization",
            "description": "Create composite indexes, transactional writes, and Cloud Function triggers.",
            "skills": ["Firestore", "Database", "Firebase", "Cloud Functions"],
            "ratio": 0.75,
            "priority": "high",
            "hours": 10,
        },
        {
            "stage": "QA & Security",
            "title": "Load testing, RBAC & security audit",
            "description": "Verify auth enforcement, throughput benchmarks, and automated pytest coverage.",
            "skills": ["Testing", "Pytest", "Security", "CI/CD"],
            "ratio": 0.95,
            "priority": "critical",
            "hours": 10,
        },
    ],
    "dashboard_ui": [
        {
            "stage": "UI / UX Design",
            "title": "Information architecture & telemetry visualization specs",
            "description": "Design KPI hierarchy, round progress gauges, and dark/glassmorphic design tokens.",
            "skills": ["UI Design", "UX", "Figma", "CSS"],
            "ratio": 0.25,
            "priority": "high",
            "hours": 8,
        },
        {
            "stage": "Frontend",
            "title": "Interactive charts, filters & responsive components",
            "description": "Build SVG donut graphs, real-time state bindings, and accessible keyboard navigation.",
            "skills": ["React", "JavaScript", "TypeScript", "CSS", "HTML", "Accessibility"],
            "ratio": 0.65,
            "priority": "high",
            "hours": 16,
        },
        {
            "stage": "Backend Integration",
            "title": "Aggregation API & real-time telemetry feed",
            "description": "Expose fast summary metrics and live update endpoints backed by Firebase.",
            "skills": ["Python", "FastAPI", "Firestore", "REST API", "Firebase"],
            "ratio": 0.80,
            "priority": "medium",
            "hours": 10,
        },
        {
            "stage": "QA & Release",
            "title": "Cross-browser visual QA & performance profiling",
            "description": "Validate responsive breakpoints, reduced motion, and zero-console-error builds.",
            "skills": ["Testing", "Automation", "Accessibility", "CI/CD"],
            "ratio": 0.95,
            "priority": "medium",
            "hours": 6,
        },
    ],
    "fullstack_default": [
        {
            "stage": "UI / UX Design",
            "title": "Architecture & UI/UX design specification",
            "description": "Define component wireframes, user flows, and technical system architecture.",
            "skills": ["UI Design", "UX", "Figma", "Accessibility"],
            "ratio": 0.20,
            "priority": "medium",
            "hours": 8,
        },
        {
            "stage": "Frontend",
            "title": "Frontend interface & interactive workflow",
            "description": "Implement responsive views, state management, and animated feedback states.",
            "skills": ["HTML", "CSS", "JavaScript", "TypeScript", "React"],
            "ratio": 0.50,
            "priority": "high",
            "hours": 14,
        },
        {
            "stage": "Backend API",
            "title": "Backend API & authentication integration",
            "description": "Develop server endpoints, RBAC permissions, and data validation rules.",
            "skills": ["Python", "FastAPI", "REST API", "Authentication", "Security"],
            "ratio": 0.70,
            "priority": "high",
            "hours": 12,
        },
        {
            "stage": "Cloud & Database",
            "title": "Firebase database integration & cloud deployment",
            "description": "Wire Firestore collections, indexes, and production deployment configuration.",
            "skills": ["Firebase", "Firestore", "Database", "Cloud Functions", "DevOps", "Deployment"],
            "ratio": 0.85,
            "priority": "medium",
            "hours": 10,
        },
        {
            "stage": "QA & Security",
            "title": "End-to-end testing & release verification",
            "description": "Run integration tests, security verification, and pre-release sign-off.",
            "skills": ["Testing", "Pytest", "Automation", "Security", "CI/CD"],
            "ratio": 0.95,
            "priority": "high",
            "hours": 8,
        },
    ],
}


def detect_blueprint_key(title: str, description: str, category: Optional[str] = None) -> str:
    text = f"{category or ''} {title} {description}".lower()
    if any(k in text for k in ["registration", "signup", "sign up", "onboarding", "login", "form"]):
        return "registration_form"
    if any(k in text for k in ["api", "microservice", "backend", "webhook", "billing", "telemetry", "auth"]):
        return "backend_api"
    if any(k in text for k in ["dashboard", "analytics", "chart", "portal", "design system", "ui"]):
        return "dashboard_ui"
    return "fullstack_default"


def _parse_iso(dt_str: Optional[str], fallback: datetime) -> datetime:
    if not dt_str:
        return fallback
    try:
        cleaned = dt_str.replace("Z", "+00:00")
        parsed = datetime.fromisoformat(cleaned)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed
    except Exception:
        return fallback


def generate_workflow_plan(
    title: str,
    description: str,
    deadline_str: str,
    start_date_str: Optional[str] = None,
    category: Optional[str] = None,
    priority: str = "high",
    required_skills: Optional[list[str]] = None,
) -> dict[str, Any]:
    """Divide a project into staged tasks and auto-assign each to the best-fit employee."""
    now = datetime.now(timezone.utc)
    start_dt = _parse_iso(start_date_str, now)
    deadline_dt = _parse_iso(deadline_str, now + timedelta(days=7))
    if deadline_dt <= start_dt:
        deadline_dt = start_dt + timedelta(days=5)

    total_seconds = max(86400.0, (deadline_dt - start_dt).total_seconds())
    blueprint_key = detect_blueprint_key(title, description, category)
    steps = BLUEPRINTS[blueprint_key]

    users = [
        u
        for u in store.list_collection("users")
        if u.get("role") == "employee" and u.get("active", True)
    ]
    all_tasks = store.list_collection("tasks")

    # Compute baseline workload per employee
    active_task_counts: dict[str, int] = {}
    active_hours: dict[str, int] = {}
    for emp in users:
        uid = emp["uid"]
        emp_tasks = [t for t in all_tasks if t.get("assigneeId") == uid and t.get("status") != "done"]
        active_task_counts[uid] = len(emp_tasks)
        active_hours[uid] = sum(int(t.get("estimatedHours", 8)) for t in emp_tasks)

    planned_assignments_count: dict[str, int] = {emp["uid"]: 0 for emp in users}
    availability_bonus = {
        "available": 14.0,
        "focus": 8.0,
        "busy": 1.0,
        "in_meeting": 3.0,
    }

    extra_skills = set(s.strip().lower() for s in (required_skills or []) if s.strip())
    generated_tasks: list[dict[str, Any]] = []

    for idx, step in enumerate(steps):
        step_skills = list(step["skills"])
        step_skills_lower = {s.lower() for s in step_skills} | (extra_skills if idx == 1 else set())

        best_emp = None
        best_score = -10_000.0
        best_matched: list[str] = []

        for emp in users:
            emp_skills = emp.get("skills", [])
            emp_skills_lower = {s.lower(): s for s in emp_skills}
            matched = [emp_skills_lower[s] for s in step_skills_lower if s in emp_skills_lower]
            skill_ratio = len(matched) / max(1, len(step["skills"]))

            load_penalty = active_task_counts.get(emp["uid"], 0) * 6.0 + active_hours.get(emp["uid"], 0) * 0.4
            spread_penalty = planned_assignments_count.get(emp["uid"], 0) * 18.0
            avail_score = availability_bonus.get(emp.get("availabilityStatus", "available"), 5.0)

            score = (skill_ratio * 65.0) + avail_score - load_penalty - spread_penalty
            if score > best_score:
                best_score = score
                best_emp = emp
                best_matched = matched

        if best_emp is None:
            # Fallback if no employees exist
            managers = [u for u in store.list_collection("users") if u.get("role") == "manager"]
            best_emp = managers[0] if managers else {"uid": "mgr_elena", "displayName": "Elena Vance", "availabilityStatus": "available"}
            best_matched = []
        else:
            planned_assignments_count[best_emp["uid"]] = planned_assignments_count.get(best_emp["uid"], 0) + 1

        due_dt = start_dt + timedelta(seconds=total_seconds * step["ratio"])
        if due_dt > deadline_dt:
            due_dt = deadline_dt

        match_pct = min(100, round((len(best_matched) / max(1, len(step["skills"]))) * 100))
        reason_parts = []
        if best_matched:
            reason_parts.append(f"Skills matched: {', '.join(best_matched)} ({match_pct}%)")
        else:
            reason_parts.append("Balanced team capacity assignment")
        reason_parts.append(f"Status: {best_emp.get('availabilityStatus', 'available').replace('_', ' ')}")
        reason_parts.append(f"Active tasks: {active_task_counts.get(best_emp['uid'], 0)}")

        # Keep project priority escalation for critical projects
        task_priority = step["priority"]
        if priority == "critical" and task_priority == "high":
            task_priority = "critical"

        generated_tasks.append(
            {
                "stage": step["stage"],
                "title": f"{step['title']} — {title[:42]}",
                "description": step["description"],
                "priority": task_priority,
                "assigneeId": best_emp["uid"],
                "assigneeName": best_emp.get("displayName", "Engineer"),
                "assigneeTitle": best_emp.get("jobTitle", "Engineer"),
                "dueDate": due_dt.replace(microsecond=0).isoformat().replace("+00:00", "Z"),
                "requiredSkills": step_skills,
                "estimatedHours": step["hours"],
                "matchScore": match_pct,
                "assignmentReason": " · ".join(reason_parts),
            }
        )

    return {
        "blueprint": blueprint_key,
        "blueprintLabel": blueprint_key.replace("_", " ").title(),
        "projectTitle": title,
        "deadline": deadline_dt.replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "tasks": generated_tasks,
    }
