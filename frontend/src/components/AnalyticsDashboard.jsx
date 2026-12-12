import React, { useMemo, useState } from "react";
import { AlertTriangle, Cpu, Gauge, Layers, RefreshCw, Sparkles, TrendingUp, Users } from "lucide-react";
import { DonutChart } from "./DonutChart";
import { api } from "../api/client";

export function AnalyticsDashboard({ user, projects, tasks, directory, reports, onNavigate, onRefresh }) {
  const isManager = user?.role === "manager";
  const employees = directory.filter((m) => m.role === "employee");
  const [rebalanceMsg, setRebalanceMsg] = useState("");
  const [rebalancing, setRebalancing] = useState(false);

  const stageMetrics = useMemo(() => {
    const groups = {};
    tasks.forEach((t) => {
      const st = t.stage || "Engineering";
      if (!groups[st]) groups[st] = { stage: st, total: 0, sumProgress: 0, done: 0, blocked: 0 };
      groups[st].total += 1;
      groups[st].sumProgress += Number(t.progress || 0);
      if (t.status === "done") groups[st].done += 1;
      if (t.status === "blocked") groups[st].blocked += 1;
    });
    return Object.values(groups).map((g) => ({
      ...g,
      pct: g.total ? Math.round(g.sumProgress / g.total) : 0,
    }));
  }, [tasks]);

  const riskMetrics = useMemo(() => {
    const overdue = tasks.filter((t) => t.status !== "done" && t.daysRemaining !== null && t.daysRemaining < 0).length;
    const dueTwoDays = tasks.filter((t) => t.status !== "done" && t.daysRemaining !== null && t.daysRemaining >= 0 && t.daysRemaining <= 2).length;
    const blocked = tasks.filter((t) => t.status === "blocked").length;
    const healthScore = tasks.length
      ? Math.max(0, Math.round(100 - ((overdue * 18 + blocked * 15 + dueTwoDays * 6) / Math.max(1, tasks.length)) * 3))
      : 100;
    return { overdue, dueTwoDays, blocked, healthScore };
  }, [tasks]);

  const rebalanceCandidate = useMemo(() => {
    const sorted = [...employees].sort((a, b) => (b.stats?.activeTasks || 0) - (a.stats?.activeTasks || 0));
    const busiest = sorted[0];
    const lightest = sorted[sorted.length - 1];
    if (!busiest || !lightest || busiest.uid === lightest.uid) return null;
    if ((busiest.stats?.activeTasks || 0) - (lightest.stats?.activeTasks || 0) < 1) return null;
    const movableTask = tasks.find((t) => t.assigneeId === busiest.uid && t.status !== "done");
    if (!movableTask) return null;
    return { busiest, lightest, movableTask };
  }, [employees, tasks]);

  const handleAutoRebalance = async () => {
    if (!rebalanceCandidate) return;
    setRebalancing(true);
    setRebalanceMsg("");
    try {
      await api.updateTask(rebalanceCandidate.movableTask.id, {
        assigneeId: rebalanceCandidate.lightest.uid,
        comment: `Workload balanced from ${rebalanceCandidate.busiest.displayName} to ${rebalanceCandidate.lightest.displayName}.`,
      });
      setRebalanceMsg(
        `Moved "${rebalanceCandidate.movableTask.title}" from ${rebalanceCandidate.busiest.displayName} to ${rebalanceCandidate.lightest.displayName}.`
      );
      if (onRefresh) await onRefresh();
    } catch (err) {
      setRebalanceMsg(err.message || "Could not rebalance task.");
    } finally {
      setRebalancing(false);
    }
  };

  const recommendations = useMemo(() => {
    const recs = [];
    if (rebalanceCandidate) {
      recs.push({
        type: "balance",
        title: "Workload Rebalance Ready",
        detail: `${rebalanceCandidate.busiest.displayName} has ${rebalanceCandidate.busiest.stats?.activeTasks || 0} active tasks while ${rebalanceCandidate.lightest.displayName} has ${rebalanceCandidate.lightest.stats?.activeTasks || 0}.`,
      });
    }
    const blockedTasks = tasks.filter((t) => t.status === "blocked");
    if (blockedTasks.length) {
      recs.push({
        type: "blocker",
        title: `${blockedTasks.length} Blocked Deliverable(s) Detected`,
        detail: `Resolve "${blockedTasks[0].title}" (${blockedTasks[0].assigneeName}) to protect the project deadline.`,
      });
    }
    const pendingReps = reports.filter((r) => r.status === "pending_review").length;
    if (pendingReps > 0) {
      recs.push({
        type: "review",
        title: `${pendingReps} Employee Report(s) Awaiting Review`,
        detail: "Review submitted reports to keep project delivery moving smoothly.",
      });
    }
    if (!recs.length) {
      recs.push({
        type: "optimal",
        title: "Balanced Delivery Trajectory",
        detail: "All engineering teams are balanced and tracking ahead of deadlines.",
      });
    }
    return recs;
  }, [rebalanceCandidate, tasks, reports]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.3rem" }}>
      {rebalanceMsg && (
        <div
          role="status"
          style={{
            padding: "0.78rem 1rem",
            borderRadius: 10,
            background: "rgba(67, 56, 202, 0.12)",
            border: "1px solid rgba(67, 56, 202, 0.35)",
            color: "var(--accent-primary)",
            fontSize: "0.85rem",
            fontWeight: 600,
          }}
        >
          {rebalanceMsg}
        </div>
      )}

      {/* Executive Velocity & Health Row */}
      <div className="grid-3">
        <div className="glass-card glow-border" style={{ display: "flex", alignItems: "center", gap: "1.2rem" }}>
          <DonutChart
            percentage={riskMetrics.healthScore}
            size={114}
            strokeWidth={11}
            label="Health"
            accentStart="#4338CA"
            accentEnd="#1d4ed8"
          />
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "var(--accent-primary)", fontSize: "0.76rem", fontWeight: 700 }}>
              <Gauge size={14} /> DELIVERY HEALTH SCORE
            </div>
            <h3 style={{ margin: "0.3rem 0", fontFamily: "var(--font-display)", fontSize: "1.12rem" }}>
              {riskMetrics.healthScore >= 80 ? "Strong On-Time Velocity" : "Attention Required"}
            </h3>
            <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
              {riskMetrics.overdue} overdue · {riskMetrics.dueTwoDays} due ≤2d · {riskMetrics.blocked} blocked
            </div>
          </div>
        </div>

        <div className="glass-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", color: "var(--accent-secondary)", fontSize: "0.76rem", fontWeight: 700 }}>
            <TrendingUp size={14} /> STAGE PIPELINE COVERAGE
          </div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: "1.75rem", fontWeight: 700 }}>
            {stageMetrics.length} Technical Stages
          </div>
          <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
            Automated division across UI/UX, Frontend, Backend, Database &amp; QA.
          </div>
        </div>

        <div className="glass-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "0.5rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", color: "var(--accent-primary)", fontSize: "0.76rem", fontWeight: 700 }}>
            <Sparkles size={14} /> SMART WORKLOAD BALANCER
          </div>
          <div style={{ fontSize: "0.84rem", fontWeight: 600 }}>{recommendations[0].title}</div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>{recommendations[0].detail}</div>
          {isManager && rebalanceCandidate && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={rebalancing}
              onClick={handleAutoRebalance}
            >
              <RefreshCw size={13} />
              {rebalancing ? "Rebalancing..." : "Auto-Rebalance 1 Task"}
            </button>
          )}
        </div>
      </div>

      {/* Stage-by-Stage Round Completion Rings */}
      <div className="glass-card">
        <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", marginBottom: "1rem" }}>
          <Layers size={18} color="var(--accent-secondary)" />
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.12rem" }}>
            Technical Stage Completion Rings
          </h2>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "1rem" }}>
          {stageMetrics.map((st) => (
            <div
              key={st.stage}
              style={{
                padding: "1rem",
                borderRadius: 12,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "0.6rem",
                textAlign: "center",
              }}
            >
              <DonutChart
                percentage={st.pct}
                size={96}
                strokeWidth={9}
                label="Done"
                accentStart="#1d4ed8"
                accentEnd="#4338CA"
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>{st.stage}</div>
                <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                  {st.done}/{st.total} tasks completed
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Project Timeline Roadmap */}
      <div className="glass-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.12rem" }}>
              Project Delivery Roadmap &amp; Deadline Bars
            </h2>
            <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
              Start-to-deadline progress across active company projects
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("calendar")}>
            Open Calendar View
          </button>
        </div>

        <div style={{ display: "grid", gap: "0.85rem" }}>
          {projects.map((p) => (
            <div
              key={p.id}
              style={{
                padding: "0.85rem 1rem",
                borderRadius: 12,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.45rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <span className={`pill pill-${p.priority}`}>{p.priority}</span>
                  <strong>{p.title}</strong>
                </div>
                <div className="mono" style={{ fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                  {p.startDate?.slice(0, 10)} → {p.deadline?.slice(0, 10)} ({p.completionPct}%)
                </div>
              </div>
              <div className="progress-track" style={{ height: 10 }}>
                <div className="progress-fill" style={{ width: `${p.completionPct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Insights & Team Capacity Matrix */}
      <div className="grid-2">
        <div className="glass-card">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.8rem" }}>
            <Cpu size={18} color="var(--accent-primary)" />
            <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.05rem" }}>
              Workload &amp; Blocker Insights
            </h3>
          </div>
          <div style={{ display: "grid", gap: "0.65rem" }}>
            {recommendations.map((rec, i) => (
              <div
                key={i}
                style={{
                  padding: "0.8rem",
                  borderRadius: 11,
                  background: "var(--bg-elevated)",
                  border: rec.type === "blocker" ? "1px solid rgba(220,38,38,0.4)" : "1px solid var(--border-subtle)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontWeight: 700, fontSize: "0.88rem", marginBottom: "0.2rem" }}>
                  {rec.type === "blocker" && <AlertTriangle size={15} color="#dc2626" />}
                  {rec.title}
                </div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{rec.detail}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.8rem" }}>
            <Users size={18} color="var(--accent-secondary)" />
            <h3 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.05rem" }}>
              Team Capacity Matrix
            </h3>
          </div>
          <div style={{ display: "grid", gap: "0.65rem" }}>
            {employees.map((emp) => (
              <div
                key={emp.uid}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.75rem",
                  padding: "0.65rem 0.8rem",
                  borderRadius: 10,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div>
                  <strong style={{ fontSize: "0.86rem" }}>{emp.displayName}</strong>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                    {emp.team} · {emp.jobTitle}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div className="mono" style={{ fontSize: "0.78rem", color: "var(--accent-primary)", fontWeight: 600 }}>
                    {emp.stats?.workloadPct ?? 0}% load
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                    {emp.stats?.activeTasks || 0} active
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
