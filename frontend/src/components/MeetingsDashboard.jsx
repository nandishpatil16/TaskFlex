import React, { useEffect, useMemo, useState } from "react";
import { BellRing, Calendar, Check, Clock, MapPin, Megaphone, Plus, Trash2, Users } from "lucide-react";
import { api } from "../api/client";

function formatRemaining(targetIso) {
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) return "00:00 (Now)";
  const m = Math.floor(diff / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function MeetingsDashboard({ user, meetings, employees, onRefresh }) {
  const isManager = user.role === "manager";
  const [hall, setHall] = useState("Main Conference Hall A");
  const [topic, setTopic] = useState("Project Sync & Technical Alignment");
  const [minutesUntilStart, setMinutesUntilStart] = useState(10);
  const [sendingUrgent, setSendingUrgent] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  // Schedule meeting form
  const [showSchedule, setShowSchedule] = useState(false);
  const [title, setTitle] = useState("");
  const [agenda, setAgenda] = useState("");
  const [location, setLocation] = useState("Conference Hall B");
  const [scheduledAt, setScheduledAt] = useState(
    new Date(Date.now() + 86400000).toISOString().slice(0, 16)
  );
  const [selectedAttendees, setSelectedAttendees] = useState([]);

  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Group all company employees by their technical teams
  const technicalTeams = useMemo(() => {
    const map = {};
    employees.forEach((emp) => {
      const teamName = emp.team || "Engineering";
      if (!map[teamName]) map[teamName] = [];
      map[teamName].push(emp);
    });
    return Object.entries(map).map(([teamName, members]) => ({
      teamName,
      members,
      memberIds: members.map((m) => m.uid),
    }));
  }, [employees]);

  const toggleTeam = (memberIds) => {
    const allSelected = memberIds.every((id) => selectedAttendees.includes(id));
    if (allSelected) {
      setSelectedAttendees((prev) => prev.filter((id) => !memberIds.includes(id)));
    } else {
      setSelectedAttendees((prev) => Array.from(new Set([...prev, ...memberIds])));
    }
  };

  const selectAllTeams = () => {
    const allIds = employees.map((e) => e.uid);
    if (selectedAttendees.length === allIds.length) {
      setSelectedAttendees([]);
    } else {
      setSelectedAttendees(allIds);
    }
  };

  const handleUrgentHallSummon = async (e) => {
    e.preventDefault();
    setSendingUrgent(true);
    setStatusMessage("");
    setErrorMsg("");
    try {
      const res = await api.urgentHallSummon({
        hall,
        topic,
        minutesUntilStart: Number(minutesUntilStart),
        attendeeIds: selectedAttendees.length ? selectedAttendees : [],
      });
      setStatusMessage(
        `Hall alert sent to ${res.notifiedCount} team members: Come to ${hall} in ${minutesUntilStart} minutes.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not send hall alert.");
    } finally {
      setSendingUrgent(false);
    }
  };

  const handleQuickTeamSummon = async (team) => {
    setSendingUrgent(true);
    setStatusMessage("");
    setErrorMsg("");
    try {
      const res = await api.urgentHallSummon({
        hall,
        topic: `${team.teamName}: ${topic}`,
        minutesUntilStart: Number(minutesUntilStart),
        attendeeIds: team.memberIds,
      });
      setStatusMessage(
        `10-minute hall alert sent to ${team.teamName} (${res.notifiedCount} members) -> ${hall}.`
      );
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not summon team.");
    } finally {
      setSendingUrgent(false);
    }
  };

  const handleTrigger10Min = async (meetingId) => {
    setErrorMsg("");
    try {
      const res = await api.notify10Min(meetingId);
      setStatusMessage(`10-minute hall alert sent to ${res.notifiedCount} team members.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not send alert.");
    }
  };

  const handleDeleteMeeting = async (meetingId) => {
    setErrorMsg("");
    try {
      await api.deleteMeeting(meetingId);
      setStatusMessage("Meeting removed.");
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not remove meeting.");
    }
  };

  const handleCreateMeeting = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      await api.createMeeting({
        title,
        agenda,
        location,
        scheduledAt: new Date(scheduledAt).toISOString(),
        attendeeIds: selectedAttendees,
        notifyImmediately: true,
      });
      setTitle("");
      setAgenda("");
      setShowSchedule(false);
      setStatusMessage("Meeting scheduled and invitations sent.");
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not schedule meeting.");
    }
  };

  const handleAck = async (meetingId, ackStatus) => {
    setErrorMsg("");
    try {
      await api.ackMeeting(meetingId, {
        status: ackStatus,
        note: ackStatus === "on_my_way" ? "Heading to the hall now" : "Joined meeting",
      });
      await onRefresh();
    } catch (err) {
      setErrorMsg(err.message || "Could not update attendance.");
    }
  };

  const toggleAttendee = (uid) => {
    setSelectedAttendees((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: "0.75rem 1rem",
            borderRadius: 10,
            background: "rgba(220, 38, 38, 0.12)",
            border: "1px solid rgba(220, 38, 38, 0.35)",
            color: "#dc2626",
            fontSize: "0.85rem",
          }}
        >
          {errorMsg}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          style={{
            padding: "0.85rem 1.1rem",
            borderRadius: 12,
            background: "rgba(67, 56, 202, 0.12)",
            border: "1px solid rgba(67, 56, 202, 0.38)",
            color: "var(--accent-primary)",
            fontSize: "0.88rem",
            fontWeight: 600,
          }}
        >
          {statusMessage}
        </div>
      )}

      {/* Company Technical Teams Overview + 1-Click Team Summon */}
      <div className="glass-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "0.9rem" }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
              Company Technical Teams ({technicalTeams.length} Teams · {employees.length} Engineers)
            </h2>
            <span style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
              All technical teams available for project syncs &amp; 10-minute hall meetings
            </span>
          </div>
          {isManager && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowSchedule((v) => !v)}
            >
              <Plus size={15} /> Schedule Team Meeting
            </button>
          )}
        </div>

        <div className="grid-3">
          {technicalTeams.map((team) => (
            <div
              key={team.teamName}
              style={{
                padding: "0.85rem",
                borderRadius: 11,
                background: "var(--bg-elevated)",
                border: "1px solid var(--border-subtle)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "0.65rem",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
                  <strong style={{ fontSize: "0.92rem" }}>{team.teamName}</strong>
                  <span className="pill pill-in_progress">{team.members.length} members</span>
                </div>
                <div style={{ fontSize: "0.77rem", color: "var(--text-secondary)" }}>
                  {team.members.map((m) => m.displayName).join(", ")}
                </div>
              </div>
              {isManager && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={sendingUrgent}
                  onClick={() => handleQuickTeamSummon(team)}
                >
                  <BellRing size={13} /> Summon {team.teamName} (10m)
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Manager Instant Hall Meeting Broadcast */}
      {isManager && (
        <div className="glass-card glow-border">
          <div style={{ display: "flex", alignItems: "center", gap: "0.8rem", marginBottom: "1rem" }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 11,
                background: "rgba(220, 38, 38, 0.12)",
                border: "1px solid rgba(220, 38, 38, 0.3)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <Megaphone size={20} color="#dc2626" />
            </div>
            <div>
              <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.12rem" }}>
                Custom Hall Meeting Broadcast (10-Min Alert)
              </h2>
              <span style={{ fontSize: "0.81rem", color: "var(--text-secondary)" }}>
                Combine multiple technical teams (Testing &amp; QA, Frontend, Backend, Design, Cloud, DevOps) and notify them in one click
              </span>
            </div>
          </div>

          <form onSubmit={handleUrgentHallSummon}>
            <div className="grid-3">
              <div className="field">
                <label>Hall / Room</label>
                <input
                  className="input"
                  value={hall}
                  onChange={(e) => setHall(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Topic</label>
                <input
                  className="input"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label>Starts In (Minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  className="input"
                  value={minutesUntilStart}
                  onChange={(e) => setMinutesUntilStart(e.target.value)}
                />
              </div>
            </div>

            <div style={{ marginBottom: "0.85rem" }}>
              <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "var(--text-secondary)", marginBottom: "0.45rem" }}>
                Select Teams ({selectedAttendees.length === 0 ? `All ${employees.length} employees` : `${selectedAttendees.length} selected`}):
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginBottom: "0.65rem" }}>
                <button
                  type="button"
                  className={`btn btn-sm ${selectedAttendees.length === employees.length ? "btn-primary" : "btn-ghost"}`}
                  onClick={selectAllTeams}
                >
                  All Technical Teams ({employees.length})
                </button>
                {technicalTeams.map((team) => {
                  const allIn = team.memberIds.every((id) => selectedAttendees.includes(id));
                  return (
                    <button
                      key={team.teamName}
                      type="button"
                      className={`btn btn-sm ${allIn ? "btn-employee" : "btn-ghost"}`}
                      onClick={() => toggleTeam(team.memberIds)}
                    >
                      {allIn ? "✓ " : ""}
                      {team.teamName} ({team.members.length})
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {employees.map((emp) => {
                  const selected = selectedAttendees.includes(emp.uid);
                  return (
                    <button
                      key={emp.uid}
                      type="button"
                      className="demo-chip"
                      style={{
                        borderColor: selected ? "var(--accent-secondary)" : undefined,
                        background: selected ? "rgba(29, 78, 216, 0.14)" : undefined,
                        fontWeight: selected ? 600 : 400,
                      }}
                      onClick={() => toggleAttendee(emp.uid)}
                    >
                      {selected ? "✓ " : ""}
                      {emp.displayName} · <span style={{ opacity: 0.75 }}>{emp.team}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button type="submit" className="btn btn-danger" disabled={sendingUrgent}>
              <BellRing size={16} />
              {sendingUrgent
                ? "Sending Hall Alert..."
                : `Send 10-Min Hall Meeting Alert (${selectedAttendees.length || employees.length} members)`}
            </button>
          </form>
        </div>
      )}

      {/* Schedule Meeting Form */}
      {isManager && showSchedule && (
        <form className="glass-card glow-border" onSubmit={handleCreateMeeting}>
          <h3 style={{ margin: "0 0 0.85rem", fontFamily: "var(--font-display)" }}>Schedule Upcoming Meeting</h3>
          <div className="grid-3">
            <div className="field">
              <label>Meeting Title</label>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="field">
              <label>Location / Hall</label>
              <input className="input" value={location} onChange={(e) => setLocation(e.target.value)} required />
            </div>
            <div className="field">
              <label>Date &amp; Time</label>
              <input
                type="datetime-local"
                className="input"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="field">
            <label>Agenda</label>
            <textarea className="textarea" rows={2} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
          </div>
          <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "0.75rem" }}>
            Invited: {selectedAttendees.length ? `${selectedAttendees.length} selected members` : `All ${employees.length} technical team members`}
          </div>
          <div style={{ display: "flex", gap: "0.6rem" }}>
            <button type="submit" className="btn btn-primary btn-sm">Schedule &amp; Notify Teams</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowSchedule(false)}>Cancel</button>
          </div>
        </form>
      )}

      {/* Active & Scheduled Meetings List */}
      <div className="grid-2">
        {meetings.map((mtg) => {
          const myAck = mtg.acks?.[user.uid];
          const ackCount = Object.keys(mtg.acks || {}).length;
          return (
            <div
              key={mtg.id}
              className="glass-card"
              style={{
                borderColor: mtg.isUrgentHallCall ? "rgba(220, 38, 38, 0.45)" : "var(--border-subtle)",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "0.85rem",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
                  {mtg.isUrgentHallCall ? (
                    <span className="pill pill-critical">
                      <Megaphone size={12} /> HALL MEETING ALERT
                    </span>
                  ) : (
                    <span className="pill pill-in_progress">
                      <Calendar size={12} /> SCHEDULED
                    </span>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                    <span className="mono" style={{ fontSize: "0.78rem", color: "var(--accent-amber)", fontWeight: 600 }}>
                      <Clock size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                      {mtg.isUrgentHallCall
                        ? `Starts in ${formatRemaining(mtg.scheduledAt)}`
                        : mtg.scheduledAt?.slice(0, 16).replace("T", " ")}
                    </span>
                    {isManager && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: "0.22rem 0.45rem" }}
                        onClick={() => handleDeleteMeeting(mtg.id)}
                        title="Remove meeting"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <h3 style={{ margin: "0 0 0.35rem", fontFamily: "var(--font-display)", fontSize: "1.05rem" }}>
                  {mtg.title}
                </h3>
                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.82rem", color: "var(--accent-primary)", marginBottom: "0.45rem" }}>
                  <MapPin size={14} />
                  <strong>{mtg.location}</strong>
                </div>

                {mtg.teams?.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "0.45rem" }}>
                    {mtg.teams.map((tm) => (
                      <span key={tm} className="pill pill-review" style={{ fontSize: "0.68rem" }}>
                        {tm}
                      </span>
                    ))}
                  </div>
                )}

                <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
                  {mtg.agenda}
                </p>
              </div>

              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "0.75rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem", fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  <span>
                    <Users size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
                    {mtg.attendees?.length || 0} invited · <strong>{ackCount} confirmed</strong>
                  </span>
                  {myAck && (
                    <span className="pill pill-done">
                      <Check size={12} /> {myAck.status.replace("_", " ")}
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginBottom: "0.75rem" }}>
                  {(mtg.attendees || []).map((att) => (
                    <span
                      key={att.uid}
                      className="skill-tag"
                      style={{
                        borderColor: att.ack ? "rgba(67, 56, 202, 0.45)" : undefined,
                        color: att.ack ? "var(--accent-primary)" : undefined,
                      }}
                    >
                      {att.ack ? "✓ " : ""}
                      {att.displayName}
                    </span>
                  ))}
                </div>

                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  {isManager ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleTrigger10Min(mtg.id)}
                    >
                      <BellRing size={14} /> Send 10-Min Alert
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-employee btn-sm"
                        onClick={() => handleAck(mtg.id, "on_my_way")}
                      >
                        <Check size={14} /> On My Way
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleAck(mtg.id, "joined")}
                      >
                        Joined
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
