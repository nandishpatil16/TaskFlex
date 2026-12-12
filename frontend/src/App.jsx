import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Calendar,
  CalendarOff,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  TrendingUp,
  Users,
  ListChecks,
  Menu,
  X,
  MoreHorizontal,
} from "lucide-react";
import { api, getStoredToken, setStoredToken } from "./api/client";
import { isFirebaseConfigured } from "./firebase/config";
import { LoginPortals } from "./components/LoginPortals";
import { DashboardOverview } from "./components/DashboardOverview";
import { TasksWorkspace } from "./components/TasksWorkspace";
import { CalendarDashboard } from "./components/CalendarDashboard";
import { AnalyticsDashboard } from "./components/AnalyticsDashboard";
import { MeetingsDashboard } from "./components/MeetingsDashboard";
import { EmployeeDirectory } from "./components/EmployeeDirectory";
import { LeavePlanner } from "./components/LeavePlanner";
import { LegalPages } from "./components/LegalPages";
import { ProjectBuilderModal } from "./components/ProjectBuilderModal";
import { NotificationDrawer } from "./components/NotificationDrawer";
import { CommandPalette } from "./components/CommandPalette";

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [taskProjectFilter, setTaskProjectFilter] = useState("");
  const [builderTemplate, setBuilderTemplate] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem("taskflex_theme_v3") || "light");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("taskflex_theme_v3", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const [projects, setProjects] = useState([]);
  const [summary, setSummary] = useState(null);
  const [deadlineRadar, setDeadlineRadar] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [directives, setDirectives] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [directory, setDirectory] = useState([]);
  const [messages, setMessages] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dataMode, setDataMode] = useState("local");

  const [showProjectBuilder, setShowProjectBuilder] = useState(false);
  const [showNotifDrawer, setShowNotifDrawer] = useState(false);
  const [showCmdPalette, setShowCmdPalette] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [appError, setAppError] = useState("");

  // Any action that fails without its own error handling still tells the user why.
  useEffect(() => {
    let timer;
    const onFail = (event) => {
      const msg = event?.reason?.message || "Something went wrong. Please try again.";
      event.preventDefault?.();
      setAppError(msg);
      clearTimeout(timer);
      timer = setTimeout(() => setAppError(""), 5000);
    };
    window.addEventListener("unhandledrejection", onFail);
    return () => { window.removeEventListener("unhandledrejection", onFail); clearTimeout(timer); };
  }, []);
  const [refreshing, setRefreshing] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    setRefreshing(true);
    try {
      const [projRes, taskRes, mtgRes, dirRes, msgRes, notifRes, dirvRes, leaveRes, healthRes] =
        await Promise.all([
          api.listProjects(),
          api.listTasks(),
          api.listMeetings(),
          api.listDirectory(),
          api.listMessages(),
          api.listNotifications(),
          api.listDirectives(),
          api.listLeaves(),
          api.health(),
        ]);

      setProjects(projRes.projects || []);
      setSummary(projRes.summary || null);
      setDeadlineRadar(projRes.deadlineRadar || []);
      setTasks(taskRes.tasks || []);
      setMeetings(mtgRes.meetings || []);
      setDirectory(dirRes.members || []);
      setMessages(msgRes.messages || []);
      setNotifications(notifRes.notifications || []);
      setUnreadCount(notifRes.unreadCount || 0);
      setDirectives(dirvRes.directives || []);
      setLeaves(leaveRes.leaves || []);
      setDataMode(healthRes.dataMode || "local");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
        return loadWorkspaceData();
      })
      .catch(() => {
        setStoredToken("");
        setUser(null);
      })
      .finally(() => setBooting(false));
  }, [loadWorkspaceData]);

  // Fast sync (8s) + instant refresh on window focus
  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => {
      loadWorkspaceData().catch(() => {});
    }, 8000);
    const onFocus = () => {
      loadWorkspaceData().catch(() => {});
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [user, loadWorkspaceData]);

  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setShowCmdPalette((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [user]);

  const handleAuthenticated = async (authResponse) => {
    setStoredToken(authResponse.accessToken);
    setUser(authResponse.user);
    setActiveTab("dashboard");
    await loadWorkspaceData();
  };

  const handleLogout = () => {
    setNavOpen(false);
    setStoredToken("");
    setUser(null);
  };

  const handleNavigate = (tab, projectId = "") => {
    setTaskProjectFilter(projectId);
    setActiveTab(tab);
    setNavOpen(false);
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  if (booting) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "var(--bg-canvas)" }}>
        <div style={{ textAlign: "center" }}>
          <div className="logo-badge" style={{ margin: "0 auto 0.85rem", color: "#fff" }}><ListChecks size={20} /></div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: "1.05rem" }}>
            Loading TaskFlex...
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPortals onAuthenticated={handleAuthenticated} />;
  }

  const isManager = user.role === "manager";
  const employeesOnly = directory.filter((m) => m.role === "employee");
  const pendingLeavesCount = leaves.filter((l) => l.status === "pending").length;

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "tasks", label: "Projects & Tasks", icon: FolderKanban, badge: deadlineRadar.length || null },
    { id: "calendar", label: "Calendar", icon: Calendar },
    { id: "meetings", label: "Meetings", icon: Megaphone, badge: meetings.filter((m) => m.isUrgentHallCall).length || null },
    { id: "employees_spacer", type: "hidden" },
  ].filter((x) => x.type !== "hidden");

  const fullNavItems = [
    ...navItems,
    { id: "directory", label: "Employees", icon: Users },
    { id: "analytics", label: "Analytics", icon: TrendingUp },
    { id: "leave", label: "Leave Planner", icon: CalendarOff, badge: isManager && pendingLeavesCount ? pendingLeavesCount : null },
  ];

  const pageTitles = {
    dashboard: { title: isManager ? "Manager Dashboard" : `Welcome back, ${(user.displayName || "").split(" ")[0]}`, sub: isManager ? "Live company progress, deadlines, meetings and team overview" : "Your assigned projects, tasks, deadlines and manager updates" },
    tasks: { title: "Projects & Tasks", sub: "Divide project workflows and update completion progress" },
    calendar: { title: "Calendar", sub: "Project deadlines, task due dates, and scheduled meetings" },
    meetings: { title: "Meetings", sub: "Schedule meetings and send 10-minute hall notifications to all technical teams" },
    directory: { title: "Employees", sub: "Employee portraits, professions, phone numbers, emails, and direct contact" },
    analytics: { title: "Analytics", sub: "Department progress charts, project roadmap, and workload balance" },
    leave: { title: "Leave Planner", sub: "Manage leave, work-from-home requests, and team availability" },
    privacy: { title: "Privacy Policy", sub: "Workspace data handling and access controls" },
    terms: { title: "Terms and Conditions", sub: "Authorized use and workspace governance" },
  };

  return (
    <div className="app-layout">
      {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <aside className={`sidebar ${navOpen ? "open" : ""}`} aria-label="Main menu">
        <div className="sidebar-logo">
          <div className="logo-badge"><ListChecks size={20} /></div>
          <div>
            <div style={{ fontFamily: "var(--font-display)", fontWeight: 700, fontSize: "1.02rem" }}>
              TaskFlex
            </div>
            <div className="brand-sub" style={{ fontSize: "0.71rem" }}>
              Project &amp; Employee Management
            </div>
          </div>
          <button type="button" className="sidebar-close mobile-only" onClick={() => setNavOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>

        <nav className="nav-list" aria-label="Primary navigation">
          {fullNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${activeTab === item.id ? "active" : ""}`}
                onClick={() => handleNavigate(item.id)}
              >
                <span className="nav-left">
                  <Icon size={17} />
                  {item.label}
                </span>
                {item.badge ? <span className="badge-count">{item.badge}</span> : null}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <img src={user.avatarUrl || "./avatars/employee.jpg"} alt="" />
            <div style={{ minWidth: 0 }}>
              <strong>{user.displayName}</strong>
              <span>{user.jobTitle}</span>
              <div style={{ marginTop: "0.3rem" }}><span className="role-chip">{isManager ? "MANAGER" : "EMPLOYEE"}</span></div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.74rem", color: "var(--text-muted)", padding: "0 0.2rem" }}>
            <button type="button" className="auth-link-btn" style={{ fontSize: "0.74rem", padding: 0, color: "var(--text-secondary)" }} onClick={() => handleNavigate("privacy")}>
              Privacy Policy
            </button>
            <button type="button" className="auth-link-btn" style={{ fontSize: "0.74rem", padding: 0, color: "var(--text-secondary)" }} onClick={() => handleNavigate("terms")}>
              Terms
            </button>
          </div>

          <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button type="button" className="menu-btn mobile-only" onClick={() => setNavOpen(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>
          <div className="topbar-title">
            <h1>{pageTitles[activeTab]?.title}</h1>
            <span>{pageTitles[activeTab]?.sub}</span>
          </div>

          <div className="topbar-actions">
            {isManager && (
              <>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleNavigate("meetings")}
                >
                  <Megaphone size={14} /> <span className="btn-label">Hall Meeting (10m)</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setBuilderTemplate(null);
                    setShowProjectBuilder(true);
                  }}
                >
                  <Plus size={15} /> <span className="btn-label">New Project</span>
                </button>
              </>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleTheme}
              title={`Switch to ${theme === "dark" ? "Light" : "Dark"} Mode`}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun size={14} color="#fbbf24" /> : <Moon size={14} color="#1d4ed8" />}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm hide-mobile"
              onClick={loadWorkspaceData}
              disabled={refreshing}
              title="Refresh live data"
            >
              <RefreshCw size={14} className={refreshing ? "spin" : ""} />
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowNotifDrawer(true)}
              aria-label="Open notifications"
            >
              <Bell size={15} color={unreadCount > 0 ? "var(--accent-primary)" : "currentColor"} />
              {unreadCount > 0 && <span className="badge-count cyan">{unreadCount}</span>}
            </button>
          </div>
        </header>

        <main className="content-body">
          {activeTab === "dashboard" && (
            <DashboardOverview
              user={user}
              projects={projects}
              tasks={tasks}
              summary={summary}
              deadlineRadar={deadlineRadar}
              meetings={meetings}
              directives={directives}
              directory={directory}
              onNavigate={handleNavigate}
              onOpenProjectBuilder={() => {
                setBuilderTemplate(null);
                setShowProjectBuilder(true);
              }}
              onRefresh={loadWorkspaceData}
            />
          )}

          {activeTab === "tasks" && (
            <TasksWorkspace
              user={user}
              tasks={tasks}
              projects={projects}
              employees={employeesOnly}
              initialProjectFilter={taskProjectFilter}
              onRefresh={loadWorkspaceData}
            />
          )}

          {activeTab === "calendar" && (
            <CalendarDashboard
              projects={projects}
              tasks={tasks}
              meetings={meetings}
              onNavigate={handleNavigate}
            />
          )}

          {activeTab === "meetings" && (
            <MeetingsDashboard
              user={user}
              meetings={meetings}
              employees={employeesOnly}
              onRefresh={loadWorkspaceData}
            />
          )}

          {activeTab === "directory" && (
            <EmployeeDirectory
              user={user}
              directory={directory}
              messages={messages}
              onRefresh={loadWorkspaceData}
            />
          )}

          {activeTab === "analytics" && (
            <AnalyticsDashboard
              user={user}
              projects={projects}
              tasks={tasks}
              directory={directory}
              reports={[]}
              onNavigate={handleNavigate}
              onRefresh={loadWorkspaceData}
            />
          )}

          {activeTab === "leave" && (
            <LeavePlanner user={user} leaves={leaves} onRefresh={loadWorkspaceData} />
          )}

          {(activeTab === "privacy" || activeTab === "terms") && (
            <LegalPages page={activeTab} onBack={() => handleNavigate("dashboard")} />
          )}
        </main>
      </div>

      {appError && (
        <div className="app-error-toast" role="alert" onClick={() => setAppError("")}>
          <strong>Couldn't complete that</strong>
          <span>{appError}</span>
        </div>
      )}

      <nav className="bottom-nav mobile-only" aria-label="Quick navigation">
        {[
          { id: "dashboard", label: "Home", icon: LayoutDashboard },
          { id: "tasks", label: "Tasks", icon: FolderKanban, badge: deadlineRadar.length || null },
          { id: "calendar", label: "Calendar", icon: Calendar },
          { id: "meetings", label: "Meetings", icon: Megaphone },
        ].map(({ id, label, icon: Icon, badge }) => (
          <button key={id} type="button" className={activeTab === id ? "on" : ""} onClick={() => handleNavigate(id)} aria-current={activeTab === id ? "page" : undefined}>
            <span className="bn-icon"><Icon size={20} />{badge ? <i>{badge}</i> : null}</span>
            {label}
          </button>
        ))}
        <button type="button" className={["directory", "analytics", "leave", "privacy", "terms"].includes(activeTab) ? "on" : ""} onClick={() => setNavOpen(true)}>
          <span className="bn-icon"><MoreHorizontal size={20} /></span>
          More
        </button>
      </nav>

      {showProjectBuilder && isManager && (
        <ProjectBuilderModal
          employees={employeesOnly}
          initialTemplate={builderTemplate}
          onClose={() => {
            setShowProjectBuilder(false);
            setBuilderTemplate(null);
          }}
          onCreated={async () => {
            setShowProjectBuilder(false);
            setBuilderTemplate(null);
            await loadWorkspaceData();
            setActiveTab("tasks");
          }}
        />
      )}

      {showNotifDrawer && (
        <NotificationDrawer
          notifications={notifications}
          onClose={() => setShowNotifDrawer(false)}
          onNavigate={handleNavigate}
          onRefresh={loadWorkspaceData}
        />
      )}

      {showCmdPalette && (
        <CommandPalette
          isManager={isManager}
          onClose={() => setShowCmdPalette(false)}
          onNavigate={handleNavigate}
          onOpenProjectBuilder={() => {
            setBuilderTemplate(null);
            setShowProjectBuilder(true);
          }}
        />
      )}
    </div>
  );
}
