import React, { useMemo, useState } from "react";
import { Mail, MessageSquare, Phone, Search, Send, UserPlus } from "lucide-react";
import { api } from "../api/client";

export function EmployeeDirectory({ user, directory, messages, onRefresh }) {
  const isManager = user.role === "manager";
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("All");
  const [chatTarget, setChatTarget] = useState(null);
  const [subject, setSubject] = useState("Quick Sync");
  const [msgText, setMsgText] = useState("");
  const [urgent, setUrgent] = useState(false);

  // Quick phone update for own card if blank
  const [editingPhone, setEditingPhone] = useState(false);
  const [myPhone, setMyPhone] = useState(user.phone || "");

  // Manager invite employee card
  const [showInvite, setShowInvite] = useState(false);
  const [invForm, setInvForm] = useState({
    displayName: "",
    email: "",
    jobTitle: "Software Engineer",
    team: "Testing & QA Team",
    skills: "Testing, Pytest, Automation",
  });
  const [createdInvite, setCreatedInvite] = useState(null);

  const teams = useMemo(() => {
    const set = new Set(directory.map((m) => m.team).filter(Boolean));
    return ["All", ...Array.from(set)];
  }, [directory]);

  const filtered = directory.filter((m) => {
    if (teamFilter !== "All" && m.team !== teamFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      m.displayName.toLowerCase().includes(q) ||
      (m.jobTitle || "").toLowerCase().includes(q) ||
      (m.team || "").toLowerCase().includes(q) ||
      (m.phone || "").toLowerCase().includes(q)
    );
  });

  const handleAvailability = async (status) => {
    await api.updateAvailability(status);
    await onRefresh();
  };

  const handleSavePhone = async (e) => {
    e.preventDefault();
    await api.updateProfile({ phone: myPhone });
    setEditingPhone(false);
    await onRefresh();
  };

  const handleSendDirect = async (e) => {
    e.preventDefault();
    if (!chatTarget) return;
    await api.sendMessage({
      recipientId: chatTarget.uid,
      subject,
      message: msgText,
      urgent,
    });
    setMsgText("");
    setChatTarget(null);
    await onRefresh();
  };

  const handleCreateInvite = async (e) => {
    e.preventDefault();
    const res = await api.createInvite({
      ...invForm,
      skills: invForm.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setCreatedInvite(res.invitation);
    setInvForm({
      displayName: "",
      email: "",
      jobTitle: "Software Engineer",
      team: "Testing & QA Team",
      skills: "Testing, Pytest, Automation",
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.2rem" }}>
      {/* Top Bar: Search + Team Filter + Availability */}
      <div
        className="glass-card"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.85rem",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "0.75rem",
          }}
        >
          <div style={{ position: "relative" }}>
            <Search size={15} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
            <input
              className="input"
              style={{ paddingLeft: "2rem", width: 260 }}
              placeholder="Search name, profession, number..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
            <label style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>My Status:</label>
            <select
              className="select"
              style={{ width: 145, padding: "0.42rem 0.6rem", fontSize: "0.82rem" }}
              value={user.availabilityStatus || "available"}
              onChange={(e) => handleAvailability(e.target.value)}
            >
              <option value="available">Available</option>
              <option value="focus">Focus</option>
              <option value="busy">Busy</option>
              <option value="in_meeting">In Meeting</option>
            </select>

            {isManager && (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowInvite((v) => !v)}>
                <UserPlus size={15} /> Invite Employee
              </button>
            )}
          </div>
        </div>

        {/* Team Filter Pills */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
          {teams.map((t) => (
            <button
              key={t}
              type="button"
              className={`btn btn-sm ${teamFilter === t ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setTeamFilter(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Manager Invite Form */}
      {isManager && showInvite && (
        <form className="glass-card glow-border" onSubmit={handleCreateInvite}>
          <h3 style={{ margin: "0 0 0.85rem", fontFamily: "var(--font-display)" }}>Invite New Employee</h3>
          <div className="grid-3">
            <div className="field">
              <label>Employee Name</label>
              <input className="input" value={invForm.displayName} onChange={(e) => setInvForm({ ...invForm, displayName: e.target.value })} required />
            </div>
            <div className="field">
              <label>Work Email</label>
              <input type="email" className="input" value={invForm.email} onChange={(e) => setInvForm({ ...invForm, email: e.target.value })} required />
            </div>
            <div className="field">
              <label>Profession / Title</label>
              <input className="input" value={invForm.jobTitle} onChange={(e) => setInvForm({ ...invForm, jobTitle: e.target.value })} />
            </div>
          </div>
          <div className="grid-2">
            <div className="field">
              <label>Technical Team</label>
              <select className="select" value={invForm.team} onChange={(e) => setInvForm({ ...invForm, team: e.target.value })}>
                <option value="Frontend Team">Frontend Team</option>
                <option value="Backend & API Team">Backend &amp; API Team</option>
                <option value="Testing & QA Team">Testing &amp; QA Team</option>
                <option value="UI/UX Design Team">UI/UX Design Team</option>
                <option value="Database & Cloud Team">Database &amp; Cloud Team</option>
                <option value="DevOps & Security Team">DevOps &amp; Security Team</option>
              </select>
            </div>
            <div className="field">
              <label>Skills</label>
              <input className="input" value={invForm.skills} onChange={(e) => setInvForm({ ...invForm, skills: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Generate Invite Code</button>
          {createdInvite && (
            <div style={{ marginTop: "0.75rem", padding: "0.7rem", borderRadius: 10, background: "rgba(67, 56, 202,0.12)", border: "1px solid rgba(67, 56, 202,0.35)", fontSize: "0.85rem" }}>
              Invite Code: <strong className="mono">{createdInvite.inviteCode}</strong> for {createdInvite.email}
            </div>
          )}
        </form>
      )}

      {/* Clean Employee Directory Cards: AI Portrait + Name + Profession + Phone Number + Email */}
      <div className="grid-3">
        {filtered.map((member) => {
          const fallbackAvatar =
            member.role === "manager" ? "./avatars/manager.jpg" : "./avatars/employee.jpg";
          const avatarSrc = (member.avatarUrl || fallbackAvatar).replace(/\.(svg|png)$/, ".jpg");
          const isMe = member.uid === user.uid;

          return (
            <div
              key={member.uid}
              className="glass-card"
              style={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "0.85rem",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
                  <img
                    src={avatarSrc}
                    alt={member.displayName}
                    width={62}
                    height={62}
                    style={{
                      width: 62,
                      height: 62,
                      borderRadius: 14,
                      objectFit: "cover",
                      border: "1px solid var(--border-subtle)",
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "1.02rem", marginBottom: "0.15rem" }}>
                      {member.displayName}
                    </div>
                    <div style={{ fontSize: "0.84rem", fontWeight: 600, color: "var(--accent-primary)" }}>
                      {member.jobTitle || (member.role === "manager" ? "Manager" : "Engineer")}
                    </div>
                    {member.team && (
                      <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)", marginTop: "0.1rem" }}>
                        {member.team}
                      </div>
                    )}
                  </div>
                </div>

                <span className="pill pill-todo" style={{ textTransform: "capitalize", flexShrink: 0 }}>
                  <span className={`avail-dot avail-${member.availabilityStatus}`} />
                  {(member.availabilityStatus || "available").replace("_", " ")}
                </span>
              </div>

              {/* Phone Number & Work Email */}
              <div
                style={{
                  display: "grid",
                  gap: "0.45rem",
                  padding: "0.65rem 0.78rem",
                  borderRadius: 10,
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-subtle)",
                  fontSize: "0.83rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <Phone size={14} color="var(--accent-primary)" />
                    {member.phone ? (
                      <a href={`tel:${member.phone}`} className="mono" style={{ fontWeight: 600 }}>
                        {member.phone}
                      </a>
                    ) : (
                      <span style={{ color: "var(--text-muted)", fontSize: "0.79rem" }}>
                        No phone added
                      </span>
                    )}
                  </div>

                  {isMe && !editingPhone && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: "0.18rem 0.5rem", fontSize: "0.72rem" }}
                      onClick={() => {
                        setMyPhone(member.phone || "");
                        setEditingPhone(true);
                      }}
                    >
                      {member.phone ? "Edit" : "Add Number"}
                    </button>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", wordBreak: "break-all" }}>
                  <Mail size={14} color="var(--accent-secondary)" style={{ flexShrink: 0 }} />
                  <a href={`mailto:${member.email}`} style={{ color: "var(--text-secondary)", fontWeight: 500 }}>
                    {member.email}
                  </a>
                </div>
              </div>

              {isMe && editingPhone && (
                <form onSubmit={handleSavePhone} style={{ display: "flex", gap: "0.45rem" }}>
                  <input
                    className="input"
                    style={{ padding: "0.42rem 0.65rem", fontSize: "0.82rem" }}
                    value={myPhone}
                    onChange={(e) => setMyPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    required
                  />
                  <button type="submit" className="btn btn-primary btn-sm">Save</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingPhone(false)}>
                    Cancel
                  </button>
                </form>
              )}

              {!isMe && (
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => setChatTarget(member)}
                  >
                    <MessageSquare size={14} /> Message
                  </button>
                  <a className="btn btn-ghost btn-sm" href={`mailto:${member.email}`}>
                    <Mail size={14} /> Email
                  </a>
                  {member.phone && (
                    <a className="btn btn-ghost btn-sm" href={`tel:${member.phone}`}>
                      <Phone size={14} /> Call
                    </a>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Recent Direct Messages */}
      {messages.length > 0 && (
        <div className="glass-card">
          <h3 style={{ margin: "0 0 0.75rem", fontFamily: "var(--font-display)", fontSize: "1.02rem" }}>
            Recent Direct Messages
          </h3>
          <div style={{ display: "grid", gap: "0.55rem" }}>
            {messages.slice(0, 6).map((m) => (
              <div
                key={m.id}
                style={{
                  padding: "0.65rem 0.85rem",
                  borderRadius: 10,
                  background: "var(--bg-elevated)",
                  border: m.urgent ? "1px solid rgba(220, 38, 38, 0.45)" : "1px solid var(--border-subtle)",
                  fontSize: "0.82rem",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.2rem" }}>
                  <strong>
                    {m.senderName} → {m.recipientName} ({m.subject})
                  </strong>
                  <span className="mono" style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                    {m.createdAt?.slice(0, 16).replace("T", " ")}
                  </span>
                </div>
                <div style={{ color: "var(--text-secondary)" }}>{m.message}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Direct Message Modal */}
      {chatTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ width: "min(480px, 100%)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.85rem" }}>
              <img
                src={(chatTarget.avatarUrl || (chatTarget.role === "manager" ? "./avatars/manager.jpg" : "./avatars/employee.jpg")).replace(/\.(svg|png)$/, ".jpg")}
                alt={chatTarget.displayName}
                width={44}
                height={44}
                style={{ borderRadius: 10, objectFit: "cover" }}
              />
              <div>
                <h3 style={{ margin: 0, fontFamily: "var(--font-display)" }}>
                  Message {chatTarget.displayName}
                </h3>
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  {chatTarget.jobTitle} {chatTarget.phone ? `· ${chatTarget.phone}` : ""}
                </div>
              </div>
            </div>
            <form onSubmit={handleSendDirect}>
              <div className="field">
                <label>Subject</label>
                <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} required />
              </div>
              <div className="field">
                <label>Message</label>
                <textarea
                  className="textarea"
                  rows={3}
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Write your message..."
                  required
                />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.82rem", marginBottom: "1rem", cursor: "pointer" }}>
                <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
                Mark as Urgent
              </label>
              <div style={{ display: "flex", gap: "0.6rem" }}>
                <button type="submit" className="btn btn-primary btn-sm">
                  <Send size={14} /> Send Message
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChatTarget(null)}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
