import React, { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Kanban, ListFilter, Plus, Search } from "lucide-react";
import { api } from "../api/client";

const STATUS_LABELS = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "In Review",
  blocked: "Blocked",
  done: "Completed",
};

export function TasksWorkspace({
  user,
  tasks,
  projects,
  employees,
  initialProjectFilter = "",
  onRefresh,
}) {
  const isManager = user.role === "manager";
  const [viewMode, setViewMode] = useState("list"); // "list" | "kanban"
  const [projectFilter, setProjectFilter] = useState(initialProjectFilter);
  const [mineOnly, setMineOnly] = useState(!isManager);
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState("");
  const [savedId, setSavedId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [progressDrafts, setProgressDrafts] = useState({});
  const [noteInputs, setNoteInputs] = useState({});
  const [showAddTask, setShowAddTask] = useState(false);

  // Add single task form for manager
  const [newTask, setNewTask] = useState({
    projectId: projects[0]?.id || "",
    title: "",
    stage: "Engineering",
    priority: "high",
    assigneeId: employees[0]?.uid || "",
    dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    description: "",
  });

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (projectFilter && t.projectId !== projectFilter) return false;
      if (mineOnly && t.assigneeId !== user.uid) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !t.title.toLowerCase().includes(q) &&
          !(t.projectTitle || "").toLowerCase().includes(q) &&
          !(t.assigneeName || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [tasks, projectFilter, mineOnly, search, user.uid]);

  const handleTaskUpdate = async (taskId, patch) => {
    setSavingId(taskId);
    setErrorMsg("");
    try {
      await api.updateTask(taskId, patch);
      if (patch.comment) {
        setNoteInputs((prev) => ({ ...prev, [taskId]: "" }));
      }
      setProgressDrafts((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
      setSavedId(taskId);
      setTimeout(() => setSavedId((curr) => (curr === taskId ? "" : curr)), 2000);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not save task update.");
    } finally {
      setSavingId("");
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      await api.createTask({
        ...newTask,
        dueDate: new Date(`${newTask.dueDate}T17:00:00Z`).toISOString(),
      });
      setShowAddTask(false);
      setNewTask((prev) => ({ ...prev, title: "", description: "" }));
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not create task.");
    }
  };

  const canEditTask = (task) => isManager || task.assigneeId === user.uid;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.15rem" }}>
      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: "0.75rem 1rem",
            borderRadius: 10,
            background: "rgba(244, 63, 94, 0.14)",
            border: "1px solid rgba(244, 63, 94, 0.4)",
            color: "#fda4af",
            fontSize: "0.85rem",
          }}
        >
          {errorMsg}
        </div>
      )}
      {/* Controls Bar */}
      <div
        className="glass-card"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.75rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
          <div style={{ position: "relative" }}>
            <Search size={15} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
            <input
              className="input"
              style={{ paddingLeft: "2rem", width: 220 }}
              placeholder="Search tasks or owners..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="select"
            style={{ width: 230 }}
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.completionPct}%)
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`btn btn-sm ${mineOnly ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setMineOnly((v) => !v)}
          >
            {mineOnly ? "Showing: My Tasks" : "Showing: All Team Tasks"}
          </button>
        </div>

        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === "list" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setViewMode("list")}
          >
            <ListFilter size={15} /> Progress List
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === "kanban" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setViewMode("kanban")}
          >
            <Kanban size={15} /> Kanban Board
          </button>
          {isManager && (
            <button
              type="button"
              className="btn btn-sm btn-manager"
              onClick={() => setShowAddTask((v) => !v)}
            >
              <Plus size={15} /> Add Task
            </button>
          )}
        </div>
      </div>

      {/* Manager Quick Add Task */}
      {isManager && showAddTask && (
        <form className="glass-card glow-border" onSubmit={handleCreateTask}>
          <h3 style={{ margin: "0 0 0.85rem", fontFamily: "var(--font-display)" }}>Assign Additional Task</h3>
          <div className="grid-3">
            <div className="field">
              <label>Project</label>
              <select
                className="select"
                value={newTask.projectId}
                onChange={(e) => setNewTask({ ...newTask, projectId: e.target.value })}
                required
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Task Title</label>
              <input
                className="input"
                value={newTask.title}
                onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                placeholder="e.g., OAuth token refresh endpoint"
                required
              />
            </div>
            <div className="field">
              <label>Stage</label>
              <input
                className="input"
                value={newTask.stage}
                onChange={(e) => setNewTask({ ...newTask, stage: e.target.value })}
              />
            </div>
          </div>
          <div className="grid-3">
            <div className="field">
              <label>Assign To</label>
              <select
                className="select"
                value={newTask.assigneeId}
                onChange={(e) => setNewTask({ ...newTask, assigneeId: e.target.value })}
              >
                {employees.map((emp) => (
                  <option key={emp.uid} value={emp.uid}>{emp.displayName}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Deadline</label>
              <input
                type="date"
                className="input"
                value={newTask.dueDate}
                onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Priority</label>
              <select
                className="select"
                value={newTask.priority}
                onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.6rem" }}>
            <button type="submit" className="btn btn-primary btn-sm">Create &amp; Notify Assignee</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAddTask(false)}>Cancel</button>
          </div>
        </form>
      )}

      {/* List View */}
      {viewMode === "list" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          {filteredTasks.length === 0 && (
            <div className="glass-card" style={{ textAlign: "center", color: "var(--text-secondary)", padding: "2rem" }}>
              No tasks match the current filter.
            </div>
          )}

          {filteredTasks.map((task) => {
            const editable = canEditTask(task);
            return (
              <div
                key={task.id}
                className="glass-card"
                style={{
                  borderColor: task.isDeadlineAlert
                    ? "rgba(245, 158, 11, 0.55)"
                    : "var(--border-subtle)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 250 }}>
                    <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", alignItems: "center", marginBottom: "0.4rem" }}>
                      {task.stage && <span className="skill-tag">{task.stage}</span>}
                      <span className={`pill pill-${task.status}`}>{STATUS_LABELS[task.status] || task.status}</span>
                      <span className={`pill pill-${task.priority}`}>{task.priority}</span>
                      {task.isDeadlineAlert && (
                        <span className="pill pill-critical">
                          <AlertCircle size={12} />
                          {task.daysRemaining < 0
                            ? `Overdue (${Math.abs(task.daysRemaining)}d)`
                            : task.daysRemaining === 0
                            ? "Due Today!"
                            : `Due in ${task.daysRemaining}d`}
                        </span>
                      )}
                    </div>
                    <h3 style={{ margin: "0 0 0.25rem", fontSize: "1.02rem" }}>{task.title}</h3>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      Project: <strong>{task.projectTitle}</strong> · Owner: <strong>{task.assigneeName}</strong> · Due:{" "}
                      <span className="mono">{task.dueDate.slice(0, 10)}</span>
                    </div>
                    {task.description && (
                      <p style={{ margin: "0.45rem 0 0", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                        {task.description}
                      </p>
                    )}
                  </div>

                  {/* Interactive Progress & Status Controls */}
                  <div style={{ width: "min(360px, 100%)", display: "flex", flexDirection: "column", gap: "0.55rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
                      <span>Completion Progress</span>
                      <strong className="mono" style={{ color: "#F2784B" }}>
                        {progressDrafts[task.id] ?? task.progress}%
                      </strong>
                    </div>
                    {editable ? (
                      <>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          className="range-slider"
                          value={progressDrafts[task.id] ?? task.progress}
                          disabled={savingId === task.id}
                          onChange={(e) =>
                            setProgressDrafts((prev) => ({
                              ...prev,
                              [task.id]: Number(e.target.value),
                            }))
                          }
                        />
                        <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={savingId === task.id}
                            onClick={() =>
                              handleTaskUpdate(task.id, {
                                progress: progressDrafts[task.id] ?? task.progress,
                              })
                            }
                          >
                            {savingId === task.id
                              ? "Saving..."
                              : savedId === task.id
                              ? "Saved ✓"
                              : "Save Progress"}
                          </button>
                          <select
                            className="select"
                            style={{ padding: "0.42rem 0.6rem", fontSize: "0.8rem", flex: "1 1 130px", minWidth: 130 }}
                            value={task.status}
                            disabled={savingId === task.id}
                            onChange={(e) => handleTaskUpdate(task.id, { status: e.target.value })}
                          >
                            <option value="todo">To Do</option>
                            <option value="in_progress">In Progress</option>
                            <option value="review">In Review</option>
                            <option value="blocked">Blocked</option>
                            <option value="done">Completed (100%)</option>
                          </select>
                          {task.status !== "done" && (
                            <button
                              type="button"
                              className="btn btn-employee btn-sm"
                              disabled={savingId === task.id}
                              onClick={() => handleTaskUpdate(task.id, { status: "done", progress: 100 })}
                            >
                              <CheckCircle2 size={14} /> Complete
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${task.progress}%` }} />
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Update Comment */}
                {editable && (
                  <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem", paddingTop: "0.7rem", borderTop: "1px solid var(--border-subtle)" }}>
                    <input
                      className="input"
                      style={{ padding: "0.45rem 0.75rem", fontSize: "0.82rem" }}
                      placeholder="Add a live progress note visible to manager & teammates..."
                      value={noteInputs[task.id] || ""}
                      onChange={(e) => setNoteInputs((prev) => ({ ...prev, [task.id]: e.target.value }))}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={!noteInputs[task.id]?.trim() || savingId === task.id}
                      onClick={() => handleTaskUpdate(task.id, { comment: noteInputs[task.id] })}
                    >
                      Post Note
                    </button>
                  </div>
                )}

                {task.comments?.length > 0 && (
                  <div style={{ marginTop: "0.55rem", display: "grid", gap: "0.3rem" }}>
                    {task.comments.slice(-2).map((c) => (
                      <div key={c.id} style={{ fontSize: "0.77rem", color: "var(--text-secondary)" }}>
                        <strong style={{ color: "#a5b4fc" }}>{c.authorName}:</strong> {c.text}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Kanban Board */
        <div className="kanban-grid">
          {["todo", "in_progress", "blocked", "done"].map((colStatus) => {
            const colTasks = filteredTasks.filter((t) =>
              colStatus === "in_progress"
                ? t.status === "in_progress" || t.status === "review"
                : t.status === colStatus
            );
            return (
              <div key={colStatus} className="kanban-col">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className={`pill pill-${colStatus}`}>{STATUS_LABELS[colStatus]}</span>
                  <span className="mono" style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    {colTasks.length}
                  </span>
                </div>
                {colTasks.map((t) => (
                  <div
                    key={t.id}
                    style={{
                      padding: "0.75rem",
                      borderRadius: 11,
                      background: "rgba(15, 23, 46, 0.85)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div style={{ fontSize: "0.72rem", color: "#F9A27F", marginBottom: "0.2rem" }}>
                      {t.stage} · {t.projectTitle}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: "0.86rem", marginBottom: "0.45rem" }}>{t.title}</div>
                    <div className="progress-track" style={{ marginBottom: "0.4rem" }}>
                      <div className="progress-fill" style={{ width: `${t.progress}%` }} />
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                      <span>{t.assigneeName}</span>
                      <span className="mono">{t.progress}%</span>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
