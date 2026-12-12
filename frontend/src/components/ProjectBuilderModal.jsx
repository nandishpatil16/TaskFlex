import React, { useState } from "react";
import { Cpu, Layers, Sparkles, X } from "lucide-react";
import { api } from "../api/client";
import { autoPriority } from "../api/localBackend";

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}
const PRIORITY_LABEL = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

function defaultDeadline(days = 7) {
  const d = new Date(Date.now() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export function ProjectBuilderModal({ employees, initialTemplate = null, onClose, onCreated }) {
  const [title, setTitle] = useState(initialTemplate?.title || "");
  const [description, setDescription] = useState(initialTemplate?.description || "");
  const [category, setCategory] = useState(initialTemplate?.category || "Auto-Detect");
  const [deadline, setDeadline] = useState(defaultDeadline(7));
  // Priority is calculated automatically from the days left until the deadline.
  const daysLeft = daysUntil(deadline);
  const priority = autoPriority(daysLeft, "todo") || "medium";
  const [skillsText, setSkillsText] = useState(
    initialTemplate?.skills || "HTML, CSS, JavaScript, Python, Database, Testing"
  );

  const [previewPlan, setPreviewPlan] = useState(null);
  const [draftTasks, setDraftTasks] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handlePreview = async () => {
    if (!title.trim()) {
      setError("Please enter a project title first (e.g., Customer Registration Form).");
      return;
    }
    if (daysLeft === null || daysLeft < 0) {
      setError("Please choose a deadline that is today or later.");
      return;
    }
    setError("");
    setLoadingPreview(true);
    try {
      const deadlineIso = new Date(`${deadline}T17:00:00Z`).toISOString();
      const res = await api.previewWorkflow({
        title: title.trim(),
        description: description.trim(),
        category: category === "Auto-Detect" ? null : category,
        priority,
        deadline: deadlineIso,
        requiredSkills: skillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setPreviewPlan(res.plan);
      setDraftTasks(res.plan.tasks);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPreview(false);
    }
  };

  const updateDraftTask = (idx, field, value) => {
    setDraftTasks((prev) =>
      prev.map((t, i) => (i === idx ? { ...t, [field]: value } : t))
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Project title is required.");
      return;
    }
    if (daysLeft === null || daysLeft < 0) {
      setError("Please choose a deadline that is today or later.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const deadlineIso = new Date(`${deadline}T17:00:00Z`).toISOString();
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category: category === "Auto-Detect" ? null : category,
        priority,
        deadline: deadlineIso,
        requiredSkills: skillsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        autoDivide: true,
        tasks:
          draftTasks.length > 0
            ? draftTasks.map((t) => ({
                title: t.title,
                description: t.description,
                stage: t.stage,
                priority: t.priority,
                assigneeId: t.assigneeId,
                dueDate: t.dueDate,
                requiredSkills: t.requiredSkills,
                estimatedHours: Number(t.estimatedHours || 8),
              }))
            : null,
      };
      const res = await api.createProject(payload);
      onCreated(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Create and Auto-Divide Project">
      <div className="modal-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <div className="logo-badge" style={{ width: 34, height: 34 }}>
              <Cpu size={18} color="#fff" />
            </div>
            <div>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.25rem" }}>
                Create &amp; Divide New Project
              </h2>
              <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                Enter project details and deadline to divide tasks across your team by skill
              </span>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        {error && (
          <div
            style={{
              padding: "0.7rem 0.9rem",
              borderRadius: 10,
              background: "rgba(244, 63, 94, 0.16)",
              border: "1px solid rgba(244, 63, 94, 0.4)",
              color: "#fda4af",
              fontSize: "0.84rem",
              marginBottom: "1rem",
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleCreate}>
          <div className="grid-2">
            <div className="field">
              <label>Project Title</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Enterprise Registration Form"
                required
              />
            </div>
            <div className="field">
              <label>Workflow Blueprint</label>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="Auto-Detect">Auto-Detect from Title &amp; Description</option>
                <option value="Registration Form">Registration Form (UI + Frontend + Backend + DB + QA)</option>
                <option value="Backend API">Backend API / Microservice</option>
                <option value="Dashboard UI">Analytics Dashboard &amp; UI</option>
                <option value="Full-Stack Feature">Full-Stack Feature Delivery</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label>Project Scope &amp; Requirements</label>
            <textarea
              className="textarea"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe deliverables (e.g., Multi-step registration form with client validation, REST API auth, Firestore rules, and E2E testing)..."
            />
          </div>

          <div className="grid-3">
            <div className="field">
              <label>Target Deadline</label>
              <input
                type="date"
                className="input"
                value={deadline}
                min={defaultDeadline(0)}
                onChange={(e) => setDeadline(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label>Priority (automatic)</label>
              <div className="input" style={{ display: "flex", alignItems: "center", gap: "0.5rem", background: "var(--bg-elevated)" }} aria-live="polite">
                <span className={`badge-priority ${priority}`} style={{ fontWeight: 700 }}>{PRIORITY_LABEL[priority]}</span>
                <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                  {daysLeft === null ? "" : daysLeft < 0 ? "deadline has passed" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} to deadline`}
                </span>
              </div>
            </div>
            <div className="field">
              <label>Required Skills</label>
              <input
                className="input"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1rem" }}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={handlePreview}
              disabled={loadingPreview}
            >
              <Sparkles size={16} color="#F2784B" />
              {loadingPreview ? "Analyzing Team Skills & Workload..." : "Preview Auto-Divided Workflow"}
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Layers size={16} />
              {submitting ? "Launching Project..." : "Auto-Divide & Launch Project"}
            </button>
          </div>
        </form>

        {previewPlan && (
          <div
            style={{
              marginTop: "0.5rem",
              padding: "1rem",
              borderRadius: 14,
              background: "rgba(15, 23, 46, 0.85)",
              border: "1px solid rgba(242, 120, 75, 0.3)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <strong style={{ fontSize: "0.92rem", color: "#F9A27F" }}>
                Workflow Split Preview · Blueprint: {previewPlan.blueprintLabel} ({draftTasks.length} tasks)
              </strong>
              <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                You can adjust assignees or due dates below before launching
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
              {draftTasks.map((task, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: "0.8rem",
                    borderRadius: 11,
                    background: "rgba(6, 10, 24, 0.75)",
                    border: "1px solid var(--border-subtle)",
                    display: "grid",
                    gridTemplateColumns: "1.3fr 1fr 135px",
                    gap: "0.65rem",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", gap: "0.45rem", alignItems: "center", marginBottom: "0.25rem" }}>
                      <span className="pill pill-in_progress">{task.stage}</span>
                      <span style={{ fontSize: "0.72rem", color: "#34d399" }}>
                        {task.matchScore}% Skill Match
                      </span>
                    </div>
                    <input
                      className="input"
                      style={{ padding: "0.45rem 0.65rem", fontSize: "0.84rem" }}
                      value={task.title}
                      onChange={(e) => updateDraftTask(idx, "title", e.target.value)}
                    />
                    <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                      {task.assignmentReason}
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: "0.7rem", color: "var(--text-muted)", display: "block", marginBottom: 3 }}>
                      Assigned Engineer
                    </label>
                    <select
                      className="select"
                      style={{ padding: "0.45rem 0.6rem", fontSize: "0.82rem" }}
                      value={task.assigneeId}
                      onChange={(e) => updateDraftTask(idx, "assigneeId", e.target.value)}
                    >
                      {employees.map((emp) => (
                        <option key={emp.uid} value={emp.uid}>
                          {emp.displayName} ({emp.jobTitle})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: "0.7rem", color: "var(--text-muted)", display: "block", marginBottom: 3 }}>
                      Stage Due Date
                    </label>
                    <input
                      type="date"
                      className="input"
                      style={{ padding: "0.45rem 0.5rem", fontSize: "0.8rem" }}
                      value={task.dueDate.slice(0, 10)}
                      onChange={(e) =>
                        updateDraftTask(idx, "dueDate", new Date(`${e.target.value}T17:00:00Z`).toISOString())
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
