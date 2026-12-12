// Logic tests for the in-browser TaskFlex backend. Run: npm test
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const { localRequest, autoPriority } = await import("../src/api/localBackend.js");
let pass = 0, fail = 0;
const ok = (c, name, extra = "") => { if (c) pass++; else { fail++; console.log("FAIL:", name, extra); } };
const call = async (method, path, body, tok = "") => { try { return { ok: true, data: await localRequest(path, { method, body: body ? JSON.stringify(body) : undefined }, tok) }; } catch (e) { return { ok: false, status: e.status, msg: e.message }; } };
const day = (d) => { const t = new Date(Date.now() + d * 86400000); return t.toISOString().slice(0, 10); };

// --- auth
let r = await call("POST", "/api/auth/login", { email: "elena.vance@taskflex.io", password: "Manager@2026", portal: "manager" });
ok(r.ok && r.data.accessToken, "manager login"); const M = r.data?.accessToken;
r = await call("POST", "/api/auth/login", { email: "marcus.chen@taskflex.io", password: "Employee@2026", portal: "employee" });
ok(r.ok, "employee login"); const E = r.data?.accessToken;
ok(!(await call("POST", "/api/auth/login", { email: "marcus.chen@taskflex.io", password: "x", portal: "employee" })).ok, "wrong password rejected");
r = await call("POST", "/api/auth/login", { email: "marcus.chen@taskflex.io", password: "Employee@2026", portal: "manager" });
ok(!r.ok && r.status === 403, "employee blocked from manager portal");
ok(!(await call("POST", "/api/auth/register", { displayName: "A", email: "bad", password: "123456", portal: "employee" })).ok, "register bad email/name rejected");
ok(!(await call("POST", "/api/auth/register", { displayName: "New Dev", email: "marcus.chen@taskflex.io", password: "123456", portal: "employee" })).ok, "duplicate email rejected");
r = await call("POST", "/api/auth/register", { displayName: "New Dev", email: "new.dev@taskflex.io", password: "secret1", portal: "employee", team: "Backend & API Team" });
ok(r.ok && r.data.user.role === "employee" && !r.data.user.password, "register works, password not returned");
ok((await call("POST", "/api/auth/login", { email: "NEW.DEV@taskflex.io", password: "secret1", portal: "employee" })).ok, "new user can log in (case-insensitive email)");
ok(!(await call("GET", "/api/auth/me", null, "local.nobody")).ok, "bad token rejected");

// --- priority rule
ok(autoPriority(0) === "critical" && autoPriority(1) === "critical" && autoPriority(3) === "high" && autoPriority(7) === "medium" && autoPriority(8) === "low" && autoPriority(-2) === "critical" && autoPriority(2, "done") === null, "autoPriority thresholds");

// --- blueprint + allocation
const preview = async (title, description, category) => (await call("POST", "/api/projects/preview-workflow", { title, description, category, deadline: day(10) + "T17:00:00Z", requiredSkills: ["HTML", "CSS", "JavaScript"] }, M)).data.plan;
let p = await preview("Payroll Dashboard", "charts with REST API and QA");
ok(p.blueprint === "dashboard_ui", "title decides blueprint", p.blueprint);
p = await preview("Billing Service", "REST API with auth");
ok(p.blueprint === "backend_api", "backend blueprint");
const users = Object.fromEntries((await call("GET", "/api/directory", null, M)).data.members.map(u => [u.uid, u]));
const teamOf = uid => users[uid]?.team;
const expect = { "Backend API": "Backend & API Team", "Frontend": "Frontend Team", "QA & Security": "Testing & QA Team", "UI / UX Design": "UI/UX Design Team", "Database & Firebase": "Database & Cloud Team", "Architecture": "Backend & API Team", "Backend Integration": "Backend & API Team", "QA & Release": "Testing & QA Team" };
for (const t of [...p.tasks, ...(await preview("Customer Signup Form", "")).tasks, ...(await preview("Sales Analytics Dashboard", "")).tasks]) {
  if (expect[t.stage]) ok(teamOf(t.assigneeId) === expect[t.stage], `stage ${t.stage} → right team`, `${t.assigneeName} (${teamOf(t.assigneeId)})`);
}
ok(p.tasks.every((t, i, a) => i === 0 || t.dueDate >= a[i - 1].dueDate), "stage due dates in order");
ok(p.tasks.every(t => t.dueDate.slice(0, 10) <= day(10)), "no stage after project deadline");

// --- project create validation
ok(!(await call("POST", "/api/projects", { title: "", deadline: day(5) }, M)).ok, "empty title rejected");
ok(!(await call("POST", "/api/projects", { title: "Old thing", deadline: day(-3) }, M)).ok, "past deadline rejected");
ok(!(await call("POST", "/api/projects", { title: "Sneaky", deadline: day(5), autoDivide: true }, E)).ok, "employee cannot create project");
r = await call("POST", "/api/projects", { title: "Payroll Dashboard", description: "charts", deadline: day(2) + "T17:00:00Z", autoDivide: true, requiredSkills: [] }, M);
ok(r.ok && r.data.tasks.length >= 4, "project created with auto tasks", r.msg);
const PID = r.data?.project.id;
ok(r.data?.project.priority === "high", "project priority auto from deadline (2 days → high)", r.data?.project.priority);
let tasks = (await call("GET", `/api/tasks?project_id=${PID}`, null, M)).data.tasks;
ok(tasks.every(t => t.priority === autoPriority(t.daysRemaining, t.status)), "task priorities follow days left");
const T = tasks[0]; const owner = T.assigneeId;

// notifications to assignees
const ownerTok = "local." + owner;
let n = (await call("GET", "/api/notifications", null, ownerTok)).data;
ok(n.notifications.some(x => x.type === "task_assigned" && x.message.includes("Payroll")), "assignee notified of new task");

// --- task updates & permissions
ok(!(await call("PATCH", `/api/tasks/${T.id}`, { progress: 50 }, owner === "emp_marcus" ? "local.emp_aisha" : E)).ok, "employee cannot edit others' task");
r = await call("PATCH", `/api/tasks/${T.id}`, { progress: 40 }, ownerTok);
ok(r.ok && r.data.task.status === "in_progress" && r.data.task.progress === 40, "progress moves todo → in_progress");
r = await call("PATCH", `/api/tasks/${T.id}`, { progress: 250 }, ownerTok);
ok(r.ok && r.data.task.progress === 100 && r.data.task.status === "done", "progress clamped to 100 → done", JSON.stringify(r.data?.task?.progress));
r = await call("PATCH", `/api/tasks/${T.id}`, { status: "in_progress" }, ownerTok);
ok(r.ok && r.data.task.progress < 100, "reopening done task drops progress below 100");
ok(!(await call("PATCH", `/api/tasks/${T.id}`, { status: "flying" }, ownerTok)).ok, "unknown status rejected");
ok(!(await call("PATCH", `/api/tasks/${T.id}`, { dueDate: day(9) }, ownerTok)).ok, "employee cannot change deadline");
r = await call("PATCH", `/api/tasks/${T.id}`, { status: "blocked" }, ownerTok);
n = (await call("GET", "/api/notifications", null, M)).data;
ok(n.notifications.some(x => x.type === "task_update" && x.title.includes("needs help")), "manager notified when task blocked");
const other = Object.values(users).find(u => u.role === "employee" && u.uid !== owner).uid;
await call("PATCH", `/api/tasks/${T.id}`, { assigneeId: other }, M);
n = (await call("GET", "/api/notifications", null, "local." + other)).data;
ok(n.notifications.some(x => x.type === "task_assigned" && x.entityId === T.id), "reassigned employee notified");
await call("PATCH", `/api/tasks/${T.id}`, { assigneeId: owner }, M);
for (const t of tasks) await call("PATCH", `/api/tasks/${t.id}`, { status: "done" }, M);
let proj = (await call("GET", "/api/projects", null, M)).data.projects.find(x => x.id === PID);
ok(proj.status === "completed" && proj.completionPct === 100, "project completes when all tasks done");
await call("PATCH", `/api/tasks/${T.id}`, { status: "review" }, M);
proj = (await call("GET", "/api/projects", null, M)).data.projects.find(x => x.id === PID);
ok(proj.status === "active", "project reopens if a task reopens");

// --- reminders (12h window, no duplicates)
const before = (await call("GET", "/api/notifications", null, M)).data.notifications.length;
await call("POST", "/api/notifications/check-deadlines", null, M);
await call("POST", "/api/notifications/check-deadlines", null, M);
const after = (await call("GET", "/api/notifications", null, M)).data.notifications.length;
ok(after === before, "reminders not duplicated within 12 hours", `${before}→${after}`);
const radar = (await call("GET", "/api/projects", null, E)).data.deadlineRadar;
ok(radar.every(x => x.assigneeId === "emp_marcus"), "employee radar shows only own tasks");

// --- leave
ok(!(await call("POST", "/api/leaves", { leaveType: "annual_leave", startDate: day(5), endDate: day(3) }, E)).ok, "leave end before start rejected");
ok(!(await call("POST", "/api/leaves", { leaveType: "annual_leave", startDate: day(-5), endDate: day(-3) }, E)).ok, "leave in the past rejected");
r = await call("POST", "/api/leaves", { leaveType: "annual_leave", startDate: day(0), endDate: day(3) }, E);
ok(r.ok, "leave request accepted", r.msg); const LID = r.data?.leave.id;
ok(!(await call("POST", "/api/leaves", { leaveType: "annual_leave", startDate: day(1), endDate: day(2) }, E)).ok, "overlapping leave rejected");
ok(!(await call("PATCH", `/api/leaves/${LID}`, { status: "approved" }, E)).ok, "employee cannot approve leave");
ok((await call("PATCH", `/api/leaves/${LID}`, { status: "approved" }, M)).ok, "manager approves leave");
ok(!(await call("PATCH", `/api/leaves/${LID}`, { status: "rejected" }, M)).ok, "decided leave cannot be decided again");
n = (await call("GET", "/api/notifications", null, E)).data;
ok(n.notifications.some(x => x.type === "leave_decision"), "employee notified of decision");
const many = [];
for (const title of ["Signup Form A", "Client Portal UI", "Pricing Dashboard"]) many.push(...(await preview(title, "")).tasks);
ok(many.every(t => t.assigneeId !== "emp_marcus"), "employee on approved leave not auto-assigned");

// --- meetings
ok(!(await call("POST", "/api/meetings", { title: "", scheduledAt: "" }, M)).ok, "empty meeting rejected");
r = await call("POST", "/api/meetings", { title: "Sprint review", scheduledAt: day(1) + "T10:00:00Z", location: "Room 2" }, M);
ok(r.ok && r.data.meeting.attendeeIds.length >= 9, "meeting invites all employees");
r = await call("POST", "/api/meetings/urgent-hall-summon", { hall: "Main Hall", topic: "Release", minutesUntilStart: 10 }, M);
ok(r.ok && r.data.notifiedCount >= 9, "hall summon notifies everyone");
ok(!(await call("POST", "/api/meetings/urgent-hall-summon", {}, E)).ok, "employee cannot summon hall meeting");
ok((await call("POST", `/api/meetings/${r.data.meeting.id}/ack`, { status: "on_my_way" }, E)).ok, "employee can RSVP");

// --- misc
ok(!(await call("POST", "/api/directory/messages", { recipientId: "mgr_elena", message: "" }, E)).ok, "empty message rejected");
ok((await call("POST", "/api/directory/messages", { recipientId: "mgr_elena", subject: "Hi", message: "Need help" }, E)).ok, "message sent");
ok(!(await call("POST", "/api/directives", { title: "x", message: "y" }, E)).ok, "employee cannot post directive");
r = await call("GET", "/api/notifications", null, E); const nid = r.data.notifications[0].id;
ok(!(await call("PATCH", `/api/notifications/${nid}/read`, null, M)).ok, "cannot mark someone else's notification");
ok((await call("POST", "/api/notifications/read-all", null, E)).data.markedRead > 0 && (await call("GET", "/api/notifications", null, E)).data.unreadCount === 0, "mark all read");
ok(!(await call("DELETE", `/api/projects/${PID}`, null, E)).ok, "employee cannot delete project");
ok((await call("DELETE", `/api/projects/${PID}`, null, M)).ok && !(await call("GET", `/api/tasks?project_id=${PID}`, null, M)).data.tasks.length, "delete project removes its tasks");
console.log(`\n${pass} passed, ${fail} failed`); if (fail) process.exit(1);
