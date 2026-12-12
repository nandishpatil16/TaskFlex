// In-browser backend for TaskFlex.
// Mirrors the FastAPI routes so the site runs fully on static hosting.
// Data lives in localStorage (per browser).

const DB_KEY = "taskflex_db_v1";
const DAY = 86400000;

const COLLECTIONS = [
  "users", "projects", "tasks", "meetings", "reports", "notifications",
  "invitations", "reminder_logs", "direct_messages", "activity_logs",
  "directives", "leaves",
];

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const newId = (prefix) => `${prefix}_${Math.random().toString(16).slice(2, 12)}`;
const daysFromNow = (d, hour = 17) => {
  const t = new Date(Date.now() + d * DAY);
  t.setUTCHours(hour, 0, 0, 0);
  return t.toISOString().replace(/\.\d{3}Z$/, "Z");
};
const clone = (o) => JSON.parse(JSON.stringify(o));

class HttpError extends Error {
  constructor(status, detail) {
    super(detail);
    this.status = status;
  }
}

// ---------------------------------------------------------------- seed
export const DEMO_PASSWORDS = { manager: "Manager@2026", employee: "Employee@2026" };

function seedUsers() {
  const base = (o) => ({
    timezone: "Asia/Kolkata", location: "", bio: "", active: true,
    availabilityStatus: "available", createdAt: daysFromNow(-60), updatedAt: nowIso(), ...o,
  });
  const E = (uid, name, email, jobTitle, team, skills, phone, extra = {}) =>
    base({ uid, email, displayName: name, role: "employee", jobTitle, team, skills,
      avatarUrl: `./avatars/${uid.slice(4)}.jpg`, phone, ...extra });
  return [
    base({ uid: "mgr_elena", email: "elena.vance@taskflex.io", displayName: "Elena Vance", role: "manager",
      jobTitle: "VP of Engineering Delivery", team: "Management",
      skills: ["Architecture", "Program Management", "Cloud Strategy", "Security"],
      avatarUrl: "./avatars/elena.jpg", phone: "+91 98200 10140", password: DEMO_PASSWORDS.manager }),
    E("emp_marcus", "Marcus Chen", "marcus.chen@taskflex.io", "Senior Frontend Engineer", "Frontend Team",
      ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Accessibility"], "+91 98201 55182"),
    E("emp_aisha", "Aisha Khan", "aisha.khan@taskflex.io", "Frontend React Developer", "Frontend Team",
      ["HTML", "CSS", "JavaScript", "React", "UI Design"], "+91 98201 44210"),
    E("emp_priya", "Priya Nair", "priya.nair@taskflex.io", "Staff Backend Engineer", "Backend & API Team",
      ["Python", "FastAPI", "Firestore", "REST API", "Authentication", "Security"], "+91 80555 01924", { availabilityStatus: "focus" }),
    E("emp_rohan", "Rohan Verma", "rohan.verma@taskflex.io", "Backend API Developer", "Backend & API Team",
      ["Python", "FastAPI", "Node.js", "REST API", "Database"], "+91 98112 77340"),
    E("emp_daniel", "Daniel Okafor", "daniel.okafor@taskflex.io", "QA & Security Engineer", "Testing & QA Team",
      ["Testing", "Pytest", "Automation", "Security", "QA"], "+91 99300 22811", { availabilityStatus: "busy" }),
    E("emp_meera", "Meera Krishnan", "meera.krishnan@taskflex.io", "QA Automation & Testing Engineer", "Testing & QA Team",
      ["Testing", "Automation", "QA", "Playwright", "Pytest"], "+91 98450 61290", { availabilityStatus: "in_meeting" }),
    E("emp_sofia", "Sofia Alvarez", "sofia.alvarez@taskflex.io", "Cloud & Database Engineer", "Database & Cloud Team",
      ["Python", "Firebase", "Firestore", "Database", "Cloud Functions"], "+91 98670 33019"),
    E("emp_liam", "Liam Patel", "liam.patel@taskflex.io", "Product UI/UX Designer", "UI/UX Design Team",
      ["UI Design", "UX", "Figma", "CSS", "Accessibility", "HTML"], "+91 98190 66431"),
    E("emp_kevin", "Kevin Brooks", "kevin.brooks@taskflex.io", "DevOps & Release Engineer", "DevOps & Security Team",
      ["DevOps", "CI/CD", "Deployment", "Security", "Firebase"], "+91 98925 41007"),
  ];
}

function seedData() {
  const db = Object.fromEntries(COLLECTIONS.map((c) => [c, {}]));
  for (const u of seedUsers()) {
    u.password = u.password || DEMO_PASSWORDS.employee;
    db.users[u.uid] = u;
  }

  const projects = [
    { id: "proj_portal", title: "Customer Onboarding & Registration Portal", category: "Registration Form", priority: "high",
      description: "Rebuild the self-serve customer registration workflow with multi-step validation and Firebase persistence.",
      startDate: daysFromNow(-10, 9), deadline: daysFromNow(5), requiredSkills: ["HTML", "CSS", "JavaScript", "Python", "Database", "Testing"] },
    { id: "proj_telemetry", title: "Cloud Billing & Telemetry API v2", category: "Backend API", priority: "critical",
      description: "Upgrade usage ingestion pipelines, add rate-limited REST endpoints and verify Firestore aggregation indexes.",
      startDate: daysFromNow(-14, 9), deadline: daysFromNow(2), requiredSkills: ["Python", "FastAPI", "Firestore", "REST API", "Security", "Testing"] },
    { id: "proj_design_sys", title: "Design System Accessibility Audit", category: "UI & Design System", priority: "medium",
      description: "Audit and fix keyboard navigation, focus contrast and reduced-motion support across internal dashboards.",
      startDate: daysFromNow(-8, 9), deadline: daysFromNow(11), requiredSkills: ["Accessibility", "CSS", "UI Design", "Testing"] },
  ];
  for (const p of projects) {
    db.projects[p.id] = { ...p, status: "active", managerId: "mgr_elena", createdAt: p.startDate, updatedAt: nowIso() };
  }

  const tasks = [
    ["proj_portal", "UI / UX Design", "UI and form layout wireframe", "emp_liam", 100, "done", -4, 8],
    ["proj_portal", "Frontend", "Frontend form implementation and validation", "emp_marcus", 72, "in_progress", 1, 12],
    ["proj_portal", "Backend API", "Backend/API registration endpoints", "emp_priya", 60, "in_progress", 2, 14],
    ["proj_portal", "Database & Firebase", "Database integration and Firestore rules", "emp_sofia", 15, "todo", 3, 10],
    ["proj_portal", "QA & Security", "End-to-end validation and security testing", "emp_daniel", 0, "todo", 4, 8],
    ["proj_telemetry", "Backend API", "Usage ingestion rate-limiter middleware", "emp_rohan", 100, "done", -3, 10],
    ["proj_telemetry", "Database & Firebase", "Firestore composite indexes & query tuning", "emp_sofia", 45, "blocked", -1, 10],
    ["proj_telemetry", "QA & Security", "Billing webhook signature verification", "emp_meera", 80, "in_progress", 2, 10],
    ["proj_design_sys", "Frontend", "Keyboard focus ring & contrast tokens", "emp_aisha", 100, "done", -2, 6],
    ["proj_design_sys", "UI / UX Design", "Reduced-motion login & drawer transitions", "emp_kevin", 50, "in_progress", 6, 6],
    ["proj_design_sys", "QA & Release", "Screen-reader regression checklist", "emp_daniel", 10, "todo", 9, 6],
  ];
  tasks.forEach(([projectId, stage, title, assigneeId, progress, status, due, hours], i) => {
    const id = `task_${i + 1}`;
    db.tasks[id] = {
      id, projectId, stage, title, description: "", priority: "medium", status, progress, assigneeId,
      dueDate: daysFromNow(due), requiredSkills: [], estimatedHours: hours,
      assignmentReason: "Matched on skills and current workload", comments: [],
      createdBy: "mgr_elena", createdAt: daysFromNow(-10), updatedAt: nowIso(),
    };
  });

  const meetings = [
    { id: "mtg_1", title: "Telemetry API v2 Go/No-Go Checkpoint", scheduledAt: daysFromNow(0, 15), location: "Main Conference Hall A",
      agenda: "Review the blocked Firestore index backfill, webhook test coverage and release cutover plan.",
      attendeeIds: ["emp_priya", "emp_sofia", "emp_daniel", "emp_meera"] },
    { id: "mtg_2", title: "Registration Portal UX & Validation Sync", scheduledAt: daysFromNow(1, 11), location: "Innovation Hall B · Floor 8",
      agenda: "Walk through multi-step validation states and error messages before QA sign-off.",
      attendeeIds: ["emp_marcus", "emp_aisha", "emp_liam", "emp_priya"] },
  ];
  for (const m of meetings) {
    db.meetings[m.id] = { ...m, organizerId: "mgr_elena", urgentSentAt: null, isUrgentHallCall: false, acks: {}, createdAt: daysFromNow(-1) };
  }

  const reports = [
    { id: "rep_1", title: "Sprint progress: registration form client validation", category: "progress", projectId: "proj_portal", taskId: "task_2",
      content: "Completed inline validation for email, password strength and invite code format.", authorId: "emp_marcus", authorName: "Marcus Chen",
      status: "pending_review", submittedAt: daysFromNow(-1, 14) },
    { id: "rep_2", title: "Blocker: Firestore index quota on staging", category: "blocker", projectId: "proj_telemetry", taskId: "task_7",
      content: "Composite index backfill hit staging limits. Requested a quota increase.", authorId: "emp_sofia", authorName: "Sofia Alvarez",
      status: "pending_review", submittedAt: daysFromNow(-1, 10) },
  ];
  for (const r of reports) db.reports[r.id] = { feedback: "", reviewedBy: null, reviewedAt: null, attachmentName: null, ...r };

  const directives = [
    { id: "dir_1", title: "Q4 release target & quality gate", category: "sprint_goal",
      message: "All teams must update task progress daily and clear 2-day deadline alerts before Friday 5:00 PM." },
    { id: "dir_2", title: "Great work on the rate limiter!", category: "kudos", targetEmployeeId: "emp_rohan", targetEmployeeName: "Rohan Verma",
      message: "Rohan shipped the ingestion rate limiter ahead of schedule. Thank you!" },
  ];
  directives.forEach((d, i) => {
    db.directives[d.id] = { targetEmployeeId: null, targetEmployeeName: null, ...d,
      authorId: "mgr_elena", authorName: "Elena Vance", createdAt: daysFromNow(-i, 9) };
  });

  db.leaves.lv_1 = { id: "lv_1", employeeId: "emp_daniel", employeeName: "Daniel Okafor", team: "Testing & QA Team",
    leaveType: "annual_leave", startDate: daysFromNow(10).slice(0, 10), endDate: daysFromNow(12).slice(0, 10),
    reason: "Family function out of town", status: "pending", decisionNote: "", reviewedBy: null, createdAt: daysFromNow(-1) };

  db.invitations["INV-TF-2026"] = { id: "INV-TF-2026", inviteCode: "INV-TF-2026", email: "alex.rivera@taskflex.io",
    displayName: "Alex Rivera", role: "employee", jobTitle: "Frontend Developer", team: "Frontend Team",
    skills: ["HTML", "CSS", "JavaScript", "React"], invitedBy: "mgr_elena", status: "pending", createdAt: daysFromNow(-1), usedAt: null };

  return db;
}

// ---------------------------------------------------------------- store
let DB = null;
function load() {
  if (DB) return DB;
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) DB = JSON.parse(raw);
  } catch { DB = null; }
  if (!DB) { DB = seedData(); save(); }
  for (const c of COLLECTIONS) DB[c] = DB[c] || {};
  return DB;
}
function save() { try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch { /* quota */ } }

const list = (c) => Object.values(load()[c]).map(clone);
const get = (c, id) => (load()[c][id] ? clone(load()[c][id]) : null);
const set = (c, id, doc) => { load()[c][id] = clone(doc); save(); return clone(doc); };
const update = (c, id, patch) => {
  const ex = load()[c][id];
  if (!ex) return null;
  Object.assign(ex, clone(patch)); save(); return clone(ex);
};
const del = (c, id) => { delete load()[c][id]; save(); };

function notify(recipientId, type, title, message, linkView = "dashboard", entityId = null, priority = "normal", extra = {}) {
  const id = newId("notif");
  return set("notifications", id, { id, recipientId, type, title, message, linkView, entityId, priority,
    read: false, readAt: null, createdAt: nowIso(), ...extra });
}
function logActivity(actorId, actorName, action, summary, entityType, entityId) {
  const id = newId("act");
  set("activity_logs", id, { id, actorId, actorName, action, summary, entityType, entityId, createdAt: nowIso() });
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const validDate = (v) => Boolean(v) && !Number.isNaN(new Date(v).getTime());
const need = (cond, msg) => { if (!cond) throw new HttpError(400, msg); };
const TASK_STATUSES = ["todo", "in_progress", "review", "blocked", "done"];
const sanitize = (u) => { const { password, passwordHash, ...rest } = u; return rest; };

// ---------------------------------------------------------------- helpers
function daysRemaining(due) {
  if (!due) return null;
  const d = new Date(due);
  if (Number.isNaN(d.getTime())) return null;
  const a = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const n = new Date();
  const b = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate());
  return Math.round((a - b) / DAY);
}

function deadlineRadar(user) {
  const projects = Object.fromEntries(list("projects").map((p) => [p.id, p.title]));
  const users = Object.fromEntries(list("users").map((u) => [u.uid, u.displayName]));
  const out = [];
  for (const t of list("tasks")) {
    if (t.status === "done") continue;
    if (user.role !== "manager" && t.assigneeId !== user.uid) continue;
    const dl = daysRemaining(t.dueDate);
    if (dl === null || dl > 2) continue;
    const [urgency, label] = dl < 0 ? ["overdue", `Overdue by ${-dl}d`] : dl === 0 ? ["today", "Due Today"]
      : dl === 1 ? ["tomorrow", "Due Tomorrow"] : ["two_days", "Due in 2 Days"];
    out.push({ taskId: t.id, title: t.title, projectId: t.projectId, projectTitle: projects[t.projectId] || "",
      assigneeId: t.assigneeId, assigneeName: users[t.assigneeId] || "Unassigned", dueDate: t.dueDate,
      progress: t.progress || 0, status: t.status, daysLeft: dl, urgency, label });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft || a.progress - b.progress);
}

function reminderSweep() {
  const projects = Object.fromEntries(list("projects").map((p) => [p.id, p]));
  let sent = 0;
  for (const t of list("tasks")) {
    if (t.status === "done") continue;
    const dl = daysRemaining(t.dueDate);
    if (dl === null || dl > 2) continue;
    const dueDay = (t.dueDate || "").slice(0, 10);
    const mgr = projects[t.projectId]?.managerId || t.createdBy || "mgr_elena";
    let kind, type, title, msg, prio;
    if (dl === 2) { kind = "two_day"; type = "deadline_upcoming"; title = `2-day reminder: ${t.title}`; msg = `Due in 2 days (${dueDay}). Progress: ${t.progress || 0}%.`; prio = "high"; }
    else if (dl === 1) { kind = "one_day"; type = "deadline_tomorrow"; title = `Due tomorrow: ${t.title}`; msg = `Due tomorrow (${dueDay}). Please wrap up.`; prio = "urgent"; }
    else if (dl === 0) { kind = "due_today"; type = "deadline_today"; title = `Due today: ${t.title}`; msg = `Due today (${dueDay}). Update your progress.`; prio = "urgent"; }
    else { kind = "overdue"; type = "deadline_overdue"; title = `Overdue (${-dl}d): ${t.title}`; msg = `Passed its deadline (${dueDay}). Please update status.`; prio = "critical"; }
    const rec = [t.assigneeId].filter(Boolean);
    if ((kind === "due_today" || kind === "overdue") && mgr && !rec.includes(mgr)) rec.push(mgr);
    for (const rid of rec) {
      const key = `task:${t.id}:${kind}:${rid}:${Math.floor(Date.now() / (12 * 3600000))}`;
      if (get("reminder_logs", key)) continue;
      set("reminder_logs", key, { id: key, claimedAt: nowIso() });
      notify(rid, type, title, msg, "tasks", t.id, prio);
      sent += 1;
    }
  }
  return { checkedAt: nowIso(), newRemindersSent: sent, notifications: [] };
}

function enrichProject(p, tasks, users) {
  const pt = tasks.filter((t) => t.projectId === p.id);
  const total = pt.length;
  const ids = [...new Set(pt.map((t) => t.assigneeId).filter(Boolean))];
  const pdl = daysRemaining(p.deadline);
  const allDone = total > 0 && pt.every((t) => t.status === "done");
  return {
    ...p,
    priority: autoPriority(pdl, allDone ? "done" : p.status) || p.priority,
    daysRemaining: pdl,
    completionPct: total ? Math.round(pt.reduce((s, t) => s + Number(t.progress || 0), 0) / total) : 0,
    taskStats: {
      total,
      done: pt.filter((t) => t.status === "done").length,
      inProgress: pt.filter((t) => ["in_progress", "review"].includes(t.status)).length,
      blocked: pt.filter((t) => t.status === "blocked").length,
      todo: pt.filter((t) => t.status === "todo").length,
    },
    assignees: ids.filter((id) => users[id]).map((id) => ({ uid: id, displayName: users[id].displayName,
      jobTitle: users[id].jobTitle, availabilityStatus: users[id].availabilityStatus || "available" })),
  };
}

export function autoPriority(daysLeft, status) {
  if (status === "done" || daysLeft === null) return null;
  if (daysLeft <= 1) return "critical";
  if (daysLeft <= 3) return "high";
  if (daysLeft <= 7) return "medium";
  return "low";
}

function enrichTask(t, projects, users) {
  const dl = daysRemaining(t.dueDate);
  const a = users[t.assigneeId] || {};
  return { ...t, projectTitle: projects[t.projectId]?.title || "Unknown project",
    assigneeName: a.displayName || "Unassigned", assigneeTitle: a.jobTitle || "",
    assigneeAvatarStatus: a.availabilityStatus || "available", daysRemaining: dl,
    isDeadlineAlert: t.status !== "done" && dl !== null && dl <= 2,
    priority: autoPriority(dl, t.status) || t.priority,
    priorityReason: dl === null || t.status === "done" ? "" : dl < 0 ? `Overdue by ${-dl} day(s)` : `${dl} day(s) left` };
}
const maps = () => ({
  projects: Object.fromEntries(list("projects").map((p) => [p.id, p])),
  users: Object.fromEntries(list("users").map((u) => [u.uid, u])),
});

// ---------------------------------------------------------------- workflow plans
const BLUEPRINTS = {
  registration_form: [
    ["UI / UX Design", "UI/UX form wireframes & accessibility layout", "Responsive multi-step wireframes, field states and contrast tokens.", ["UI Design", "UX", "Figma", "Accessibility", "CSS"], 0.2, "high", 8],
    ["Frontend", "Frontend registration form & client validation", "Form components, real-time validation and password strength checks.", ["HTML", "CSS", "JavaScript", "TypeScript", "React"], 0.45, "high", 14],
    ["Backend API", "Backend registration API & auth security", "REST endpoints, server-side validation, password hashing and role checks.", ["Python", "FastAPI", "REST API", "Authentication", "Security"], 0.65, "high", 12],
    ["Database & Firebase", "Firebase Firestore schema & security rules", "User collection, duplicate-email guards and Firestore access rules.", ["Firebase", "Firestore", "Database", "Cloud Functions"], 0.8, "medium", 10],
    ["QA & Security", "End-to-end validation, automated tests & sign-off", "Regression tests, invalid input checks and security verification.", ["Testing", "Pytest", "Automation", "Security", "QA"], 0.95, "high", 8],
  ],
  backend_api: [
    ["Architecture", "API contract & OpenAPI schema", "Endpoint contracts, error payloads, rate limits and auth scopes.", ["REST API", "Python", "FastAPI", "Architecture"], 0.2, "high", 6],
    ["Backend API", "Core service endpoints & business logic", "Handlers, pagination and input sanitisation.", ["Python", "FastAPI", "REST API", "Authentication"], 0.55, "critical", 16],
    ["Database & Firebase", "Firestore indexing & query optimisation", "Composite indexes, transactional writes and triggers.", ["Firestore", "Database", "Firebase", "Cloud Functions"], 0.75, "high", 10],
    ["QA & Security", "Load testing, RBAC & security audit", "Auth enforcement, throughput benchmarks and pytest coverage.", ["Testing", "Pytest", "Security", "CI/CD"], 0.95, "critical", 10],
  ],
  dashboard_ui: [
    ["UI / UX Design", "Information architecture & visualisation specs", "KPI hierarchy, progress charts and design tokens.", ["UI Design", "UX", "Figma", "CSS"], 0.25, "high", 8],
    ["Frontend", "Interactive charts, filters & responsive components", "Charts, live state and keyboard navigation.", ["React", "JavaScript", "TypeScript", "CSS", "HTML", "Accessibility"], 0.65, "high", 16],
    ["Backend Integration", "Aggregation API & live data feed", "Summary metrics and live update endpoints on Firebase.", ["Python", "FastAPI", "Firestore", "REST API", "Firebase"], 0.8, "medium", 10],
    ["QA & Release", "Cross-browser QA & performance profiling", "Responsive breakpoints, reduced motion and clean builds.", ["Testing", "Automation", "Accessibility", "CI/CD"], 0.95, "medium", 6],
  ],
  fullstack_default: [
    ["UI / UX Design", "Architecture & UI/UX design specification", "Wireframes, user flows and system architecture.", ["UI Design", "UX", "Figma", "Accessibility"], 0.2, "medium", 8],
    ["Frontend", "Frontend interface & interactive workflow", "Responsive views, state management and feedback states.", ["HTML", "CSS", "JavaScript", "TypeScript", "React"], 0.5, "high", 14],
    ["Backend API", "Backend API & authentication integration", "Server endpoints, role permissions and validation rules.", ["Python", "FastAPI", "REST API", "Authentication", "Security"], 0.7, "high", 12],
    ["Cloud & Database", "Firebase integration & cloud deployment", "Firestore collections, indexes and production deployment.", ["Firebase", "Firestore", "Database", "DevOps", "Deployment"], 0.85, "medium", 10],
    ["QA & Security", "End-to-end testing & release verification", "Integration tests, security checks and release sign-off.", ["Testing", "Pytest", "Automation", "Security", "CI/CD"], 0.95, "high", 8],
  ],
};
const BLUEPRINT_RULES = [
  ["registration_form", /registration|signup|sign up|onboarding|login|form/],
  ["dashboard_ui", /dashboard|analytics|chart|report|design system|\bui\b/],
  ["backend_api", /\bapi\b|microservice|backend|webhook|billing|telemetry|\bauth/],
];
const BLUEPRINT_BY_CATEGORY = { "registration form": "registration_form", "backend api": "backend_api",
  "dashboard ui": "dashboard_ui", "full-stack feature": "fullstack_default" };
// The category chosen by the manager wins; then the title decides; the description only breaks ties.
function detectBlueprint(title, description, category) {
  const c = BLUEPRINT_BY_CATEGORY[(category || "").trim().toLowerCase()];
  if (c) return c;
  for (const text of [title || "", description || ""]) {
    const t = text.toLowerCase();
    for (const [key, re] of BLUEPRINT_RULES) if (re.test(t)) return key;
  }
  return "fullstack_default";
}
// Which team naturally owns each workflow stage.
const STAGE_TEAMS = {
  "UI / UX Design": ["UI/UX Design Team"], "Frontend": ["Frontend Team"],
  "Backend API": ["Backend & API Team"], "Backend Integration": ["Backend & API Team"],
  "Architecture": ["Backend & API Team"], "Database & Firebase": ["Database & Cloud Team"],
  "Cloud & Database": ["Database & Cloud Team", "DevOps & Security Team"],
  "QA & Security": ["Testing & QA Team"], "QA & Release": ["Testing & QA Team"],
};
function onLeave(uid, from, to) {
  return list("leaves").some((l) => l.employeeId === uid && l.status === "approved" && !/home|wfh/i.test(l.leaveType || "")
    && new Date(l.startDate) <= to && new Date(`${(l.endDate || l.startDate).slice(0, 10)}T23:59:59Z`) >= from);
}
function generatePlan({ title, description = "", deadline, startDate, category, priority = "medium", requiredSkills = [] }) {
  const now = new Date();
  const start = startDate ? new Date(startDate) : now;
  let end = deadline ? new Date(deadline) : new Date(now.getTime() + 7 * DAY);
  if (!(end > start)) end = new Date(start.getTime() + 5 * DAY);
  const span = Math.max(DAY, end - start);
  const key = detectBlueprint(title, description, category);
  const vols = list("users").filter((u) => u.role === "employee" && u.active !== false && !onLeave(u.uid, now, now));
  const tasks = list("tasks");
  const active = {}, hours = {}, planned = {};
  for (const v of vols) {
    const vt = tasks.filter((t) => t.assigneeId === v.uid && t.status !== "done");
    active[v.uid] = vt.length; hours[v.uid] = vt.reduce((s, t) => s + Number(t.estimatedHours || 8), 0); planned[v.uid] = 0;
  }
  const bonus = { available: 14, focus: 8, busy: 1, in_meeting: 3 };
  const extra = new Set(requiredSkills.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const out = BLUEPRINTS[key].map(([stage, stitle, desc, skills, ratio, prio, hrs]) => {
    const want = skills.map((s) => s.toLowerCase());
    const teams = STAGE_TEAMS[stage] || [];
    let best = null, bestScore = -1e9, matched = [];
    for (const v of vols) {
      const have = Object.fromEntries((v.skills || []).map((s) => [s.toLowerCase(), s]));
      // Stage skills decide the match; the project's extra skills only add a small bonus
      // when they are also relevant to this stage's work.
      const m = want.filter((s) => have[s]).map((s) => have[s]);
      const extraHits = [...extra].filter((s) => have[s] && want.includes(s)).length;
      const score = (m.length / Math.max(1, skills.length)) * 65 + extraHits * 3
        + (teams.includes(v.team) ? 20 : 0) + (bonus[v.availabilityStatus] ?? 5)
        - active[v.uid] * 6 - hours[v.uid] * 0.4 - planned[v.uid] * 18;
      if (score > bestScore) { bestScore = score; best = v; matched = m; }
    }
    if (!best) best = list("users").find((u) => u.role === "manager") || { uid: "mgr_elena", displayName: "Manager" };
    else planned[best.uid] += 1;
    let due = new Date(start.getTime() + span * ratio);
    if (due > end) due = end;
    const pct = Math.min(100, Math.round((matched.length / Math.max(1, skills.length)) * 100));
    return {
      stage, title: `${stitle} — ${title.slice(0, 42)}`, description: desc,
      priority: priority === "critical" && prio === "high" ? "critical" : prio,
      assigneeId: best.uid, assigneeName: best.displayName, assigneeTitle: best.jobTitle || "Employee",
      dueDate: due.toISOString().replace(/\.\d{3}Z$/, "Z"), requiredSkills: skills, estimatedHours: hrs, matchScore: pct,
      assignmentReason: [matched.length ? `Skills matched: ${matched.join(", ")} (${pct}%)` : "Balanced employee capacity",
        `Status: ${(best.availabilityStatus || "available").replace("_", " ")}`, `Active tasks: ${active[best.uid] || 0}`].join(" · "),
    };
  });
  const labels = { registration_form: "Registration Form", backend_api: "Backend API", dashboard_ui: "Dashboard UI", fullstack_default: "Full-Stack Feature" };
  return { blueprint: key, blueprintLabel: labels[key], projectTitle: title,
    deadline: end.toISOString().replace(/\.\d{3}Z$/, "Z"), tasks: out };
}

// ---------------------------------------------------------------- auth
function currentUser(token) {
  const uid = (token || "").replace(/^local\./, "");
  const u = uid && get("users", uid);
  if (!u || u.active === false) throw new HttpError(401, "Session expired. Please sign in again.");
  return sanitize(u);
}
const requireManager = (u) => {
  if (u.role !== "manager") throw new HttpError(403, "Manager role required for this action.");
};
const authResponse = (u) => ({ accessToken: `local.${u.uid}`, tokenType: "bearer", user: sanitize(u) });

// ---------------------------------------------------------------- routes
const routes = [];
const route = (method, pattern, handler, opts = {}) => {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return "([^/]+)"; })}$`);
  routes.push({ method, re, keys, handler, auth: opts.auth !== false });
};

route("GET", "/api/health", () => ({ status: "ok", service: "TaskFlex", dataMode: "local" }), { auth: false });

route("POST", "/api/auth/login", ({ body }) => {
  const email = (body.email || "").trim().toLowerCase();
  const u = list("users").find((x) => (x.email || "").toLowerCase() === email);
  if (!u || u.password !== body.password) throw new HttpError(401, "Invalid email or password.");
  if (u.role !== body.portal) {
    throw new HttpError(403, `This account is a ${u.role === "manager" ? "Manager" : "Employee"} account — switch the tab above and sign in again.`);
  }
  reminderSweep();
  return authResponse(u);
}, { auth: false });

route("POST", "/api/auth/register", ({ body }) => {
  const email = (body.email || "").trim().toLowerCase();
  need((body.displayName || "").trim().length >= 2, "Please enter your full name.");
  need(EMAIL_RE.test(email), "Please enter a valid email address.");
  need((body.password || "").length >= 6, "Password must be at least 6 characters.");
  if (list("users").some((x) => (x.email || "").toLowerCase() === email)) {
    throw new HttpError(409, "An account with this email already exists. Please sign in instead.");
  }
  const isMgr = body.portal === "manager";
  const uid = newId(isMgr ? "mgr" : "emp");
  const doc = {
    uid, email, displayName: (body.displayName || "").trim(), role: isMgr ? "manager" : "employee",
    jobTitle: (body.jobTitle || "").trim() || (isMgr ? "Engineering Manager" : "Software Engineer"),
    team: (body.team || "").trim() || (isMgr ? "Management" : "Frontend Team"),
    skills: body.skills?.length ? body.skills : isMgr ? ["Program Management", "Architecture"] : ["JavaScript", "Python", "Testing"],
    avatarUrl: isMgr ? "./avatars/manager.jpg" : "./avatars/employee.jpg", availabilityStatus: "available",
    timezone: "Asia/Kolkata", location: (body.location || "").trim(), phone: (body.phone || "").trim(), bio: "",
    active: true, password: body.password, createdAt: nowIso(), updatedAt: nowIso(),
  };
  set("users", uid, doc);
  logActivity(uid, doc.displayName, "member_joined", `${doc.displayName} joined as ${isMgr ? "manager" : "employee"}.`, "user", uid);
  return authResponse(doc);
}, { auth: false });

route("POST", "/api/auth/register-employee", ({ body }) => {
  const inv = get("invitations", (body.inviteCode || "").trim());
  if (!inv || inv.status !== "pending") throw new HttpError(400, "Invalid or already-used invitation code.");
  return routesCall("POST", "/api/auth/register", { ...body, portal: "employee", team: body.team || inv.team }, null);
}, { auth: false });

route("GET", "/api/auth/me", ({ user }) => ({ user }));
route("GET", "/api/auth/invitations", ({ user }) => { requireManager(user); return { invitations: list("invitations") }; });
route("POST", "/api/auth/invitations", ({ user, body }) => {
  requireManager(user);
  const code = `INV-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
  const doc = { id: code, inviteCode: code, email: (body.email || "").toLowerCase(), displayName: body.displayName,
    role: "employee", jobTitle: body.jobTitle, team: body.team, skills: body.skills || [], invitedBy: user.uid,
    status: "pending", createdAt: nowIso(), usedAt: null };
  return { invitation: set("invitations", code, doc) };
});

route("GET", "/api/projects", ({ user }) => {
  const tasks = list("tasks");
  const { users } = maps();
  const projects = list("projects").map((p) => enrichProject(p, tasks, users))
    .sort((a, b) => (a.deadline || "").localeCompare(b.deadline || ""));
  const total = tasks.length;
  return {
    projects,
    summary: {
      totalProjects: projects.length,
      overallCompletionPct: total ? Math.round(tasks.reduce((s, t) => s + Number(t.progress || 0), 0) / total) : 0,
      totalTasks: total,
      doneTasks: tasks.filter((t) => t.status === "done").length,
      inProgressTasks: tasks.filter((t) => ["in_progress", "review"].includes(t.status)).length,
      blockedTasks: tasks.filter((t) => t.status === "blocked").length,
      todoTasks: tasks.filter((t) => t.status === "todo").length,
    },
    deadlineRadar: deadlineRadar(user),
  };
});
route("POST", "/api/projects/preview-workflow", ({ user, body }) => { requireManager(user); if (body.category === "Auto-Detect") body.category = ""; return { plan: generatePlan(body) }; });
route("POST", "/api/projects", ({ user, body }) => {
  requireManager(user);
  need((body.title || "").trim().length >= 3, "Project title must be at least 3 characters.");
  need(validDate(body.deadline), "Please choose a valid project deadline.");
  need(daysRemaining(body.deadline) >= 0, "The project deadline cannot be in the past.");
  const id = newId("proj");
  if (body.category === "Auto-Detect") body.category = "";
  let drafts = [], category = body.category || "General";
  if (body.tasks?.length) drafts = body.tasks;
  else if (body.autoDivide) { const plan = generatePlan(body); drafts = plan.tasks; category = body.category || plan.blueprintLabel; }
  const p = { id, title: (body.title || "").trim(), description: (body.description || "").trim(), category,
    priority: body.priority || "medium", status: "active", startDate: body.startDate || nowIso(), deadline: body.deadline,
    requiredSkills: body.requiredSkills || [], managerId: user.uid, createdAt: nowIso(), updatedAt: nowIso() };
  set("projects", id, p);
  const created = [];
  const notified = new Set();
  for (const t of drafts) {
    if (!t.assigneeId || !get("users", t.assigneeId)) continue;
    const tid = newId("task");
    const doc = { id: tid, projectId: id, stage: t.stage || "General", title: (t.title || "").trim(),
      description: (t.description || "").trim(), priority: t.priority || p.priority, status: "todo", progress: 0,
      assigneeId: t.assigneeId, dueDate: t.dueDate, requiredSkills: t.requiredSkills || [],
      estimatedHours: Number(t.estimatedHours || 8), assignmentReason: t.assignmentReason || "Assigned by manager",
      comments: [], createdBy: user.uid, createdAt: nowIso(), updatedAt: nowIso() };
    set("tasks", tid, doc); created.push(doc);
    if (!notified.has(t.assigneeId)) {
      notified.add(t.assigneeId);
      notify(t.assigneeId, "task_assigned", `New project assignment: ${p.title}`,
        `${user.displayName} assigned you '${doc.title}' (due ${(doc.dueDate || "").slice(0, 10)}).`, "tasks", tid, "high");
    }
  }
  logActivity(user.uid, user.displayName, "project_launched", `Launched '${p.title}' with ${created.length} tasks.`, "project", id);
  reminderSweep();
  return { project: enrichProject(p, list("tasks"), maps().users), tasks: created };
});
route("DELETE", "/api/projects/:id", ({ user, params }) => {
  requireManager(user);
  const p = get("projects", params.id);
  if (!p) throw new HttpError(404, "Project not found.");
  for (const t of list("tasks")) if (t.projectId === p.id) del("tasks", t.id);
  del("projects", p.id);
  return { deleted: true };
});

route("GET", "/api/tasks", ({ user, query }) => {
  let tasks = list("tasks");
  if (query.get("project_id")) tasks = tasks.filter((t) => t.projectId === query.get("project_id"));
  if (query.get("assignee_id")) tasks = tasks.filter((t) => t.assigneeId === query.get("assignee_id"));
  if (query.get("mine_only") === "true") tasks = tasks.filter((t) => t.assigneeId === user.uid);
  const { projects, users } = maps();
  return { tasks: tasks.map((t) => enrichTask(t, projects, users))
    .sort((a, b) => (a.status === "done") - (b.status === "done") || (a.dueDate || "").localeCompare(b.dueDate || "")) };
});
route("POST", "/api/tasks", ({ user, body }) => {
  requireManager(user);
  const p = get("projects", body.projectId);
  if (!p) throw new HttpError(404, "Project not found.");
  if (!get("users", body.assigneeId)) throw new HttpError(404, "Employee not found.");
  need((body.title || "").trim().length >= 3, "Task title must be at least 3 characters.");
  need(validDate(body.dueDate), "Please choose a valid due date.");
  const id = newId("task");
  const doc = { id, projectId: body.projectId, stage: body.stage || "General", title: (body.title || "").trim(),
    description: (body.description || "").trim(), priority: body.priority || "medium", status: "todo", progress: 0,
    assigneeId: body.assigneeId, dueDate: body.dueDate, requiredSkills: body.requiredSkills || [],
    estimatedHours: Number(body.estimatedHours || 8), assignmentReason: "Added by manager", comments: [],
    createdBy: user.uid, createdAt: nowIso(), updatedAt: nowIso() };
  set("tasks", id, doc);
  notify(body.assigneeId, "task_assigned", `New assignment: ${doc.title}`, `${user.displayName} assigned you '${doc.title}' in ${p.title}.`, "tasks", id, "high");
  reminderSweep();
  const m = maps();
  return { task: enrichTask(doc, m.projects, m.users) };
});
route("PATCH", "/api/tasks/:id", ({ user, params, body }) => {
  const task = get("tasks", params.id);
  if (!task) throw new HttpError(404, "Task not found.");
  const isMgr = user.role === "manager";
  if (!isMgr && task.assigneeId !== user.uid) throw new HttpError(403, "Employees can only update their own tasks.");
  if (body.status != null) need(TASK_STATUSES.includes(body.status), "Unknown task status.");
  if (body.progress != null) {
    const n = Number(body.progress);
    need(Number.isFinite(n), "Progress must be a number.");
    body.progress = Math.max(0, Math.min(100, Math.round(n)));
  }
  if (isMgr && body.assigneeId != null) need(get("users", body.assigneeId), "Employee not found.");
  if (isMgr && body.dueDate != null) need(validDate(body.dueDate), "Please choose a valid due date.");
  const upd = { updatedAt: nowIso() };
  if (isMgr) {
    for (const k of ["title", "description", "priority", "assigneeId", "dueDate"]) if (body[k] != null) upd[k] = body[k];
  } else if (body.assigneeId != null || body.dueDate != null) {
    throw new HttpError(403, "Only managers can reassign or change deadlines.");
  }
  let status = body.status ?? task.status ?? "todo";
  let progress = body.progress ?? task.progress ?? 0;
  if (body.status === "done") progress = 100;
  else if (body.progress === 100 && body.status == null) status = "done";
  else if (body.progress != null && body.progress > 0 && body.progress < 100 && status === "todo") status = "in_progress";
  else if (body.status === "todo" && body.progress == null) progress = 0;
  else if (body.status != null && body.status !== "done" && body.progress == null && progress >= 100) progress = 90;
  upd.status = status; upd.progress = progress;
  if (body.comment && body.comment.trim()) {
    upd.comments = [...(task.comments || []), { id: newId("c"), authorId: user.uid, authorName: user.displayName,
      text: body.comment.trim(), createdAt: nowIso() }];
  }
  const updated = update("tasks", params.id, upd);
  if (isMgr && upd.assigneeId && upd.assigneeId !== task.assigneeId) {
    notify(upd.assigneeId, "task_assigned", `New assignment: ${updated.title}`,
      `${user.displayName} assigned you '${updated.title}' (due ${(updated.dueDate || "").slice(0, 10)}).`, "tasks", params.id, "high");
  }
  if (isMgr && upd.dueDate && upd.dueDate !== task.dueDate && updated.assigneeId) {
    notify(updated.assigneeId, "deadline_changed", `Deadline changed: ${updated.title}`,
      `New due date: ${(upd.dueDate || "").slice(0, 10)}.`, "tasks", params.id, "high");
  }
  const p = get("projects", task.projectId);
  if (p) {
    const pt = list("tasks").filter((t) => t.projectId === p.id);
    if (pt.length && pt.every((t) => t.status === "done")) update("projects", p.id, { status: "completed" });
    else if (p.status === "completed") update("projects", p.id, { status: "active" });
    if (!isMgr && ["done", "blocked"].includes(status) && status !== task.status) {
      notify(p.managerId || "mgr_elena", "task_update",
        `${user.displayName} ${status === "done" ? "completed" : "needs help with"}: ${updated.title}`,
        `Project '${p.title}' — '${updated.title}' is now ${status.replace("_", " ")} (${progress}%).`, "tasks", params.id,
        status === "blocked" ? "urgent" : "normal");
    }
  }
  logActivity(user.uid, user.displayName, "task_progress", `Updated '${updated.title}' → ${status.replace("_", " ")} (${progress}%).`, "task", params.id);
  const m = maps();
  return { task: enrichTask(updated, m.projects, m.users) };
});

route("GET", "/api/meetings", () => {
  const { users } = maps();
  const meetings = list("meetings").map((m) => {
    const attendees = (m.attendeeIds || []).filter((id) => users[id]).map((id) => ({ uid: id,
      displayName: users[id].displayName, jobTitle: users[id].jobTitle, team: users[id].team || "Employees",
      ack: (m.acks || {})[id] }));
    return { ...m, organizerName: users[m.organizerId]?.displayName || "Manager", attendees,
      teams: [...new Set(attendees.map((a) => a.team))].sort() };
  });
  meetings.sort((a, b) => (b.urgentSentAt || b.createdAt || "").localeCompare(a.urgentSentAt || a.createdAt || ""));
  return { meetings };
});
const activeEmployeeIds = () => list("users").filter((u) => u.role === "employee" && u.active !== false).map((u) => u.uid);
route("POST", "/api/meetings", ({ user, body }) => {
  requireManager(user);
  need((body.title || "").trim().length >= 3, "Meeting title must be at least 3 characters.");
  need(validDate(body.scheduledAt), "Please choose a valid meeting date and time.");
  const id = newId("mtg");
  const doc = { id, title: (body.title || "").trim(), agenda: (body.agenda || "").trim(), scheduledAt: body.scheduledAt,
    location: (body.location || "").trim(), attendeeIds: body.attendeeIds?.length ? body.attendeeIds : activeEmployeeIds(),
    organizerId: user.uid, urgentSentAt: null, isUrgentHallCall: false, acks: {}, createdAt: nowIso() };
  set("meetings", id, doc);
  if (body.notifyImmediately !== false) {
    for (const uid of doc.attendeeIds) {
      notify(uid, "meeting_scheduled", `Meeting scheduled: ${doc.title}`,
        `${user.displayName} scheduled '${doc.title}' at ${doc.location} (${(doc.scheduledAt || "").slice(0, 16).replace("T", " ")}).`, "meetings", id);
    }
  }
  return { meeting: doc };
});
route("POST", "/api/meetings/urgent-hall-summon", ({ user, body }) => {
  requireManager(user);
  const mins = Math.max(1, Math.min(120, Number(body.minutesUntilStart) || 10));
  const hall = (body.hall || "Main Hall").trim();
  const topic = (body.topic || "Team sync").trim();
  const id = newId("mtg");
  const start = new Date(Date.now() + mins * 60000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const ids = body.attendeeIds?.length ? body.attendeeIds : activeEmployeeIds();
  const doc = { id, title: `URGENT HALL MEETING: ${topic}`, agenda: `Called by ${user.displayName}. Please gather at ${hall} within ${mins} minutes.`,
    scheduledAt: start, location: hall, attendeeIds: ids, organizerId: user.uid, urgentSentAt: nowIso(),
    minutesUntilStart: mins, isUrgentHallCall: true, acks: {}, createdAt: nowIso() };
  set("meetings", id, doc);
  for (const uid of ids) {
    notify(uid, "meeting_urgent_10min", `URGENT: Come to ${hall} in ${mins} minutes!`,
      `${user.displayName} called a meeting '${topic}' at ${hall}. Starts in ${mins} mins.`, "meetings", id, "critical",
      { hall, startsAt: start, minutesUntilStart: mins });
  }
  return { meeting: doc, notifiedCount: ids.length };
});
route("POST", "/api/meetings/:id/notify-10min", ({ user, params }) => {
  requireManager(user);
  const m = get("meetings", params.id);
  if (!m) throw new HttpError(404, "Meeting not found.");
  const start = new Date(Date.now() + 600000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const updated = update("meetings", m.id, { urgentSentAt: nowIso(), scheduledAt: start, minutesUntilStart: 10, isUrgentHallCall: true });
  const ids = m.attendeeIds?.length ? m.attendeeIds : activeEmployeeIds();
  for (const uid of ids) {
    notify(uid, "meeting_urgent_10min", `URGENT: Come to ${m.location} in 10 minutes!`,
      `${user.displayName} is starting '${m.title}' at ${m.location} in 10 minutes.`, "meetings", m.id, "critical",
      { hall: m.location, startsAt: start, minutesUntilStart: 10 });
  }
  return { meeting: updated, notifiedCount: ids.length };
});
route("POST", "/api/meetings/:id/ack", ({ user, params, body }) => {
  const m = get("meetings", params.id);
  if (!m) throw new HttpError(404, "Meeting not found.");
  need(body.status, "Please choose a response.");
  const acks = { ...(m.acks || {}), [user.uid]: { status: body.status, note: (body.note || "").trim(),
    displayName: user.displayName, updatedAt: nowIso() } };
  const updated = update("meetings", m.id, { acks });
  if (m.organizerId !== user.uid) {
    notify(m.organizerId || "mgr_elena", "meeting_rsvp", `${user.displayName}: ${(body.status || "").replace(/_/g, " ")}`,
      `Responded to '${m.title}'${body.note ? ` — ${body.note}` : "."}`, "meetings", m.id);
  }
  return { meeting: updated };
});
route("DELETE", "/api/meetings/:id", ({ user, params }) => { requireManager(user); del("meetings", params.id); return { deleted: true }; });

route("GET", "/api/reports", () => ({ reports: list("reports") }));
route("POST", "/api/reports", ({ user, body }) => {
  need((body.title || body.summary || "").trim(), "Please add a title or summary to the report.");
  const id = newId("rep");
  return { report: set("reports", id, { id, ...body, authorId: user.uid, authorName: user.displayName, status: "pending_review", createdAt: nowIso() }) };
});
route("PATCH", "/api/reports/:id/review", ({ user, params, body }) => {
  requireManager(user);
  return { report: update("reports", params.id, { status: "reviewed", reviewNote: body.note || "", reviewedBy: user.displayName }) };
});

route("GET", "/api/directory", () => {
  const tasks = list("tasks");
  const members = list("users").filter((u) => u.active !== false).map((u) => {
    const ut = tasks.filter((t) => t.assigneeId === u.uid);
    const act = ut.filter((t) => t.status !== "done");
    return { ...sanitize(u), stats: {
      totalTasks: ut.length, activeTasks: act.length, doneTasks: ut.filter((t) => t.status === "done").length,
      blockedTasks: ut.filter((t) => t.status === "blocked").length,
      avgProgress: ut.length ? Math.round(ut.reduce((s, t) => s + Number(t.progress || 0), 0) / ut.length) : 0,
      workloadPct: Math.min(100, act.length * 28) } };
  });
  members.sort((a, b) => (a.role !== "manager") - (b.role !== "manager") || a.displayName.localeCompare(b.displayName));
  return { members };
});
route("PATCH", "/api/directory/me/availability", ({ user, body }) =>
  ({ user: sanitize(update("users", user.uid, { availabilityStatus: body.availabilityStatus, updatedAt: nowIso() })) }));
route("PATCH", "/api/directory/me/profile", ({ user, body }) => {
  const patch = Object.fromEntries(Object.entries(body || {}).filter(([k, v]) => v != null && !["role", "uid", "password", "email"].includes(k)));
  return { user: sanitize(update("users", user.uid, { ...patch, updatedAt: nowIso() })) };
});
route("GET", "/api/directory/messages", ({ user }) => ({
  messages: list("direct_messages").filter((m) => m.senderId === user.uid || m.recipientId === user.uid)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")),
}));
route("POST", "/api/directory/messages", ({ user, body }) => {
  const r = get("users", body.recipientId);
  if (!r) throw new HttpError(404, "Recipient not found.");
  need((body.message || "").trim(), "Please write a message.");
  const id = newId("msg");
  const doc = { id, senderId: user.uid, senderName: user.displayName, senderRole: user.role, recipientId: r.uid,
    recipientName: r.displayName, subject: (body.subject || "").trim() || "Message", message: (body.message || "").trim(),
    urgent: Boolean(body.urgent), createdAt: nowIso() };
  set("direct_messages", id, doc);
  notify(r.uid, "direct_message", `${doc.urgent ? "[URGENT] " : ""}Message from ${user.displayName}`,
    `${doc.subject}: ${doc.message.slice(0, 140)}`, "directory", id, doc.urgent ? "urgent" : "normal");
  return { message: doc };
});

route("GET", "/api/directives", () => ({
  directives: list("directives").sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).slice(0, 25),
}));
route("POST", "/api/directives", ({ user, body }) => {
  requireManager(user);
  need((body.title || "").trim() && (body.message || "").trim(), "Please add a title and a message.");
  const id = newId("dir");
  const target = body.targetEmployeeId ? get("users", body.targetEmployeeId) : null;
  const doc = { id, title: (body.title || "").trim(), message: (body.message || "").trim(), category: body.category || "announcement",
    targetEmployeeId: body.targetEmployeeId || null, targetEmployeeName: target?.displayName || null,
    authorId: user.uid, authorName: user.displayName, createdAt: nowIso() };
  set("directives", id, doc);
  for (const uid of activeEmployeeIds()) {
    notify(uid, "company_directive", `Manager update: ${doc.title}`, doc.message.slice(0, 160), "dashboard", id,
      doc.category === "sprint_goal" ? "high" : "normal");
  }
  return { directive: doc };
});
route("DELETE", "/api/directives/:id", ({ user, params }) => { requireManager(user); del("directives", params.id); return { deleted: true }; });

route("GET", "/api/leaves", ({ user }) => {
  let items = list("leaves");
  if (user.role !== "manager") items = items.filter((l) => l.employeeId === user.uid || l.status === "approved");
  return { leaves: items.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")) };
});
route("POST", "/api/leaves", ({ user, body }) => {
  need(validDate(body.startDate) && validDate(body.endDate), "Please choose start and end dates.");
  need(new Date(body.endDate) >= new Date(body.startDate), "End date cannot be before the start date.");
  need(daysRemaining(body.startDate) >= 0, "Leave cannot start in the past.");
  const clash = list("leaves").find((l) => l.employeeId === user.uid && l.status !== "rejected"
    && l.startDate <= body.endDate && l.endDate >= body.startDate);
  need(!clash, `You already have a ${clash?.status} request for ${clash?.startDate} to ${clash?.endDate}.`);
  const id = newId("lv");
  const doc = { id, employeeId: user.uid, employeeName: user.displayName, team: user.team || "Employees",
    leaveType: body.leaveType || "annual_leave", startDate: body.startDate, endDate: body.endDate,
    reason: (body.reason || "").trim(), status: "pending", decisionNote: "", reviewedBy: null, createdAt: nowIso() };
  set("leaves", id, doc);
  for (const m of list("users").filter((u) => u.role === "manager" && u.uid !== user.uid)) {
    notify(m.uid, "leave_requested", `Leave request from ${user.displayName}`,
      `${doc.leaveType.replace("_", " ")}: ${doc.startDate} to ${doc.endDate}.`, "leave", id);
  }
  return { leave: doc };
});
route("PATCH", "/api/leaves/:id", ({ user, params, body }) => {
  requireManager(user);
  const l = get("leaves", params.id);
  if (!l) throw new HttpError(404, "Request not found.");
  need(["approved", "rejected"].includes(body.status), "Decision must be approved or rejected.");
  need(l.status === "pending", `This request was already ${l.status}.`);
  const updated = update("leaves", l.id, { status: body.status, decisionNote: (body.note || "").trim(), reviewedBy: user.displayName });
  notify(l.employeeId, "leave_decision", `Leave request ${body.status}`,
    `${user.displayName} ${body.status} your request (${l.startDate} to ${l.endDate}).`, "leave", l.id);
  return { leave: updated };
});

route("GET", "/api/notifications", ({ user }) => {
  reminderSweep();
  const mine = list("notifications").filter((n) => n.recipientId === user.uid)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  return { notifications: mine.slice(0, 60), unreadCount: mine.filter((n) => !n.read).length,
    deadlineRadar: deadlineRadar(user),
    activityFeed: list("activity_logs").sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")).slice(0, 25) };
});
route("POST", "/api/notifications/check-deadlines", () => reminderSweep());
route("PATCH", "/api/notifications/:id/read", ({ user, params }) => {
  const n = get("notifications", params.id);
  if (!n || n.recipientId !== user.uid) throw new HttpError(404, "Notification not found.");
  return { notification: update("notifications", n.id, { read: true, readAt: nowIso() }) };
});
route("POST", "/api/notifications/read-all", ({ user }) => {
  let c = 0;
  for (const n of list("notifications")) {
    if (n.recipientId === user.uid && !n.read) { update("notifications", n.id, { read: true, readAt: nowIso() }); c += 1; }
  }
  return { markedRead: c };
});

function routesCall(method, path, body, token) {
  const url = new URL(path, "http://local");
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = url.pathname.match(r.re);
    if (!m) continue;
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    const user = r.auth ? currentUser(token) : null;
    return r.handler({ user, params, body: body || {}, query: url.searchParams });
  }
  throw new HttpError(404, "Not found");
}

export async function localRequest(path, options = {}, token = "") {
  const method = (options.method || "GET").toUpperCase();
  let body = {};
  if (options.body instanceof FormData) body = Object.fromEntries(options.body.entries());
  else if (options.body) body = JSON.parse(options.body);
  await new Promise((r) => setTimeout(r, 60));
  return clone(routesCall(method, path, body, token));
}

export function resetDemoData() {
  DB = null;
  localStorage.removeItem(DB_KEY);
}
