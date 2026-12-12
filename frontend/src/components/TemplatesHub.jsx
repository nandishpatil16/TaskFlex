import React from "react";
import { ArrowRight, BookOpen, Layers } from "lucide-react";

const PROJECT_TEMPLATES = [
  {
    id: "registration_form",
    title: "Customer Registration Form",
    category: "Registration Form",
    description: "Multi-step user registration workflow with UI design, frontend validation, backend auth API, Firebase persistence, and QA security testing.",
    stages: ["UI / UX Design", "Frontend", "Backend API", "Database & Firebase", "QA & Security"],
    skills: "HTML, CSS, JavaScript, React, Python, FastAPI, Firestore, Testing",
  },
  {
    id: "backend_api",
    title: "REST API & Auth Microservice",
    category: "Backend API",
    description: "Rate-limited backend service with OpenAPI schema, endpoint implementation, database indexing, and security load testing.",
    stages: ["Architecture", "Backend API", "Database & Firebase", "QA & Security"],
    skills: "Python, FastAPI, REST API, Firestore, Security, Pytest",
  },
  {
    id: "dashboard_ui",
    title: "Analytics & Admin Portal UI",
    category: "Dashboard UI",
    description: "Responsive enterprise portal with information architecture, interactive components, telemetry API integration, and visual QA.",
    stages: ["UI / UX Design", "Frontend", "Backend Integration", "QA & Release"],
    skills: "UI Design, Figma, React, CSS, Accessibility, Python, Testing",
  },
  {
    id: "fullstack_default",
    title: "Full-Stack Web Feature",
    category: "Full-Stack Feature",
    description: "End-to-end feature delivery spanning UI wireframes, client state, API security, cloud deployment, and regression testing.",
    stages: ["UI / UX Design", "Frontend", "Backend API", "Cloud & Database", "QA & Security"],
    skills: "React, Python, Firebase, DevOps, Testing",
  },
];

export function TemplatesHub({ isManager, onUseTemplate }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <div className="glass-card">
        <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", marginBottom: "0.35rem" }}>
          <BookOpen size={18} color="var(--accent-primary)" />
          <h2 style={{ margin: 0, fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
            Standard Project Workflow Blueprints
          </h2>
        </div>
        <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-secondary)" }}>
          Proven engineering templates that divide work across Frontend, Backend, Design, Database, DevOps, and QA teams.
        </p>
      </div>

      <div className="grid-2">
        {PROJECT_TEMPLATES.map((tpl) => (
          <div
            key={tpl.id}
            className="glass-card"
            style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: "0.9rem" }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", marginBottom: "0.45rem" }}>
                <Layers size={16} color="var(--accent-secondary)" />
                <span className="pill pill-in_progress">{tpl.category}</span>
              </div>
              <h3 style={{ margin: "0 0 0.35rem", fontFamily: "var(--font-display)", fontSize: "1.05rem" }}>
                {tpl.title}
              </h3>
              <p style={{ margin: "0 0 0.75rem", fontSize: "0.82rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
                {tpl.description}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                {tpl.stages.map((s) => (
                  <span key={s} className="skill-tag">{s}</span>
                ))}
              </div>
            </div>

            {isManager && (
              <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: "0.75rem" }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onUseTemplate(tpl)}
                >
                  Use Blueprint in New Project <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
