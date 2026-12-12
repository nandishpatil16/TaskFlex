import { localRequest } from "./localBackend";
function resolveApiBase() {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const { port, hostname, protocol } = window.location;
    if (port === "8010") {
      return "";
    }
    // Vite dev server proxies /api automatically; static Live Server / dist calls backend directly
    if (port === "5174" || port === "5173") {
      return "";
    }
    if (protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1")) {
      return `http://${hostname}:8010`;
    }
    return "http://127.0.0.1:8010";
  }
  return "";
}

function getApiCandidates() {
  const primary = resolveApiBase();
  if (import.meta.env.VITE_API_BASE_URL) {
    return [primary];
  }
  const candidates = [primary];
  if (typeof window !== "undefined") {
    const { port, hostname, protocol } = window.location;
    if (port === "5174" || port === "5173") {
      candidates.push("http://127.0.0.1:8010", "http://localhost:8010");
    } else if (protocol === "http:" && hostname === "localhost") {
      candidates.push("http://127.0.0.1:8010");
    } else if (protocol === "http:" && hostname === "127.0.0.1") {
      candidates.push("http://localhost:8010");
    } else if (!candidates.includes("http://localhost:8010")) {
      candidates.push("http://localhost:8010");
    }
  }
  return [...new Set(candidates)];
}

export function getStoredToken() {
  return localStorage.getItem("taskflex_token") || "";
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem("taskflex_token", token);
  } else {
    localStorage.removeItem("taskflex_token");
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  if (!import.meta.env.VITE_API_BASE_URL) {
    try {
      return await localRequest(path, options, token);
    } catch (e) {
      const err = new Error(e.message || "Something went wrong");
      err.status = e.status;
      throw err;
    }
  }
  const headers = {
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const candidates = getApiCandidates();
  let res = null;
  let lastNetworkErr = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const base = candidates[i];
    try {
      const attempt = await fetch(`${base}${path}`, {
        ...options,
        headers,
      });
      if (base === "" && attempt.status >= 500 && i < candidates.length - 1) {
        const cloneText = await attempt.clone().text();
        let hasJsonDetail = false;
        try {
          const parsed = cloneText ? JSON.parse(cloneText) : null;
          hasJsonDetail = Boolean(parsed && parsed.detail);
        } catch {
          hasJsonDetail = false;
        }
        if (!hasJsonDetail) {
          continue;
        }
      }
      res = attempt;
      break;
    } catch (err) {
      lastNetworkErr = err;
    }
  }

  if (!res) {
    const isRemoteHttps =
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      !["localhost", "127.0.0.1"].includes(window.location.hostname);
    const hint = isRemoteHttps
      ? "Unable to reach the TaskFlex backend API from this HTTPS domain. Open the app locally (http://localhost:5174 or http://127.0.0.1:8010) with the backend running, or configure VITE_API_BASE_URL."
      : "Unable to reach the TaskFlex backend at http://127.0.0.1:8010. Please make sure the backend server is running on port 8010.";
    const netErr = new Error(hint);
    netErr.cause = lastNetworkErr;
    throw netErr;
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { detail: text || "Unexpected server response" };
  }

  if (!res.ok) {
    const err = new Error(data?.detail || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request("/api/health"),
  login: (email, password, portal) =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password, portal }),
    }),
  register: (payload) =>
    request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  registerEmployee: (payload) =>
    request("/api/auth/register-employee", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  me: () => request("/api/auth/me"),
  listInvites: () => request("/api/auth/invitations"),
  createInvite: (payload) =>
    request("/api/auth/invitations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listProjects: () => request("/api/projects"),
  previewWorkflow: (payload) =>
    request("/api/projects/preview-workflow", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createProject: (payload) =>
    request("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteProject: (id) => request(`/api/projects/${id}`, { method: "DELETE" }),

  listTasks: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.project_id) qs.set("project_id", params.project_id);
    if (params.assignee_id) qs.set("assignee_id", params.assignee_id);
    if (params.mine_only) qs.set("mine_only", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request(`/api/tasks${suffix}`);
  },
  createTask: (payload) =>
    request("/api/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTask: (taskId, payload) =>
    request(`/api/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  listMeetings: () => request("/api/meetings"),
  createMeeting: (payload) =>
    request("/api/meetings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  urgentHallSummon: (payload) =>
    request("/api/meetings/urgent-hall-summon", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  notify10Min: (meetingId) =>
    request(`/api/meetings/${meetingId}/notify-10min`, {
      method: "POST",
    }),
  ackMeeting: (meetingId, payload) =>
    request(`/api/meetings/${meetingId}/ack`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteMeeting: (meetingId) =>
    request(`/api/meetings/${meetingId}`, { method: "DELETE" }),

  listReports: () => request("/api/reports"),
  submitReport: (payload) =>
    request("/api/reports", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  submitReportWithFile: (formData) =>
    request("/api/reports/upload", {
      method: "POST",
      body: formData,
    }),
  reviewReport: (reportId, payload) =>
    request(`/api/reports/${reportId}/review`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  listDirectory: () => request("/api/directory"),
  updateAvailability: (availabilityStatus) =>
    request("/api/directory/me/availability", {
      method: "PATCH",
      body: JSON.stringify({ availabilityStatus }),
    }),
  updateProfile: (payload) =>
    request("/api/directory/me/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listMessages: () => request("/api/directory/messages"),
  sendMessage: (payload) =>
    request("/api/directory/messages", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listNotifications: () => request("/api/notifications"),
  listDirectives: () => request("/api/directives"),
  createDirective: (payload) =>
    request("/api/directives", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteDirective: (id) =>
    request(`/api/directives/${id}`, { method: "DELETE" }),
  listLeaves: () => request("/api/leaves"),
  requestLeave: (payload) =>
    request("/api/leaves", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  decideLeave: (id, payload) =>
    request(`/api/leaves/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  checkDeadlines: () =>
    request("/api/notifications/check-deadlines", { method: "POST" }),
  markNotificationRead: (id) =>
    request(`/api/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () =>
    request("/api/notifications/read-all", { method: "POST" }),
};
