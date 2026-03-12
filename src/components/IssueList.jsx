import React, { useState, useEffect, useMemo, useRef } from "react";
import { api } from "../api";
import { T, CUSTOMERS, STATUSES } from "../theme";
import { Btn, Spinner, Card } from "./UI";

const PAGE_SIZE = 25;
const LIST_UI_STATE_KEY = "issue_list_ui_state_v1";
const STATUS_FILTER_OPEN = "__OPEN_ISSUES__";

const QUICK_STATUS_FILTERS = [
  { value: STATUS_FILTER_OPEN, label: "Open Issues" },
  { value: "Closed", label: "Closed Issues" },
  ...STATUSES.filter((s) => s !== "Closed").map((s) => ({ value: s, label: s })),
];

function TrashIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 4.5H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6 4.5V3.5C6 2.95 6.45 2.5 7 2.5H9C9.55 2.5 10 2.95 10 3.5V4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M4.5 4.5L5.1 12.3C5.17 13.18 5.9 13.85 6.79 13.85H9.21C10.1 13.85 10.83 13.18 10.9 12.3L11.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6.9 7.1V11.3M9.1 7.1V11.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function loadListUiState() {
  try {
    const raw = window.sessionStorage.getItem(LIST_UI_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      custFilter: parsed.custFilter || "All",
      subjectFilter: parsed.subjectFilter || "",
      statusFilter: parsed.statusFilter || "All",
      ownerFilter: parsed.ownerFilter || "",
      activeFilter: parsed.activeFilter || "All",
      page:
        Number.isInteger(parsed.page) && parsed.page > 0
          ? parsed.page
          : 1,
    };
  } catch {
    return null;
  }
}

export default function IssueList({ onCreateIssue, onEditIssue, onEditRules, showToast }) {
  const persisted = loadListUiState();
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [custFilter, setCustFilter] = useState(persisted?.custFilter || "All");
  const [subjectFilter, setSubjectFilter] = useState(
    persisted?.subjectFilter || ""
  );
  const [statusFilter, setStatusFilter] = useState(
    persisted?.statusFilter || "All"
  );
  const [ownerFilter, setOwnerFilter] = useState(persisted?.ownerFilter || "");
  const [activeFilter, setActiveFilter] = useState(
    persisted?.activeFilter || "All"
  );
  const [page, setPage] = useState(persisted?.page || 1);
  const didMountRef = useRef(false);

  /* --- Delete confirmation modal state --- */
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    loadIssues();
  }, []);

  async function loadIssues() {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getIssues();
      setIssues(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  /* --- Filtering + Sort (always desc by ID) --- */
  const filtered = useMemo(() => {
    let list = [...issues].sort(
      (a, b) => Number(b["Issue ID"]) - Number(a["Issue ID"])
    );
    if (custFilter !== "All") {
      list = list.filter((i) => i.Customer === custFilter);
    }
    if (subjectFilter.trim()) {
      const q = subjectFilter.toLowerCase();
      list = list.filter((i) => (i.Subject || "").toLowerCase().includes(q));
    }
    if (statusFilter === STATUS_FILTER_OPEN) {
      list = list.filter((i) => (i.Status || "").trim() !== "Closed");
    } else if (statusFilter !== "All") {
      list = list.filter((i) => i.Status === statusFilter);
    }
    if (ownerFilter.trim()) {
      const q = ownerFilter.toLowerCase();
      list = list.filter((i) => (i.Owner || "").toLowerCase().includes(q));
    }
    if (activeFilter !== "All") {
      list = list.filter((i) => i.Activated === activeFilter);
    }
    return list;
  }, [issues, custFilter, subjectFilter, statusFilter, ownerFilter, activeFilter]);

  /* --- Pagination --- */
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // reset page when filters change
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    setPage(1);
  }, [custFilter, subjectFilter, statusFilter, ownerFilter, activeFilter]);

  // Persist list UI state so coming back from Edit keeps filters/page.
  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        LIST_UI_STATE_KEY,
        JSON.stringify({
          custFilter,
          subjectFilter,
          statusFilter,
          ownerFilter,
          activeFilter,
          page,
        })
      );
    } catch {
      // non-blocking
    }
  }, [custFilter, subjectFilter, statusFilter, ownerFilter, activeFilter, page]);

  /* --- Unique values for dropdowns --- */
  const uniqueCustomers = useMemo(
    () => [...new Set(issues.map((i) => i.Customer).filter(Boolean))].sort(),
    [issues]
  );
  const uniqueStatuses = useMemo(
    () => [...new Set(issues.map((i) => i.Status).filter(Boolean))].sort(),
    [issues]
  );

  const hasActiveFilters =
    custFilter !== "All" ||
    subjectFilter.trim() ||
    statusFilter !== "All" ||
    ownerFilter.trim() ||
    activeFilter !== "All";

  function clearAllFilters() {
    setCustFilter("All");
    setSubjectFilter("");
    setStatusFilter("All");
    setOwnerFilter("");
    setActiveFilter("All");
  }

  /* --- Table Columns --- */
  const columns = [
    { key: "Issue ID", label: "Issue ID", w: 80 },
    { key: "Customer", label: "Customer", w: 100 },
    { key: "Subject", label: "Subject", w: 260 },
    { key: "Status", label: "Status", w: 150 },
    { key: "Owner", label: "Owner", w: 100 },
    { key: "Activated", label: "Active", w: 70 },
    { key: "_actions", label: "Actions", w: 240 },
  ];

  function handleDeleteIssue(issue) {
    setDeleteTarget(issue);
    setDeleteConfirmed(false);
    setDeleting(false);
  }

  function closeDeleteModal() {
    setDeleteTarget(null);
    setDeleteConfirmed(false);
    setDeleting(false);
  }

  async function executeDelete() {
    const issueId = deleteTarget?.["Issue ID"];
    if (!issueId || !deleteConfirmed) return;
    try {
      setDeleting(true);
      await api.deleteIssue(issueId);
      showToast?.(`Issue ${issueId} deleted`, "success");
      closeDeleteModal();
      await loadIssues();
    } catch (err) {
      showToast?.(err.message || "Failed to delete issue", "error");
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: 400,
          gap: 12,
        }}
      >
        <Spinner size={24} />
        <span style={{ color: T.textDim, fontSize: 14 }}>
          Loading issues...
        </span>
      </div>
    );
  }

  return (
    <div>
      {/* --- Header --- */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-start",
          marginBottom: 20,
          gap: 12,
        }}
      >
        <h1
          style={{
            fontSize: 22,
            fontWeight: 800,
            color: T.red,
            margin: 0,
          }}
        >
          Service Engineering - Issue Tracking
        </h1>
        <button
          onClick={loadIssues}
          title="Refresh issues"
          aria-label="Refresh issues"
          style={{
            width: 32,
            height: 32,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 8,
            border: "1px solid #555",
            background: "#383838",
            color: "#94A3B8",
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M21 2v6h-6M3 22v-6h6M21 13a9 9 0 0 1-15.36 5.36M3 11a9 9 0 0 1 15.36-5.36" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>

      {/* --- Error Banner --- */}
      {error && (
        <div
          style={{
            background: T.redDim,
            border: `1px solid ${T.red}`,
            color: T.red,
            borderRadius: 10,
            padding: "10px 16px",
            fontSize: 13,
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span style={{ fontWeight: 600 }}>Error:</span> {error}
          <Btn
            variant="ghost"
            size="sm"
            onClick={loadIssues}
            style={{ marginLeft: "auto", color: T.red }}
          >
            Retry
          </Btn>
        </div>
      )}

      {/* --- Customer Quick Filters --- */}
      <div
        style={{
          display: "flex",
          gap: 6,
          marginBottom: 8,
          flexWrap: "wrap",
        }}
      >
        {CUSTOMERS.map((c) => (
          <button
            key={c}
            onClick={() =>
              setCustFilter((prev) => (prev === c ? "All" : c))
            }
            style={{
              padding: "7px 16px",
              borderRadius: 6,
              border: "none",
              background:
                custFilter === c
                  ? "linear-gradient(135deg, #7B2D8E, #5B1D6E)"
                  : "linear-gradient(135deg, #9B4DCA, #7B2D8E)",
              color: "#FFF",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
              opacity: custFilter === c ? 1 : 0.85,
              transition: "all 0.15s ease",
              boxShadow:
                custFilter === c
                  ? "0 2px 8px rgba(123,45,142,0.4)"
                  : "none",
            }}
          >
            {c} Issues
          </button>
        ))}
      </div>

      {/* --- Status Quick Filters --- */}
      <div
        style={{
          display: "flex",
          gap: 6,
          marginBottom: 14,
          flexWrap: "wrap",
        }}
      >
        {QUICK_STATUS_FILTERS.map((s) => (
          <button
            key={s.value}
            onClick={() =>
              setStatusFilter((prev) => (prev === s.value ? "All" : s.value))
            }
            style={{
              padding: "7px 16px",
              borderRadius: 6,
              border: "none",
              background:
                statusFilter === s.value
                  ? "linear-gradient(135deg, #1A6FC4, #0D4A8A)"
                  : "linear-gradient(135deg, #2196F3, #1976D2)",
              color: "#FFF",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              fontFamily: "inherit",
              opacity: statusFilter === s.value ? 1 : 0.85,
              transition: "all 0.15s ease",
              boxShadow:
                statusFilter === s.value
                  ? "0 2px 8px rgba(26,111,196,0.4)"
                  : "none",
            }}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* --- Filter Summary + Results Count --- */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
          padding: hasActiveFilters ? "8px 14px" : "4px 0",
          borderRadius: 8,
          background: hasActiveFilters ? "rgba(255,255,255,0.04)" : "transparent",
          border: hasActiveFilters ? "1px solid #444" : "1px solid transparent",
          transition: "all 0.15s ease",
        }}
      >
        <span style={{ fontSize: 12, color: "#94A3B8" }}>
          {hasActiveFilters ? (
            <>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" style={{ verticalAlign: "-1px", marginRight: 6 }}>
                <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <strong style={{ color: "#E2E8F0" }}>{filtered.length}</strong> of{" "}
              <strong style={{ color: "#E2E8F0" }}>{issues.length}</strong> issues match
            </>
          ) : (
            <>
              <strong style={{ color: "#E2E8F0" }}>{issues.length}</strong> issues
            </>
          )}
        </span>
        {hasActiveFilters && (
          <button
            onClick={clearAllFilters}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "4px 12px",
              borderRadius: 6,
              border: "1px solid rgba(239,68,68,0.3)",
              background: "rgba(239,68,68,0.1)",
              color: "#FCA5A5",
              fontSize: 11,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "inherit",
              transition: "all 0.15s ease",
            }}
          >
            <svg width="10" height="10" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
            Clear filters
          </button>
        )}
      </div>

      {/* --- Table --- */}
      <Card style={{ padding: 0, overflow: "hidden", background: "#2D2D2D", border: "1px solid #444" }}>
        <div style={{ overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 13,
            }}
          >
            <thead>
              {/* Column labels */}
              <tr
                style={{
                  background: "#383838",
                  borderBottom: "1px solid #4A4A4A",
                }}
              >
                {columns.map((col) => (
                  <th
                    key={col.key}
                    style={{
                      padding: "10px 14px 4px",
                      textAlign: "left",
                      fontWeight: 700,
                      fontSize: 11,
                      color: T.red,
                      textTransform: "uppercase",
                      letterSpacing: 0.5,
                      width: col.w,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
              {/* Inline filter row */}
              <tr style={{ background: "#383838", borderBottom: "2px solid #4A4A4A" }}>
                {/* ID - no filter */}
                <th style={filterCellStyle} />
                {/* Customer dropdown */}
                <th style={filterCellStyle}>
                  <select
                    value={custFilter}
                    onChange={(e) => setCustFilter(e.target.value)}
                    style={filterSelectStyle}
                  >
                    <option value="All">All</option>
                    {uniqueCustomers.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </th>
                {/* Subject text filter */}
                <th style={filterCellStyle}>
                  <input
                    type="text"
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    placeholder="Filter..."
                    style={filterInputStyle}
                  />
                </th>
                {/* Status dropdown */}
                <th style={filterCellStyle}>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    style={filterSelectStyle}
                  >
                    <option value="All">All</option>
                    <option value={STATUS_FILTER_OPEN}>Open Issues</option>
                    {uniqueStatuses.map((s) => (
                      <option key={s} value={s}>
                        {s === "Closed" ? "Closed Issues" : s}
                      </option>
                    ))}
                  </select>
                </th>
                {/* Owner text filter */}
                <th style={filterCellStyle}>
                  <input
                    type="text"
                    value={ownerFilter}
                    onChange={(e) => setOwnerFilter(e.target.value)}
                    placeholder="Filter..."
                    style={filterInputStyle}
                  />
                </th>
                {/* Active dropdown */}
                <th style={filterCellStyle}>
                  <select
                    value={activeFilter}
                    onChange={(e) => setActiveFilter(e.target.value)}
                    style={filterSelectStyle}
                  >
                    <option value="All">All</option>
                    <option value="Yes">Yes</option>
                    <option value="No">No</option>
                  </select>
                </th>
                {/* Actions */}
                <th style={{ ...filterCellStyle, textAlign: "left" }}>
                  <button
                    onClick={onCreateIssue}
                    style={{
                      padding: "5px 12px",
                      borderRadius: 6,
                      border: "none",
                      background: "linear-gradient(135deg, #059669, #047857)",
                      color: "#FFF",
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                      fontFamily: "inherit",
                      whiteSpace: "nowrap",
                    }}
                  >
                    + Create New Issue
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {paged.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    style={{
                      padding: 40,
                      textAlign: "center",
                      color: "#94A3B8",
                    }}
                  >
                    No issues match your filters.
                  </td>
                </tr>
              ) : (
                paged.map((issue) => (
                  <tr
                    key={issue["Issue ID"]}
                    style={{
                      borderBottom: "1px solid #444",
                      transition: "background 0.1s",
                    }}
                    onMouseEnter={(e) =>
                      (e.currentTarget.style.background = "#3A3A3A")
                    }
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.background = "transparent")
                    }
                  >
                    <td style={tdStyle}>
                      <span style={{ fontWeight: 700, color: "#FFFFFF" }}>
                        {issue["Issue ID"]}
                      </span>
                    </td>
                    <td style={tdStyle}>{issue.Customer || "-"}</td>
                    <td
                      style={{
                        ...tdStyle,
                        maxWidth: 260,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {issue.Subject || "-"}
                    </td>
                    <td style={tdStyle}>
                      {issue.Status || "-"}
                    </td>
                    <td style={tdStyle}>{issue.Owner || "-"}</td>
                    <td style={tdStyle}>
                      {issue.Activated || "-"}
                    </td>
                    <td style={tdStyle}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          onClick={() => onEditIssue(issue)}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "none",
                            background: "linear-gradient(135deg, #2196F3, #1976D2)",
                            color: "#FFF",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          Edit Issue
                        </button>
                        <button
                          onClick={() => onEditRules(issue)}
                          style={{
                            padding: "5px 12px",
                            borderRadius: 6,
                            border: "none",
                            background: "linear-gradient(135deg, #9B4DCA, #7B2D8E)",
                            color: "#FFF",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                        >
                          Edit Rule
                        </button>
                        <button
                          onClick={() => handleDeleteIssue(issue)}
                          style={{
                            width: 42,
                            height: 42,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            borderRadius: 12,
                            border: "1px solid #5A5A5A",
                            background: "linear-gradient(180deg, #3B3B3B, #323232)",
                            color: "#FF6B6B",
                            cursor: "pointer",
                            fontFamily: "inherit",
                          }}
                          title="Delete Issue"
                          aria-label="Delete Issue"
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* --- Pagination --- */}
      {totalPages > 1 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            marginTop: 16,
          }}
        >
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            style={{
              ...paginationBtnStyle,
              opacity: page <= 1 ? 0.3 : 1,
              cursor: page <= 1 ? "not-allowed" : "pointer",
            }}
          >
            ‹ Prev
          </button>
          <span style={{ fontSize: 12, color: "#94A3B8", padding: "0 8px" }}>
            {page} / {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            style={{
              ...paginationBtnStyle,
              opacity: page >= totalPages ? 0.3 : 1,
              cursor: page >= totalPages ? "not-allowed" : "pointer",
            }}
          >
            Next ›
          </button>
        </div>
      )}

      {/* --- Delete Confirmation Modal --- */}
      {deleteTarget && (
        <div
          onClick={closeDeleteModal}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.65)",
            backdropFilter: "blur(4px)",
            animation: "fadeIn .15s ease",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#2D2D2D",
              borderRadius: 14,
              border: "1px solid #444",
              boxShadow: "0 20px 60px rgba(0,0,0,0.5)",
              width: 420,
              maxWidth: "90vw",
              padding: "28px 28px 22px",
              animation: "slideUp .2s ease",
            }}
          >
            {/* Warning icon */}
            <div style={{ textAlign: "center", marginBottom: 16 }}>
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: "50%",
                  background: "rgba(220,38,38,0.12)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                    stroke="#DC2626"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>

            {/* Title */}
            <h3
              style={{
                margin: "0 0 8px",
                fontSize: 18,
                fontWeight: 800,
                color: "#FFFFFF",
                textAlign: "center",
              }}
            >
              Delete Issue {deleteTarget["Issue ID"]}?
            </h3>

            {/* Description */}
            <p
              style={{
                margin: "0 0 20px",
                fontSize: 13,
                color: "#94A3B8",
                textAlign: "center",
                lineHeight: 1.5,
              }}
            >
              This will permanently delete{" "}
              <strong style={{ color: "#E2E8F0" }}>
                Issue {deleteTarget["Issue ID"]}
                {deleteTarget.Subject ? ` — ${deleteTarget.Subject}` : ""}
              </strong>{" "}
              and all associated rule logic. This action cannot be undone.
            </p>

            {/* Confirmation checkbox */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 14px",
                borderRadius: 10,
                border: `1px solid ${deleteConfirmed ? "#DC2626" : "#444"}`,
                background: deleteConfirmed
                  ? "rgba(220,38,38,0.08)"
                  : "#353535",
                cursor: "pointer",
                transition: "all 0.15s ease",
                marginBottom: 22,
                userSelect: "none",
              }}
            >
              <div
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  border: `2px solid ${deleteConfirmed ? "#DC2626" : "#666"}`,
                  background: deleteConfirmed ? "#DC2626" : "transparent",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  transition: "all 0.15s ease",
                }}
              >
                {deleteConfirmed && (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                    <path
                      d="M3.5 8.5L6.5 11.5L12.5 4.5"
                      stroke="#FFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </div>
              <input
                type="checkbox"
                checked={deleteConfirmed}
                onChange={(e) => setDeleteConfirmed(e.target.checked)}
                style={{ display: "none" }}
              />
              <span style={{ fontSize: 13, color: "#E2E8F0", fontWeight: 600 }}>
                I confirm I want to delete this issue
              </span>
            </label>

            {/* Action buttons */}
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                onClick={closeDeleteModal}
                disabled={deleting}
                style={{
                  padding: "9px 20px",
                  borderRadius: 8,
                  border: "1px solid #555",
                  background: "#383838",
                  color: "#E2E8F0",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  transition: "all 0.15s ease",
                }}
              >
                Cancel
              </button>
              <button
                onClick={executeDelete}
                disabled={!deleteConfirmed || deleting}
                style={{
                  padding: "9px 20px",
                  borderRadius: 8,
                  border: "none",
                  background:
                    deleteConfirmed && !deleting
                      ? "linear-gradient(135deg, #DC2626, #B91C1C)"
                      : "#444",
                  color:
                    deleteConfirmed && !deleting ? "#FFF" : "#666",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor:
                    deleteConfirmed && !deleting
                      ? "pointer"
                      : "not-allowed",
                  fontFamily: "inherit",
                  transition: "all 0.15s ease",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  boxShadow:
                    deleteConfirmed && !deleting
                      ? "0 2px 10px rgba(220,38,38,0.35)"
                      : "none",
                }}
              >
                {deleting ? (
                  <>
                    <Spinner size={14} />
                    Deleting...
                  </>
                ) : (
                  <>
                    <TrashIcon size={14} />
                    Delete Issue
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal animations */}
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0 }
          to   { opacity: 1 }
        }
        @keyframes slideUp {
          from { opacity: 0; transform: translateY(16px) scale(0.97) }
          to   { opacity: 1; transform: translateY(0) scale(1) }
        }
      `}</style>
    </div>
  );
}

const tdStyle = {
  padding: "10px 14px",
  color: "#E2E8F0",
};

const filterCellStyle = {
  padding: "2px 14px 8px",
};

const filterSelectStyle = {
  width: "100%",
  padding: "4px 6px",
  borderRadius: 6,
  border: "1px solid #4A4A4A",
  fontSize: 11,
  fontFamily: "inherit",
  color: "#E2E8F0",
  background: "#2D2D2D",
  outline: "none",
  cursor: "pointer",
};

const filterInputStyle = {
  width: "100%",
  padding: "4px 6px",
  borderRadius: 6,
  border: "1px solid #4A4A4A",
  fontSize: 11,
  fontFamily: "inherit",
  color: "#E2E8F0",
  background: "#2D2D2D",
  outline: "none",
};

const paginationBtnStyle = {
  minWidth: 32,
  height: 32,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  borderRadius: 6,
  border: "1px solid #444",
  background: "#2D2D2D",
  color: "#E2E8F0",
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "inherit",
  padding: "0 8px",
  transition: "all 0.12s ease",
};

