import React, { useState } from "react";
import { CalendarOff, Check, Send, X } from "lucide-react";
import { api } from "../api/client";

export function LeavePlanner({ user, leaves, onRefresh }) {
  const isManager = user.role === "manager";
  const [leaveType, setLeaveType] = useState("wfh");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    await api.requestLeave({ leaveType, startDate, endDate, reason });
    setReason("");
    setStatusMsg("Leave / availability request submitted.");
    await onRefresh();
  };

  const handleDecision = async (id, status) => {
    await api.decideLeave(id, { status, note: status === "approved" ? "Approved by manager" : "Declined due to sprint schedule" });
    setStatusMsg(`Request marked as ${status}.`);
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
            <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <div className="field">
            <label>End Date</label>
            <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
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

        <button type="submit" className="btn btn-primary btn-sm">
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
