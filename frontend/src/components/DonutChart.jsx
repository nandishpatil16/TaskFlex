import React from "react";

export function DonutChart({
  percentage = 0,
  size = 148,
  strokeWidth = 12,
  label = "Completed",
  sublabel = "",
  segments = null,
  accentStart = "#2E7D5B",
  accentEnd = "#10b981",
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const gradId = React.useId();

  let renderedSegments = null;
  if (Array.isArray(segments) && segments.length > 0) {
    const total = segments.reduce((acc, s) => acc + (s.value || 0), 0);
    if (total > 0) {
      let cumulative = 0;
      renderedSegments = segments.map((seg, idx) => {
        const fraction = (seg.value || 0) / total;
        const segLen = fraction * circumference;
        const dashArray = `${segLen} ${circumference - segLen}`;
        const dashOffset = -cumulative * circumference;
        cumulative += fraction;
        return (
          <circle
            key={idx}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            strokeDashoffset={dashOffset}
            strokeLinecap={segments.filter((s) => s.value > 0).length === 1 ? "round" : "butt"}
            style={{
              transition: "stroke-dasharray 0.6s ease, stroke-dashoffset 0.6s ease",
            }}
          />
        );
      });
    }
  }

  const singleOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      style={{
        position: "relative",
        width: size,
        height: size,
        display: "inline-grid",
        placeItems: "center",
        flexShrink: 0,
      }}
      role="img"
      aria-label={`${label}: ${clamped}%`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ transform: "rotate(-90deg)" }}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={accentStart} />
            <stop offset="100%" stopColor={accentEnd} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth={strokeWidth}
        />
        {renderedSegments ? (
          renderedSegments
        ) : (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={singleOffset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 0.65s cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        )}
      </svg>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontSize: size >= 150 ? "1.65rem" : size >= 100 ? "1.2rem" : "0.95rem",
            fontWeight: 700,
            lineHeight: 1.05,
          }}
        >
          {clamped}%
        </span>
        {label && (
          <span style={{ fontSize: "0.68rem", color: "var(--text-secondary)", marginTop: "0.18rem" }}>
            {label}
          </span>
        )}
        {sublabel && (
          <span style={{ fontSize: "0.64rem", color: "var(--text-muted)" }}>{sublabel}</span>
        )}
      </div>
    </div>
  );
}
