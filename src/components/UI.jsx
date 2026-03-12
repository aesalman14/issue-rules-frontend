import React from "react";
import { T } from "../theme";

/* â”€â”€â”€ Badge â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function Badge({ children, color = T.accent, bg = T.accentDim, style }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 10px",
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 600,
        color,
        background: bg,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </span>
  );
}

/* â”€â”€â”€ StatusBadge â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const STATUS_COLORS = {
  Open: { color: "#93C5FD", bg: "rgba(59,130,246,0.18)" },
  Investigating: { color: "#FCD34D", bg: "rgba(217,119,6,0.18)" },
  "Cause Identified": { color: "#C4B5FD", bg: "rgba(124,58,237,0.18)" },
  "C/M Implemented": { color: "#6EE7B7", bg: "rgba(5,150,105,0.18)" },
  "Trend Watch": { color: "#93C5FD", bg: "rgba(0,102,204,0.18)" },
  Closed: { color: "#9CA3AF", bg: "rgba(156,163,175,0.12)" },
  "Cost Settlement": { color: "#FCA5A5", bg: "rgba(220,38,38,0.18)" },
};

export function StatusBadge({ status }) {
  const s = STATUS_COLORS[status] || { color: "#9CA3AF", bg: "rgba(156,163,175,0.12)" };
  return (
    <Badge color={s.color} bg={s.bg}>
      {status || "-"}
    </Badge>
  );
}

/* â”€â”€â”€ Button â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function Btn({
  children,
  onClick,
  variant = "primary",
  size = "md",
  disabled = false,
  style,
  ...rest
}) {
  const base = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    border: "none",
    borderRadius: 8,
    fontFamily: "inherit",
    fontWeight: 600,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.5 : 1,
    transition: "all 0.15s ease",
    whiteSpace: "nowrap",
  };

  const sizes = {
    sm: { padding: "6px 12px", fontSize: 12 },
    md: { padding: "8px 18px", fontSize: 13 },
    lg: { padding: "10px 24px", fontSize: 14 },
  };

  const variants = {
    primary: {
      background: T.accent,
      color: "#FFF",
    },
    secondary: {
      background: T.surfaceAlt,
      color: T.text,
      border: `1px solid ${T.border}`,
    },
    danger: {
      background: T.redDim,
      color: T.red,
    },
    ghost: {
      background: "transparent",
      color: T.textDim,
    },
    success: {
      background: T.green,
      color: "#FFF",
    },
  };

  return (
    <button
      onClick={disabled ? undefined : onClick}
      style={{ ...base, ...sizes[size], ...variants[variant], ...style }}
      disabled={disabled}
      {...rest}
    >
      {children}
    </button>
  );
}

/* â”€â”€â”€ Input â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function Input({
  label,
  error,
  style,
  inputStyle,
  labelStyle,
  ...rest
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, ...style }}>
      {label && (
        <label
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: T.textDim,
            ...labelStyle,
          }}
        >
          {label}
        </label>
      )}
      <input
        style={{
          padding: "8px 12px",
          borderRadius: 8,
          border: `1px solid ${error ? T.red : T.border}`,
          fontSize: 13,
          fontFamily: "inherit",
          color: T.text,
          background: T.surface,
          outline: "none",
          transition: "border-color 0.15s",
          ...inputStyle,
        }}
        onFocus={(e) => (e.target.style.borderColor = T.borderFocus)}
        onBlur={(e) => (e.target.style.borderColor = error ? T.red : T.border)}
        {...rest}
      />
      {error && (
        <span style={{ fontSize: 11, color: T.red }}>{error}</span>
      )}
    </div>
  );
}

/* â”€â”€â”€ Select â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function Select({
  label,
  options = [],
  placeholder,
  style,
  labelStyle,
  selectStyle,
  ...rest
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, ...style }}>
      {label && (
        <label
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: T.textDim,
            ...labelStyle,
          }}
        >
          {label}
        </label>
      )}
      <select
        style={{
          padding: "8px 12px",
          borderRadius: 8,
          border: `1px solid ${T.border}`,
          fontSize: 13,
          fontFamily: "inherit",
          color: T.text,
          background: T.surface,
          outline: "none",
          cursor: "pointer",
          ...selectStyle,
        }}
        {...rest}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => {
          const val = typeof opt === "object" ? opt.value : opt;
          const lbl = typeof opt === "object" ? opt.label : opt;
          return (
            <option key={val} value={val}>
              {lbl}
            </option>
          );
        })}
      </select>
    </div>
  );
}

/* â”€â”€â”€ TextArea â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function TextArea({
  label,
  style,
  labelStyle,
  textAreaStyle,
  ...rest
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, ...style }}>
      {label && (
        <label
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: T.textDim,
            ...labelStyle,
          }}
        >
          {label}
        </label>
      )}
      <textarea
        style={{
          padding: "8px 12px",
          borderRadius: 8,
          border: `1px solid ${T.border}`,
          fontSize: 13,
          fontFamily: "inherit",
          color: T.text,
          background: T.surface,
          outline: "none",
          resize: "vertical",
          minHeight: 80,
          ...textAreaStyle,
        }}
        onFocus={(e) => (e.target.style.borderColor = T.borderFocus)}
        onBlur={(e) => (e.target.style.borderColor = T.border)}
        {...rest}
      />
    </div>
  );
}

/* â”€â”€â”€ Toast â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function Toast({ message, type = "success", onClose }) {
  if (!message) return null;
  const bg = type === "error" ? T.red : type === "warn" ? T.yellow : T.green;
  return (
    <div
      style={{
        position: "fixed",
        top: 20,
        right: 20,
        background: bg,
        color: "#FFF",
        padding: "12px 20px",
        borderRadius: 10,
        fontSize: 13,
        fontWeight: 600,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        gap: 12,
        boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
        animation: "slideIn 0.3s ease",
        maxWidth: 400,
      }}
    >
      <span style={{ flex: 1 }}>{message}</span>
      <button
        onClick={onClose}
        style={{
          background: "none",
          border: "none",
          color: "#FFF",
          cursor: "pointer",
          fontSize: 16,
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        x
      </button>
    </div>
  );
}

/* â”€â”€â”€ Spinner â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function Spinner({ size = 20, color = T.accent }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        border: `2px solid ${T.border}`,
        borderTopColor: color,
        borderRadius: "50%",
        animation: "spin 0.6s linear infinite",
        flexShrink: 0,
      }}
    />
  );
}

/* â”€â”€â”€ Card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function Card({ children, style, ...rest }) {
  return (
    <div
      style={{
        background: T.card,
        borderRadius: 12,
        border: `1px solid ${T.border}`,
        padding: 24,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

/* â”€â”€â”€ Confirm Dialog â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function ConfirmDialog({ open, title, message, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10000,
        animation: "fadeIn 0.15s ease",
      }}
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: T.surface,
          borderRadius: 14,
          padding: "28px 32px",
          maxWidth: 420,
          width: "90%",
          boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
        }}
      >
        <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
          {title}
        </h3>
        <div
          style={{
            fontSize: 13,
            color: T.textDim,
            lineHeight: 1.5,
            marginBottom: 20,
          }}
        >
          {message}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <Btn variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Btn>
          <Btn variant="danger" size="sm" onClick={onConfirm}>
            Confirm
          </Btn>
        </div>
      </div>
    </div>
  );
}

