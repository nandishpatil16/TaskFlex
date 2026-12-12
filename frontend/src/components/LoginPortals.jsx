import React, { useRef, useState } from "react";
import {
  ArrowRight, BarChart3, BellRing, Briefcase, CalendarClock, FileCheck2, FolderKanban, Gauge,
  ListChecks, ShieldCheck, Sparkles, UserCheck, UserPlus, Users, Wand2,
} from "lucide-react";
import { api } from "../api/client";
import { DEMO_PASSWORDS } from "../api/localBackend";
import { LegalPages } from "./LegalPages";

const TEAMS = [
  "Frontend Team",
  "Backend & API Team",
  "Testing & QA Team",
  "UI/UX Design Team",
  "Database & Cloud Team",
  "DevOps & Security Team",
];

const ROLES = [
  { icon: Briefcase, title: "Manager dashboard", bg: "#eef0ff", fg: "#4338ca",
    points: ["Create projects", "Assign employees by skill", "Create and assign tasks", "Monitor progress & workload"] },
  { icon: UserCheck, title: "Employee dashboard", bg: "#fdece6", fg: "#d9573a",
    points: ["View assigned projects", "View assigned tasks", "Update task status & progress", "Submit reports to manager"] },
];

const FEATURES = [
  { icon: Wand2, title: "Skill-based task allocation", text: "Projects are split into stages and each task goes to the best-matched, least-loaded employee." },
  { icon: Gauge, title: "Automatic task priority", text: "Priority is calculated from the days left until the deadline — critical, high, medium or low." },
  { icon: BellRing, title: "Reminders every 12 hours", text: "Employees and managers get deadline reminders every 12 hours as due dates approach." },
  { icon: BarChart3, title: "Progress tracking", text: "Live completion charts for every project, team and employee." },
  { icon: CalendarClock, title: "Meetings & announcements", text: "Schedule meetings, send 10-minute hall calls and post manager updates." },
  { icon: FileCheck2, title: "Reports & directory", text: "Employees submit reports for review; everyone can find and contact teammates." },
];

const STEPS = [
  ["Login & select role", "Sign in through the Manager or Employee portal. Wrong details show a clear error."],
  ["Plan & assign", "Managers create a project; TaskFlex divides it into tasks and assigns employees."],
  ["Work & update", "Employees update task status. Priority, progress and reminders update automatically."],
];

export function LoginPortals({ onAuthenticated }) {
  const [portal, setPortal] = useState("manager");
  const [authMode, setAuthMode] = useState("signin");
  const [legalView, setLegalView] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regJobTitle, setRegJobTitle] = useState("");
  const [regTeam, setRegTeam] = useState(TEAMS[0]);
  const [regPhone, setRegPhone] = useState("");
  const [regSkills, setRegSkills] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const authRef = useRef(null);

  if (legalView) {
    return (
      <div className="lp" style={{ padding: "2rem 0" }}>
        <div className="lp-wrap">
          <LegalPages page={legalView} onBack={() => setLegalView("")} />
        </div>
      </div>
    );
  }

  const isManager = portal === "manager";
  const roleWord = isManager ? "Manager" : "Employee";

  const goAuth = (mode, role) => {
    setAuthMode(mode);
    if (role) setPortal(role);
    setError("");
    authRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const fillDemo = () => {
    setAuthMode("signin");
    setEmail(isManager ? "elena.vance@taskflex.io" : "marcus.chen@taskflex.io");
    setPassword(isManager ? DEMO_PASSWORDS.manager : DEMO_PASSWORDS.employee);
    setError("");
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      onAuthenticated(await api.login(email, password, portal));
    } catch (err) {
      setError(err.message || "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      onAuthenticated(
        await api.register({
          displayName: regName,
          email: regEmail,
          password: regPassword,
          portal,
          jobTitle: regJobTitle || undefined,
          team: isManager ? "Management" : regTeam,
          phone: regPhone || undefined,
          skills: regSkills.split(",").map((s) => s.trim()).filter(Boolean),
        })
      );
    } catch (err) {
      setError(err.message || "Could not create account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="lp-wrap">
          <div className="lp-brand">
            <div className="logo-badge" style={{ color: "#fff" }}><ListChecks size={20} /></div>
            <div>
              TaskFlex
              <small>Project &amp; Employee Management</small>
            </div>
          </div>
          <nav className="lp-links" aria-label="Sections">
            <a href="#roles">Dashboards</a>
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
          </nav>
          <div className="lp-nav-cta">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => goAuth("signin", "employee")}>Employee login</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => goAuth("signin", "manager")}>Manager login</button>
          </div>
        </div>
      </header>

      <section className="lp-hero">
        <div className="lp-wrap lp-hero-grid">
          <div>
            <span className="lp-eyebrow"><Sparkles size={14} /> Plan smarter. Work faster. Deliver better.</span>
            <h1>
              Every project, task and deadline —<br />
              <em>in one place.</em>
            </h1>
            <p className="lp-lead">
              TaskFlex is a web-based project and employee management system for IT teams. Managers create projects
              and assign tasks; employees track their work and update progress — with automatic priorities and
              deadline reminders so nothing slips.
            </p>
            <div className="lp-hero-actions">
              <button type="button" className="btn btn-primary" onClick={() => goAuth("signin", "manager")}>
                Open Manager portal <ArrowRight size={16} />
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => goAuth("signin", "employee")}>
                Open Employee portal
              </button>
            </div>
            <div className="lp-proof">
              <div className="lp-avatars">
                {["elena", "marcus", "priya", "daniel", "sofia"].map((n) => (
                  <img key={n} src={`./avatars/${n}.jpg`} alt="" />
                ))}
              </div>
              <p><strong>6 technical teams</strong><br />Frontend, Backend, QA, UI/UX, Cloud &amp; DevOps</p>
            </div>
          </div>

          <div className="lp-auth" ref={authRef} id="signin">
            <h2>{authMode === "signin" ? `${roleWord} sign in` : `Register as ${roleWord.toLowerCase()}`}</h2>
            <p className="lp-auth-sub">
              {authMode === "signin" ? "Select your role and sign in to your dashboard." : "Create your TaskFlex account."}
            </p>

            <div className="lp-role-tabs" role="tablist" aria-label="Select role">
              <button type="button" role="tab" aria-selected={isManager} className={isManager ? "on" : ""}
                onClick={() => { setPortal("manager"); setError(""); }}>
                <ShieldCheck size={15} /> Manager
              </button>
              <button type="button" role="tab" aria-selected={!isManager} className={!isManager ? "on" : ""}
                onClick={() => { setPortal("employee"); setError(""); }}>
                <Users size={15} /> Employee
              </button>
            </div>

            {error && <div role="alert" className="auth-error">{error}</div>}

            {authMode === "signin" ? (
              <form onSubmit={handleLogin}>
                <div className="field">
                  <label htmlFor="login-email">Email</label>
                  <input id="login-email" type="email" className="input" value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder={isManager ? "manager@company.com" : "employee@company.com"} required />
                </div>
                <div className="field">
                  <label htmlFor="login-password">Password</label>
                  <input id="login-password" type="password" className="input" value={password}
                    onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" required />
                </div>
                <button type="submit" disabled={loading} className={`btn ${isManager ? "btn-primary" : "btn-employee"}`}
                  style={{ width: "100%", padding: "0.85rem" }}>
                  {loading ? "Signing in..." : `Sign in as ${roleWord}`} <ArrowRight size={16} />
                </button>
                <div className="lp-demo">
                  <span>Demo: use the sample {roleWord.toLowerCase()} account.</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={fillDemo}>Fill demo login</button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegister}>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="reg-name">Full name</label>
                    <input id="reg-name" className="input" value={regName} onChange={(e) => setRegName(e.target.value)} placeholder="Full name" required />
                  </div>
                  <div className="field">
                    <label htmlFor="reg-title">Profession</label>
                    <input id="reg-title" className="input" value={regJobTitle} onChange={(e) => setRegJobTitle(e.target.value)} placeholder={isManager ? "Project Manager" : "Frontend Developer"} />
                  </div>
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="reg-email">Work email</label>
                    <input id="reg-email" type="email" className="input" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} placeholder="name@company.com" required />
                  </div>
                  <div className="field">
                    <label htmlFor="reg-phone">Phone</label>
                    <input id="reg-phone" type="tel" className="input" value={regPhone} onChange={(e) => setRegPhone(e.target.value)} placeholder="+91 98765 43210" />
                  </div>
                </div>
                {!isManager && (
                  <div className="grid-2">
                    <div className="field">
                      <label htmlFor="reg-team">Technical team</label>
                      <select id="reg-team" className="select" value={regTeam} onChange={(e) => setRegTeam(e.target.value)}>
                        {TEAMS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="reg-skills">Skills</label>
                      <input id="reg-skills" className="input" value={regSkills} onChange={(e) => setRegSkills(e.target.value)} placeholder="React, Python, Testing" />
                    </div>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="reg-pass">Password</label>
                  <input id="reg-pass" type="password" className="input" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} placeholder="Minimum 6 characters" minLength={6} required />
                </div>
                <button type="submit" disabled={loading} className={`btn ${isManager ? "btn-primary" : "btn-employee"}`}
                  style={{ width: "100%", padding: "0.85rem" }}>
                  {loading ? "Creating account..." : `Register as ${roleWord}`} <UserPlus size={16} />
                </button>
              </form>
            )}

            <div className="lp-switch">
              {authMode === "signin" ? (
                <>New to TaskFlex? <button type="button" onClick={() => { setAuthMode("register"); setError(""); }}>Create account</button></>
              ) : (
                <>Already have an account? <button type="button" onClick={() => { setAuthMode("signin"); setError(""); }}>Sign in</button></>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="lp-stats">
        <div className="lp-wrap">
          <div className="lp-stat"><b>2</b><p>Dashboards — Manager &amp; Employee</p></div>
          <div className="lp-stat"><b>12<span>h</span></b><p>Deadline reminder cycle</p></div>
          <div className="lp-stat"><b>4</b><p>Auto priority levels by days left</p></div>
          <div className="lp-stat"><b>1</b><p>Place for projects, tasks &amp; teams</p></div>
        </div>
      </section>

      <section className="lp-section" id="roles">
        <div className="lp-wrap">
          <div className="lp-section-head">
            <span className="lp-kicker">Two dashboards</span>
            <h2>Built for managers and employees</h2>
            <p>Each role gets its own portal with exactly the tools it needs.</p>
          </div>
          <div className="lp-causes lp-roles">
            {ROLES.map(({ icon: Icon, title, bg, fg, points }) => (
              <div key={title} className="lp-cause">
                <div className="lp-cause-icon" style={{ background: bg, color: fg }}><Icon size={22} /></div>
                <h3>{title}</h3>
                <ul className="lp-points">
                  {points.map((p) => <li key={p}>{p}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section" id="how" style={{ paddingTop: 0 }}>
        <div className="lp-wrap">
          <div className="lp-section-head">
            <span className="lp-kicker">How it works</span>
            <h2>From login to delivered project</h2>
          </div>
          <div className="lp-steps">
            {STEPS.map(([t, d], i) => (
              <div key={t} className="lp-step">
                <div className="lp-step-num" style={{ background: ["var(--accent-primary)", "var(--accent-secondary)", "var(--accent-emerald)"][i] }}>{i + 1}</div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-section" id="features" style={{ paddingTop: 0 }}>
        <div className="lp-wrap">
          <div className="lp-section-head">
            <span className="lp-kicker">Features</span>
            <h2>Less manual work, fewer missed deadlines</h2>
          </div>
          <div className="lp-features">
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="lp-feature">
                <div className="lp-feature-icon"><Icon size={19} /></div>
                <div><h4>{title}</h4><p>{text}</p></div>
              </div>
            ))}
          </div>
          <div className="lp-cta-band" style={{ marginTop: "4rem" }}>
            <div>
              <h2>Ready to organise your team?</h2>
              <p>Sign in as a manager to create your first project, or as an employee to see your tasks.</p>
            </div>
            <button type="button" className="btn" onClick={() => goAuth("signin", "manager")}>
              <FolderKanban size={16} /> Get started
            </button>
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-wrap">
          <span>TaskFlex · Mini Project, Angadi Institute of Technology and Management</span>
          <div>
            <button type="button" onClick={() => setLegalView("privacy")}>Privacy Policy</button>
            <button type="button" onClick={() => setLegalView("terms")}>Terms &amp; Conditions</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
