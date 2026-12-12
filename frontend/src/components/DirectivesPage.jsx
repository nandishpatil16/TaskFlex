import React, { useState } from "react";
import { Pin, Plus, Send, Trash2 } from "lucide-react";
import { api } from "../api/client";

export function DirectivesPage({ user, directives, onRefresh }) {
  const isManager = user.role === "manager";
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState("sprint_goal");
  const [statusMsg, setStatusMsg] = useState("");

  const handlePublish = async (e) => {
    e.preventDefault();
    await api.createDirective({ title, message, category });
    setTitle("");
    setMessage("");
    setStatusMsg("Notice published to all company employees.");
    await onRefresh();
  };

  const handleDelete = async (id) => {
    await api.deleteDirective(id);
    await onRefresh();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      {statusMsg && (
        <div
          role="status"
          style={{
            padding: "0.75rem 1rem",
            borderRadius: 8,
            background: "rgba(67, 56, 202, 0.12)",
            border: "1px solid rgba(67, 56, 202, 0.35)",
            color: "var(--accent-primary)",
            fontSize: "0.84rem",
            fontWeight: 600,
          }}
        >
          {statusMsg}
        </div>
      )}

      {isManager && (
        <form className="glass-card glow-border" onSubmit={handlePublish}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.85rem" }}>
            <Plus size={18} color="var(--accent-primary)" />
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.08rem" }}>
              Publish Sprint Goal or Company Notice
            </h2>
          </div>

          <div className="grid-2">
            <div className="field">
              <label>Title</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Q4 Release Freeze Schedule"
                required
              />
            </div>
            <div className="field">
              <label>Category</label>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="sprint_goal">Sprint Goal</option>
                <option value="announcement">Company Announcement</option>
                <option value="policy">Engineering Guideline</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label>Details</label>
            <textarea
              className="textarea"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write instructions, release dates, or team updates visible to every employee..."
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-sm">
            <Send size={14} /> Publish to All Employees
          </button>
        </form>
      )}

      <div style={{ display: "grid", gap: "0.85rem" }}>
        {directives.map((d) => (
          <div key={d.id} className="glass-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.35rem" }}>
                  <Pin size={15} color="var(--accent-primary)" />
                  <span className="pill pill-in_progress">{d.category.replace("_", " ")}</span>
                </div>
                <h3 style={{ margin: "0 0 0.35rem", fontSize: "1.02rem" }}>{d.title}</h3>
                <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)", lineHeight: 1.55 }}>
                  {d.message}
                </p>
                <div style={{ fontSize: "0.74rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>
                  Posted by {d.authorName} | {d.createdAt?.slice(0, 16).replace("T", " ")}
                </div>
              </div>
              {isManager && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleDelete(d.id)}>
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
