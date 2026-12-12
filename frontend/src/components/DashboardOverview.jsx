import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BellRing,
  Calendar,
  Check,
  Clock,
  Download,
  FolderKanban,
  MapPin,
  Megaphone,
  Plus,
  Trash2,
  Users,
  Volume2,
} from "lucide-react";
import { DonutChart } from "./DonutChart";
import { api } from "../api/client";

function formatCountdown(targetIso) {
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) return "Starting Now";
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.08, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.26);
    });
  } catch {
    // ignore browser audio restriction
  }
}

export function DashboardOverview({
  user,
  projects,
  tasks,
  summary,
  deadlineRadar,
  meetings,
  directory,
  onNavigate,
  onOpenProjectBuilder,
  onRefresh,
}) {
  const isManager = user.role === "manager";
  const [, setTick] = useState(0);
  const [actionMsg, setActionMsg] = useState("");
  const [selectedProgressFilter, setSelectedProgressFilter] = useState("done");

  const activeUrgentMeeting = meetings.find(
    (m) =>
      m.isUrgentHallCall &&
      m.urgentSentAt &&
      Date.now() - new Date(m.urgentSentAt).getTime() < 90 * 60 * 1000
  );

  useEffect(() => {
    if (!activeUrgentMeeting) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [activeUrgentMeeting]);

  const handleAck = async (meetingId, ackStatus = "on_my_way") => {
    await api.ackMeeting(meetingId, {
      status: ackStatus,
      note: ackStatus === "on_my_way" ? "Heading to the hall now" : "Joined meeting",
    });
    setActionMsg("Meeting attendance updated.");
    await onRefresh();
  };

  const handleTrigger10Min = async (meetingId) => {
    const res = await api.notify10Min(meetingId);
    setActionMsg(`10-minute hall alert sent to ${res.notifiedCount} team members.`);
    await onRefresh();
  };

  const handleDeleteProject = async (projId, projTitle) => {
    try { if (window.self === window.top && !window.confirm(`Archive project "${projTitle}" and its tasks?`)) return; } catch { /* sandboxed */ }
    await api.deleteProject(projId);
    await onRefresh();
  };

  const handleExportCsv = () => {
    const rows = [
      ["Project", "Stage", "Task", "Owner", "Status", "Progress%", "DueDate"],
      ...(tasks || []).map((t) => [
        `"${(t.projectTitle || "").replace(/"/g, '""')}"`,
        `"${(t.stage || "").replace(/"/g, '""')}"`,
        `"${(t.title || "").replace(/"/g, '""')}"`,
        `"${(t.assigneeName || "").replace(/"/g, '""')}"`,
        t.status,
        t.progress,
        (t.dueDate || "").slice(0, 10),
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taskflex-status-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setActionMsg("Exported live project and task progress CSV.");
  };

  const handleTriggerDeadlineCheck = async () => {
    const res = await api.checkDeadlines();
    playNotificationChime();
    setActionMsg(
      res.newRemindersSent > 0
        ? `Sent ${res.newRemindersSent} new 2-day deadline reminder(s).`
        : "2-day deadline sweep checked: all reminders are up to date."
    );
    await onRefresh();
  };

  const handleAppreciate = async (emp) => {
    await api.createDirective({
      title: `Team Recognition: ${emp.displayName}`,
      message: `${user.displayName} recognized ${emp.displayName} (${emp.team}) for sprint progress (${emp.stats?.avgProgress ?? 0}% average completion, ${emp.stats?.doneTasks ?? 0} completed tasks).`,
      category: "kudos",
      targetEmployeeId: emp.uid,
    });
    setActionMsg(`Sent team recognition to ${emp.displayName}.`);
    await onRefresh();
  };

  const employeesOnly = directory.filter((m) => m.role === "employee");

  // Live Team Availability Pulse
  const availCounts = useMemo(() => {
    const counts = { available: 0, focus: 0, busy: 0, in_meeting: 0 };
    employeesOnly.forEach((e) => {
      const k = e.availabilityStatus || "available";
      counts[k] = (counts[k] || 0) + 1;
    });
    return counts;
  }, [employeesOnly]);

  // Upcoming Deadline Countdown list
  const upcomingMilestones = useMemo(() => {
    return [...(tasks || [])]
      .filter((t) => t.status !== "done" && t.dueDate)
      .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""))
      .slice(0, 5);
  }, [tasks]);

  // Top Performers Leaderboard
  const topPerformers = useMemo(() => {
    return [...employeesOnly]
      .sort(
        (a, b) =>
          (b.stats?.doneTasks || 0) - (a.stats?.doneTasks || 0) ||
          (b.stats?.avgProgress || 0) - (a.stats?.avgProgress || 0)
      )
      .slice(0, 4);
  }, [employeesOnly]);

  const overallSegments = [
    { key: "done", label: "Completed", value: summary?.doneTasks || 0, color: "#059669" },
    { key: "in_progress", label: "In Progress", value: summary?.inProgressTasks || 0, color: "#1d4ed8" },
    { key: "blocked", label: "Blocked", value: summary?.blockedTasks || 0, color: "#dc2626" },
    { key: "todo", label: "To Do", value: summary?.todoTasks || 0, color: "#6b7280" },
  ];

  const filteredOverallTasks = useMemo(() => {
    if (!selectedProgressFilter) return [];
    return (tasks || []).filter((t) => {
      if (selectedProgressFilter === "in_progress") {
        return t.status === "in_progress" || t.status === "review";
      }
      return t.status === selectedProgressFilter;
    });
  }, [tasks, selectedProgressFilter]);

  const selectedSegmentInfo = overallSegments.find((s) => s.key === selectedProgressFilter);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {actionMsg && (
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
          {actionMsg}
        </div>
      )}

      {/* Live 10-Minute Urgent Hall Meeting Broadcast Banner */}
      {activeUrgentMeeting && (
        <div className="urgent-hall-banner" role="alert">
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 10,
                background: "rgba(220, 38, 38, 0.16)",
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <Megaphone size={20} color="#dc2626" />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                <strong style={{ fontSize: "0.98rem" }}>{activeUrgentMeeting.title}</strong>
                <span className="pill pill-critical mono">
                  T-{formatCountdown(activeUrgentMeeting.scheduledAt)}
                </span>
              </div>
              <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginTop: "0.2rem" }}>
                Location: <strong>{activeUrgentMeeting.location}</strong> | {activeUrgentMeeting.agenda}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", gap: "0.6rem", flexShrink: 0 }}>
            {!isManager && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => handleAck(activeUrgentMeeting.id, "on_my_way")}
              >
                {activeUrgentMeeting.acks?.[user.uid] ? "Acknowledged" : "On My Way"}
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onNavigate("meetings")}
            >
              Open Meetings
            </button>
          </div>
        </div>
      )}

      {/* 2-Day Advance Deadline Alert Banner */}
      {deadlineRadar.length > 0 && (
        <div className="deadline-banner">
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <AlertTriangle size={20} color="#d97706" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ fontSize: "0.9rem" }}>
                2-Day Deadline Alert: {deadlineRadar.length} deliverable{deadlineRadar.length > 1 ? "s" : ""} due soon or overdue
              </strong>
              <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "0.15rem" }}>
                {deadlineRadar
                  .slice(0, 3)
                  .map((a) => `${a.title} (${a.label})`)
                  .join("  |  ")}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("tasks")}>
            Review Deadlines <ArrowRight size={14} />
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid-4">
        <div className="kpi-card">
          <div>
            <div className="kpi-label">Company Completion</div>
            <div className="kpi-value">{summary?.overallCompletionPct ?? 0}%</div>
            <span style={{ fontSize: "0.75rem", color: "var(--accent-primary)" }}>
              {summary?.doneTasks ?? 0} of {summary?.totalTasks ?? 0} tasks done
            </span>
          </div>
          <DonutChart percentage={summary?.overallCompletionPct ?? 0} size={66} strokeWidth={7} label="" />
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Active Projects</div>
            <div className="kpi-value">{summary?.totalProjects ?? projects.length}</div>
            <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
              Across {employeesOnly.length} engineers
            </span>
          </div>
          <FolderKanban size={26} color="var(--accent-secondary)" />
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Due ≤ 2 Days / Overdue</div>
            <div className="kpi-value" style={{ color: deadlineRadar.length ? "var(--accent-amber)" : "var(--accent-primary)" }}>
              {deadlineRadar.length}
            </div>
            <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
              2-day reminder active
            </span>
          </div>
          <Clock size={26} color="var(--accent-amber)" />
        </div>

        <div className="kpi-card">
          <div>
            <div className="kpi-label">Scheduled Meetings</div>
            <div className="kpi-value">{meetings.length}</div>
            <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
              Visible to all teams
            </span>
          </div>
          <Calendar size={26} color="var(--accent-primary)" />
        </div>
      </div>

      {/* Live Team Pulse & Quick Actions */}
      <div className="glass-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "0.85rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Users size={18} color="var(--accent-primary)" />
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.06rem" }}>
              Live Team Availability &amp; Company Tools
            </h2>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleExportCsv}>
              <Download size={14} /> Export Status CSV
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleTriggerDeadlineCheck}>
              <BellRing size={14} /> Check 2-Day Reminders
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                playNotificationChime();
                setActionMsg("Alert chime tested.");
              }}
            >
              <Volume2 size={14} /> Test Alert Sound
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("directory")}>
              Open Employees
            </button>
          </div>
        </div>

        <div className="grid-4" style={{ gap: "0.65rem" }}>
          <div style={{ padding: "0.65rem", borderRadius: 8, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", textAlign: "center" }}>
            <div className="mono" style={{ fontWeight: 700, fontSize: "1.15rem", color: "#059669" }}>{availCounts.available}</div>
            <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>Available</div>
          </div>
          <div style={{ padding: "0.65rem", borderRadius: 8, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", textAlign: "center" }}>
            <div className="mono" style={{ fontWeight: 700, fontSize: "1.15rem", color: "#1d4ed8" }}>{availCounts.focus}</div>
            <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>Focus</div>
          </div>
          <div style={{ padding: "0.65rem", borderRadius: 8, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", textAlign: "center" }}>
            <div className="mono" style={{ fontWeight: 700, fontSize: "1.15rem", color: "#d97706" }}>{availCounts.busy}</div>
            <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>Busy</div>
          </div>
          <div style={{ padding: "0.65rem", borderRadius: 8, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", textAlign: "center" }}>
            <div className="mono" style={{ fontWeight: 700, fontSize: "1.15rem", color: "#dc2626" }}>{availCounts.in_meeting}</div>
            <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>In Meeting</div>
          </div>
        </div>
      </div>

      {/* Overall Project Progress (Clickable Completed / In Progress / Blocked / To Do) + Engineer Workload */}
      <div className="grid-asymmetric">
        <div className="glass-card glow-border">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.5rem" }}>
            <div>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.12rem" }}>
                Overall Project Progress
              </h2>
              <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                Click any status below (such as Completed) to view completion details across all projects
              </span>
            </div>
            {isManager && (
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenProjectBuilder}>
                <Plus size={15} /> New Project
              </button>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "2rem", flexWrap: "wrap" }}>
            <DonutChart
              percentage={summary?.overallCompletionPct ?? 0}
              size={168}
              strokeWidth={16}
              label="Overall Done"
              sublabel={`${summary?.totalTasks ?? 0} tasks`}
              segments={overallSegments}
            />

            <div style={{ flex: 1, minWidth: 210, display: "grid", gap: "0.55rem" }}>
              {overallSegments.map((seg) => {
                const active = selectedProgressFilter === seg.key;
                return (
                  <button
                    key={seg.key}
                    type="button"
                    onClick={() =>
                      setSelectedProgressFilter((curr) => (curr === seg.key ? "" : seg.key))
                    }
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "0.55rem 0.8rem",
                      borderRadius: 8,
                      background: active ? "rgba(15, 118, 110, 0.14)" : "var(--bg-elevated)",
                      border: active ? "1px solid var(--accent-primary)" : "1px solid var(--border-subtle)",
                      color: "var(--text-primary)",
                      cursor: "pointer",
                      textAlign: "left",
                      width: "100%",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
                      <span style={{ width: 10, height: 10, borderRadius: "50%", background: seg.color, display: "inline-block" }} />
                      <span style={{ fontSize: "0.86rem", fontWeight: active ? 700 : 500 }}>
                        {seg.label}
                      </span>
                    </div>
                    <strong className="mono">{seg.value}</strong>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clickable Breakdown Panel (shows how much completed for all projects + matching tasks) */}
          {selectedProgressFilter && (
            <div
              style={{
                marginTop: "1rem",
                padding: "0.95rem",
                borderRadius: 10,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.65rem" }}>
                <strong style={{ fontSize: "0.88rem" }}>
                  {selectedSegmentInfo?.label} Breakdown ({filteredOverallTasks.length} tasks)
                </strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onNavigate("tasks")}
                >
                  Open Projects &amp; Tasks
                </button>
              </div>

              {/* Per-project completion summary for all projects */}
              <div style={{ display: "grid", gap: "0.45rem", marginBottom: "0.75rem" }}>
                {projects.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "0.75rem",
                      fontSize: "0.8rem",
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{p.title}</span>
                    <span className="mono" style={{ color: "var(--accent-primary)", fontWeight: 600 }}>
                      {p.completionPct}% ({p.taskStats?.done || 0}/{p.taskStats?.total || 0} completed)
                    </span>
                  </div>
                ))}
              </div>

              {/* Matching tasks */}
              <div style={{ display: "grid", gap: "0.45rem", borderTop: "1px solid var(--border-subtle)", paddingTop: "0.65rem" }}>
                {filteredOverallTasks.length === 0 ? (
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                    No tasks currently in {selectedSegmentInfo?.label}.
                  </div>
                ) : (
                  filteredOverallTasks.map((t) => (
                    <div
                      key={t.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "0.6rem",
                        padding: "0.45rem 0.65rem",
                        borderRadius: 7,
                        background: "var(--bg-card)",
                        border: "1px solid var(--border-subtle)",
                        fontSize: "0.79rem",
                      }}
                    >
                      <div>
                        <strong>{t.title}</strong>
                        <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
                          {t.projectTitle} | Owner: {t.assigneeName}
                        </div>
                      </div>
                      <span className="mono pill pill-done">{t.progress}%</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="glass-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem" }}>
            <div>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.12rem" }}>
                Engineer Workload &amp; Progress
              </h2>
              <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                Active assignments and completion rate
              </span>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("directory")}>
              Directory
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxHeight: 270, overflowY: "auto", paddingRight: "0.25rem" }}>
            {employeesOnly.map((emp) => (
              <div key={emp.uid}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.83rem", marginBottom: "0.28rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <span className={`avail-dot avail-${emp.availabilityStatus}`} />
                    <strong>{emp.displayName}</strong>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.74rem" }}>
                      ({emp.team}, {emp.stats?.activeTasks || 0} active)
                    </span>
                  </div>
                  <span className="mono" style={{ color: "var(--accent-primary)", fontSize: "0.78rem", fontWeight: 600 }}>
                    {emp.stats?.avgProgress ?? 0}%
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${emp.stats?.avgProgress ?? 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Meetings & Hall Schedule + Deadline Countdown + Top Performers */}
      <div className="grid-3">
        <div className="glass-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Megaphone size={18} color="var(--accent-secondary)" />
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.06rem" }}>
                Meetings &amp; Hall Schedule
              </h2>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("meetings")}>
              All
            </button>
          </div>

          <div style={{ display: "grid", gap: "0.6rem" }}>
            {meetings.slice(0, 3).map((m) => (
              <div
                key={m.id}
                style={{
                  padding: "0.7rem 0.85rem",
                  borderRadius: 9,
                  background: "var(--bg-elevated)",
                  border: m.isUrgentHallCall ? "1px solid rgba(220,38,38,0.45)" : "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
                  <strong style={{ fontSize: "0.85rem" }}>{m.title}</strong>
                  <span className="mono" style={{ fontSize: "0.72rem", color: "var(--accent-amber)" }}>
                    {m.isUrgentHallCall ? `T-${formatCountdown(m.scheduledAt)}` : m.scheduledAt?.slice(0, 16).replace("T", " ")}
                  </span>
                </div>
                <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)", marginBottom: "0.45rem" }}>
                  <MapPin size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                  {m.location} | {m.teams?.join(", ") || `${m.attendees?.length || 0} invited`}
                </div>
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                  {isManager ? (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleTrigger10Min(m.id)}>
                      <BellRing size={12} /> Alert 10m
                    </button>
                  ) : (
                    <>
                      <button type="button" className="btn btn-employee btn-sm" onClick={() => handleAck(m.id, "on_my_way")}>
                        <Check size={12} /> {m.acks?.[user.uid] ? "Confirmed" : "On My Way"}
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleAck(m.id, "joined")}>
                        Joined
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Clock size={18} color="var(--accent-amber)" />
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.06rem" }}>
                Deadline Countdown
              </h2>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("calendar")}>
              Calendar
            </button>
          </div>

          <div style={{ display: "grid", gap: "0.55rem" }}>
            {upcomingMilestones.map((m) => (
              <div
                key={m.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.75rem",
                  padding: "0.6rem 0.8rem",
                  borderRadius: 8,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: "0.83rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {m.title}
                  </div>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                    {m.assigneeName} | {m.progress}% complete
                  </div>
                </div>
                <span className={`pill ${m.daysRemaining !== null && m.daysRemaining <= 2 ? "pill-high" : "pill-medium"} mono`}>
                  {m.daysRemaining === null
                    ? m.dueDate?.slice(0, 10)
                    : m.daysRemaining < 0
                    ? `${Math.abs(m.daysRemaining)}d late`
                    : m.daysRemaining === 0
                    ? "Today"
                    : `${m.daysRemaining}d left`}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Award size={18} color="var(--accent-primary)" />
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.06rem" }}>
                Top Performers &amp; Recognition
              </h2>
            </div>
          </div>

          <div style={{ display: "grid", gap: "0.55rem" }}>
            {topPerformers.map((emp) => (
              <div
                key={emp.uid}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.75rem",
                  padding: "0.6rem 0.8rem",
                  borderRadius: 8,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
                  <img
                    src={(emp.avatarUrl || "./avatars/employee.jpg").replace(/\.(svg|png)$/, ".jpg")}
                    alt={emp.displayName}
                    width={36}
                    height={36}
                    style={{ borderRadius: 8, objectFit: "cover" }}
                  />
                  <div>
                    <strong style={{ fontSize: "0.85rem" }}>{emp.displayName}</strong>
                    <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>
                      {emp.team} | {emp.stats?.doneTasks || 0} done | {emp.stats?.avgProgress || 0}% avg
                    </div>
                  </div>
                </div>
                {isManager ? (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleAppreciate(emp)}>
                    <Award size={13} /> Recognize
                  </button>
                ) : (
                  <span className="pill pill-done mono">{emp.stats?.avgProgress || 0}%</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Per-Project Round Progress Graphs */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.85rem" }}>
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.15rem" }}>
            Project Progress
          </h2>
          <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
            Completion percentage per project
          </span>
        </div>

        <div className="grid-3">
          {projects.map((proj) => {
            const segs = [
              { value: proj.taskStats?.done || 0, color: "#059669" },
              { value: proj.taskStats?.inProgress || 0, color: "#1d4ed8" },
              { value: proj.taskStats?.blocked || 0, color: "#dc2626" },
              { value: proj.taskStats?.todo || 0, color: "#6b7280" },
            ];
            return (
              <div
                key={proj.id}
                className="glass-card"
                style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "0.9rem" }}
              >
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", alignItems: "flex-start" }}>
                    <span className={`pill pill-${proj.priority}`}>{proj.priority.toUpperCase()}</span>
                    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                      <span className="mono" style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                        Due {proj.deadline.slice(0, 10)}
                      </span>
                      {isManager && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: "0.25rem 0.4rem" }}
                          onClick={() => handleDeleteProject(proj.id, proj.title)}
                          title="Archive project"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                  <h3 style={{ margin: "0.6rem 0 0.3rem", fontSize: "1rem", fontFamily: "var(--font-display)" }}>
                    {proj.title}
                  </h3>
                  <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
                    {proj.description}
                  </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                  <DonutChart percentage={proj.completionPct} size={104} strokeWidth={10} label="Done" segments={segs} />
                  <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", display: "grid", gap: "0.25rem" }}>
                    <div>Done: <strong style={{ color: "#059669" }}>{proj.taskStats?.done || 0}</strong></div>
                    <div>In Progress: <strong style={{ color: "#1d4ed8" }}>{proj.taskStats?.inProgress || 0}</strong></div>
                    <div>Blocked: <strong style={{ color: "#dc2626" }}>{proj.taskStats?.blocked || 0}</strong></div>
                    <div>To Do: <strong>{proj.taskStats?.todo || 0}</strong></div>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--border-subtle)", paddingTop: "0.75rem" }}>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    {proj.assignees?.length || 0} assigned engineers
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onNavigate("tasks", proj.id)}
                  >
                    View Workflow <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
