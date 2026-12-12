import React, { useEffect, useState } from "react";
import { Calendar, Command, FolderKanban, LayoutDashboard, Megaphone, Plus, Search, TrendingUp, Users } from "lucide-react";

export function CommandPalette({ isManager, onClose, onNavigate, onOpenProjectBuilder }) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const actions = [
    { id: "dash", label: "Go to Command Dashboard & Round Graphs", icon: LayoutDashboard, run: () => onNavigate("dashboard") },
    { id: "tasks", label: "Go to Projects & Workflow Tasks", icon: FolderKanban, run: () => onNavigate("tasks") },
    { id: "calendar", label: "Open Company Calendar & Schedule", icon: Calendar, run: () => onNavigate("calendar") },
    { id: "analytics", label: "Open Analytics & Delivery Roadmap", icon: TrendingUp, run: () => onNavigate("analytics") },
    { id: "meetings", label: "Open Meetings Hub (10-Min Hall Broadcast)", icon: Megaphone, run: () => onNavigate("meetings") },
    { id: "dir", label: "Open Employee Directory & Direct Contact", icon: Users, run: () => onNavigate("directory") },
    ...(isManager
      ? [{ id: "newproj", label: "Launch New Auto-Divided Project", icon: Plus, run: () => onOpenProjectBuilder() }]
      : []),
  ].filter((a) => a.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        style={{ width: "min(560px, 100%)", padding: "1.1rem" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", borderBottom: "1px solid var(--border-subtle)", paddingBottom: "0.75rem", marginBottom: "0.75rem" }}>
          <Search size={17} color="#F2784B" />
          <input
            autoFocus
            className="input"
            style={{ border: "none", background: "transparent", padding: "0.2rem" }}
            placeholder="Type a command or jump to a workspace..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="skill-tag mono">ESC</span>
        </div>

        <div style={{ display: "grid", gap: "0.35rem" }}>
          {actions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                className="nav-item"
                onClick={() => {
                  act.run();
                  onClose();
                }}
              >
                <span className="nav-left">
                  <Icon size={16} color="#8B8FE8" />
                  {act.label}
                </span>
                <Command size={13} color="var(--text-muted)" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
