import React from "react";
import { ArrowLeft, FileCheck2, Shield } from "lucide-react";

export function LegalPages({ page, onBack }) {
  const isPrivacy = page === "privacy";

  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: "2rem 1.25rem" }}>
      <div className="glass-card" style={{ padding: "2rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", flexWrap: "wrap", gap: "0.75rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            {isPrivacy ? <Shield size={22} color="var(--accent-primary)" /> : <FileCheck2 size={22} color="var(--accent-secondary)" />}
            <h1 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.55rem" }}>
              {isPrivacy ? "Privacy Policy" : "Terms and Conditions"}
            </h1>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
            <ArrowLeft size={14} /> Back
          </button>
        </div>

        <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: "1.25rem" }}>
          Effective Date: December 2026 | TaskFlex Workspace Platform
        </p>

        {isPrivacy ? (
          <div style={{ display: "grid", gap: "1rem", fontSize: "0.9rem", lineHeight: 1.65, color: "var(--text-secondary)" }}>
            <section>
              <h3 style={{ margin: "0 0 0.35rem", color: "var(--text-primary)" }}>1. Information We Collect</h3>
              <p style={{ margin: 0 }}>
                TaskFlex collects work account information provided by your organization or during registration, including your full name, work email address, profession, technical team, phone number, assigned project tasks, meeting acknowledgments, and leave schedules.
              </p>
            </section>
            <section>
              <h3 style={{ margin: "0 0 0.35rem", color: "var(--text-primary)" }}>2. How Workspace Data Is Used</h3>
              <p style={{ margin: 0 }}>
                Data is used strictly to divide project workflows across technical teams, track live task completion percentages, deliver 2-day advance deadline reminders, coordinate hall meetings, and enable direct team communication inside your company workspace.
              </p>
            </section>
            <section>
              <h3 style={{ margin: "0 0 0.35rem", color: "var(--text-primary)" }}>3. Data Storage and Access Control</h3>
              <p style={{ margin: 0 }}>
                Passwords are stored using salted PBKDF2-SHA256 hashing. Role-based access control enforces separate Manager and Employee permissions across REST APIs and Firebase Firestore security rules. We never sell or share employee data with external third parties.
              </p>
            </section>
            <section>
              <h3 style={{ margin: "0 0 0.35rem", color: "var(--text-primary)" }}>4. Retention and Account Removal</h3>
              <p style={{ margin: 0 }}>
                Workspace administrators may deactivate accounts, archive projects, or update directory visibility settings at any time. Contact your organization administrator to request export or deletion of your account records.
              </p>
            </section>
          </div>
        ) : (
          <div style={{ display: "grid", gap: "1rem", fontSize: "0.9rem", lineHeight: 1.65, color: "var(--text-secondary)" }}>
            <section>
              <h3 style={{ margin: "0 0 0.35rem", color: "var(--text-primary)" }}>1. Authorized Workspace Use</h3>
              <p style={{ margin: 0 }}>
                TaskFlex is provided for internal project planning, task execution, deadline management, and team coordination within your company. Users must authenticate using their assigned Manager or Employee portal credentials.
              </p>
            </section>
            <section>
              <h3 style={{ margin: "0 0 0.35rem", color: "var(--text-primary)" }}>2. Role Responsibilities</h3>
              <p style={{ margin: 0 }}>
                Managers are responsible for setting accurate project deadlines, reviewing task allocations, and issuing meeting notifications responsibly. Employees are responsible for keeping their task completion percentages, status updates, and availability current.
              </p>
            </section>
            <section>
              <h3 style={{ margin: "0 0 0.35rem", color: "var(--text-primary)" }}>3. Security and Acceptable Conduct</h3>
              <p style={{ margin: 0 }}>
                Users may not attempt to bypass role restrictions, alter another teammate&apos;s deadlines without authorization, or misuse direct contact details outside company work.
              </p>
            </section>
            <section>
              <h3 style={{ margin: "0 0 0.35rem", color: "var(--text-primary)" }}>4. Service Availability</h3>
              <p style={{ margin: 0 }}>
                Organizations deploying TaskFlex on a custom domain with Firebase or FastAPI infrastructure remain responsible for maintaining their environment secrets, TLS certificates, and backup policies.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
