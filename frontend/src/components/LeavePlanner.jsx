import React, { useState } from "react";
import { CalendarOff, Check, Send, X } from "lucide-react";
import { api } from "../api/client";

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function LeavePlanner({ user, leaves, onRefresh }) {
  const isManager = user.role === "manager";
  const [leaveType, setLeaveType] = useState("wfh");
  const [startDate, setStartDate] = useState(localToday());
  const [endDate, setEndDate] = useState(localToday());
  const [reason, setReason] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const show = (msg, err = false) => { setStatusMsg(msg); setIsError(err); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (endDate < startDate) return show("End date cannot be before the start date.", true);
    setBusy(true);
    try {
      await api.requestLeave({ leaveType, startDate, endDate, reason });
      setReason("");
      show("Leave / availability request submitted. Your manager has been notified.");
      await onRefresh();
    } catch (err) {
      show(err.message || "Could not submit the request.", true);
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (id, status) => {
    try {
      await api.decideLeave(id, { status, note: status === "approved" ? "Approved by manager" : "Declined due to sprint schedule" });
      show(`Request marked as ${status}. The employee has been notified.`);
      await onRefresh();
    } catch (err) {
      show(err.message || "Could not update the request.", true);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      {statusMsg && (
        <div
          role="status"
          style={{
            padding: "0.75rem 1rem",
            borderRadius: 8,
            background: isError ? "rgba(220, 38, 38, 0.1)" : "rgba(67, 56, 202, 0.12)",
            border: `1px solid ${isError ? "rgba(220, 38, 38, 0.35)" : "rgba(67, 56, 202, 0.35)"}`,
            color: isError ? "#b91c1c" : "var(--accent-primary)",
            fontSize: "0.84rem",
            fontWeight: 600,
          }}
        >
          {statusMsg}
        </div>
      )}

      <form className="glass-card glow-border" onSubmit={handleSubmit}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.85rem" }}>
          <CalendarOff size={18} color="var(--accent-secondary)" />
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.08rem" }}>
            Submit Leave or Work From Home Request
          </h2>
        </div>

        <div className="grid-3">
          <div className="field">
            <label>Request Type</label>
            <select className="select" value={leaveType} onChange={(e) => setLeaveType(e.target.value)}>
              <option value="wfh">Work From Home</option>
              <option value="annual_leave">Annual Leave</option>
              <option value="sick_leave">Sick Leave</option>
              <option value="half_day">Half Day</option>
            </select>
          </div>
          <div className="field">
            <label>Start Date</label>
            <input type="date" className="input" value={startDate} min={localToday()} onChange={(e) => { setStartDate(e.target.value); if (endDate < e.target.value) setEndDate(e.target.value); }} required />
          </div>
          <div className="field">
            <label>End Date</label>
            <input type="date" className="input" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
          </div>
        </div>

        <div className="field">
          <label>Reason / Handoff Note</label>
          <input
            className="input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Brief reason or teammate handoff note"
            required
          />
        </div>

        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          <Send size={14} /> Submit Request
        </button>
      </form>

      <div className="glass-card">
        <h3 style={{ margin: "0 0 0.85rem", fontFamily: "var(--font-display)", fontSize: "1.05rem" }}>
          Team Leave &amp; Availability Schedule ({leaves.length})
        </h3>
        {leaves.length === 0 ? (
          <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)", padding: "1rem 0" }}>
            No leave or WFH requests recorded.
          </div>
        ) : (
          <div style={{ display: "grid", gap: "0.65rem" }}>
            {leaves.map((lv) => (
              <div
                key={lv.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "0.75rem",
                  padding: "0.75rem 0.9rem",
                  borderRadius: 9,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.2rem" }}>
                    <strong>{lv.employeeName}</strong>
                    <span className="skill-tag">{lv.team}</span>
                    <span className={`pill ${lv.status === "approved" ? "pill-done" : lv.status === "declined" ? "pill-blocked" : "pill-high"}`}>
                      {lv.status}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                    {lv.leaveType.replace("_", " ")} | <span className="mono">{lv.startDate} to {lv.endDate}</span> | {lv.reason}
                  </div>
                </div>

                {isManager && lv.status === "pending" && (
                  <div style={{ display: "flex", gap: "0.45rem" }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => handleDecision(lv.id, "approved")}>
                      <Check size={13} /> Approve
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDecision(lv.id, "declined")}>
                      <X size={13} /> Decline
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
