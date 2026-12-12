import React from "react";
import { Bell, CheckCheck, Clock, RefreshCw, X } from "lucide-react";
import { api } from "../api/client";

export function NotificationDrawer({ notifications, onClose, onNavigate, onRefresh }) {
  const handleMarkRead = async (n) => {
    if (!n.read) {
      await api.markNotificationRead(n.id);
      await onRefresh();
    }
    if (n.linkView) {
      onNavigate(n.linkView);
      onClose();
    }
  };

  const handleMarkAll = async () => {
    await api.markAllNotificationsRead();
    await onRefresh();
  };

  const handleSweep = async () => {
    await api.checkDeadlines();
    await onRefresh();
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()} aria-label="Notifications Drawer">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Bell size={18} color="#F2784B" />
            <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
              Alerts &amp; 2-Day Reminders
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close notifications">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleSweep}>
            <RefreshCw size={13} /> Run Deadline Check
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleMarkAll}>
            <CheckCheck size={13} /> Mark All Read
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
          {notifications.length === 0 && (
            <div style={{ color: "var(--text-secondary)", fontSize: "0.86rem", padding: "1.5rem 0", textAlign: "center" }}>
              You&apos;re all caught up. No notifications yet.
            </div>
          )}

          {notifications.map((n) => {
            const isUrgent = n.priority === "critical" || n.priority === "urgent" || n.type === "meeting_urgent_10min";
            return (
              <div
                key={n.id}
                onClick={() => handleMarkRead(n)}
                style={{
                  padding: "0.8rem",
                  borderRadius: 12,
                  cursor: "pointer",
                  background: n.read ? "rgba(15, 23, 46, 0.45)" : "rgba(30, 41, 79, 0.78)",
                  border: isUrgent
                    ? "1px solid rgba(244, 63, 94, 0.5)"
                    : n.read
                    ? "1px solid var(--border-subtle)"
                    : "1px solid rgba(242, 120, 75, 0.4)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", marginBottom: "0.25rem" }}>
                  <strong style={{ fontSize: "0.84rem", color: isUrgent ? "#fda4af" : "#f1f5f9" }}>
                    {n.title}
                  </strong>
                  {!n.read && (
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: "#F2784B",
                        flexShrink: 0,
                        marginTop: 5,
                      }}
                    />
                  )}
                </div>
                <div style={{ fontSize: "0.79rem", color: "var(--text-secondary)", lineHeight: 1.4 }}>
                  {n.message}
                </div>
                <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.35rem", display: "flex", alignItems: "center", gap: 4 }}>
                  <Clock size={11} /> {n.createdAt?.slice(0, 16).replace("T", " ")}
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
