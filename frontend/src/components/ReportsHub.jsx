import React, { useState } from "react";
import { CheckCircle2, FileText, Paperclip, Send } from "lucide-react";
import { api } from "../api/client";

export function ReportsHub({ user, reports, projects, tasks, onRefresh }) {
  const isManager = user.role === "manager";
  const [filter, setFilter] = useState("all");

  // Employee report composer
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("progress");
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [taskId, setTaskId] = useState("");
  const [content, setContent] = useState("");
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Manager feedback drafts
  const [feedbackMap, setFeedbackMap] = useState({});

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg("");
    try {
      if (file) {
        const fd = new FormData();
        fd.append("title", title);
        fd.append("category", category);
        fd.append("content", content);
        if (projectId) fd.append("projectId", projectId);
        if (taskId) fd.append("taskId", taskId);
        fd.append("file", file);
        await api.submitReportWithFile(fd);
      } else {
        await api.submitReport({
          title,
          category,
          content,
          projectId: projectId || null,
          taskId: taskId || null,
        });
      }
      setTitle("");
      setContent("");
      setFile(null);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (reportId, status) => {
    setErrorMsg("");
    try {
      await api.reviewReport(reportId, {
        status,
        feedback: feedbackMap[reportId] || "",
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not review report.");
    }
  };

  const visibleReports = reports.filter((r) => (filter === "all" ? true : r.status === filter));
  const myTasks = tasks.filter((t) => !projectId || t.projectId === projectId);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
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
      {/* Report Submission Form (Available to Employees & Managers) */}
      <div className="glass-card glow-border">
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem", marginBottom: "0.9rem" }}>
          <FileText size={20} color="#F2784B" />
          <div>
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.12rem" }}>
              Submit Report Directly Through Website
            </h2>
            <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
              Send sprint progress, blocker escalations, or QA sign-off reports straight to your manager&apos;s review queue
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="grid-3">
            <div className="field">
              <label>Report Title</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Registration Form Validation Completed"
                required
              />
            </div>
            <div className="field">
              <label>Category</label>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="progress">Progress Update</option>
                <option value="blocker">Blocker / Escalation</option>
                <option value="qa_signoff">QA Sign-off</option>
                <option value="release">Release Summary</option>
              </select>
            </div>
            <div className="field">
              <label>Related Project</label>
              <select className="select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                <option value="">General / Cross-Project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label>Related Task (Optional)</label>
              <select className="select" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                <option value="">None</option>
                {myTasks.map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Attachment (Optional .txt, .pdf, .png, .md)</label>
              <input
                type="file"
                className="input"
                style={{ padding: "0.52rem" }}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          <div className="field">
            <label>Detailed Report Summary</label>
            <textarea
              className="textarea"
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Summarize completed deliverables, metrics, test outcomes, or blockers needing manager action..."
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <Send size={15} />
            {submitting ? "Sending Report to Manager..." : "Send Report to Manager"}
          </button>
        </form>
      </div>

      {/* Reports Queue */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.7rem" }}>
        <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.12rem" }}>
          {isManager ? "Incoming Employee Reports Queue" : "My Submitted Reports & Manager Feedback"}
        </h2>
        <div style={{ display: "flex", gap: "0.45rem" }}>
          {["all", "pending_review", "reviewed", "needs_revision"].map((f) => (
            <button
              key={f}
              type="button"
              className={`btn btn-sm ${filter === f ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? "All" : f.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gap: "0.9rem" }}>
        {visibleReports.map((rep) => (
          <div key={rep.id} className="glass-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
              <div>
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginBottom: "0.35rem" }}>
                  <span className={`pill ${rep.status === "reviewed" ? "pill-done" : rep.status === "needs_revision" ? "pill-blocked" : "pill-high"}`}>
                    {rep.status.replace("_", " ")}
                  </span>
                  <span className="skill-tag">{rep.category.replace("_", " ")}</span>
                  {rep.attachmentName && (
                    <span className="skill-tag">
                      <Paperclip size={11} style={{ marginRight: 4 }} />
                      {rep.attachmentName}
                    </span>
                  )}
                </div>
                <h3 style={{ margin: "0 0 0.25rem", fontSize: "1.02rem" }}>{rep.title}</h3>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  From: <strong>{rep.authorName}</strong>
                  {rep.projectTitle ? ` · Project: ${rep.projectTitle}` : ""}
                  {" · "}
                  <span className="mono">{rep.submittedAt?.slice(0, 16).replace("T", " ")}</span>
                </div>
              </div>
            </div>

            <p style={{ margin: "0.75rem 0", fontSize: "0.87rem", color: "var(--text-primary)", lineHeight: 1.55 }}>
              {rep.content}
            </p>

            {rep.feedback && (
              <div
                style={{
                  padding: "0.7rem 0.9rem",
                  borderRadius: 10,
                  background: "rgba(16, 185, 129, 0.12)",
                  border: "1px solid rgba(16, 185, 129, 0.3)",
                  fontSize: "0.83rem",
                  marginBottom: "0.65rem",
                }}
              >
                <strong style={{ color: "#34d399" }}>Manager Feedback:</strong> {rep.feedback}
              </div>
            )}

            {isManager && rep.status === "pending_review" && (
              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", marginTop: "0.6rem", paddingTop: "0.7rem", borderTop: "1px solid var(--border-subtle)" }}>
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 240, padding: "0.48rem 0.75rem", fontSize: "0.84rem" }}
                  placeholder="Write feedback or approval note for the employee..."
                  value={feedbackMap[rep.id] || ""}
                  onChange={(e) => setFeedbackMap((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="btn btn-employee btn-sm"
                  onClick={() => handleReview(rep.id, "reviewed")}
                >
                  <CheckCircle2 size={14} /> Mark Reviewed
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleReview(rep.id, "needs_revision")}
                >
                  Request Revision
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
