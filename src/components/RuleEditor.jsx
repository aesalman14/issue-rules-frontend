import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { api } from "../api";
import { T } from "../theme";
import { Spinner, ConfirmDialog } from "./UI";

/* Operand mapping: DB value  display label */
const OPERAND_OPTIONS = [
  { db: "=",           label: "Equals" },
  { db: "<>",          label: "Not Equals" },
  { db: "LIKE",        label: "Contains (*)" },
  { db: ">",           label: "Greater Than" },
  { db: "<",           label: "Less Than" },
  { db: ">=",          label: "Greater or Equal" },
  { db: "<=",          label: "Less or Equal" },
  { db: "BETWEEN",     label: "Between" },
  { db: "IN",          label: "In" },
  { db: "IS NULL",     label: "Is Null" },
  { db: "IS NOT NULL", label: "Is Not Null" },
];

const EMPTY_RULE = {
  p1: "",
  col: "",
  operand: "",
  val: "",
  p2: "",
  and_or: "And",
};

function normalizeRuleConnectors(ruleList) {
  const list = Array.isArray(ruleList) ? ruleList : [];
  return list.map((rule, idx) => {
    const raw = String(rule?.and_or || "").trim();
    const normalizedConnector = /^or$/i.test(raw) ? "Or" : "And";
    return {
      ...rule,
      and_or: idx === list.length - 1 ? "" : normalizedConnector,
    };
  });
}

const COLUMN_ALIASES = {
  Application: "Datalink",
  "Dealer Comment Category": "Claim Category",
};

const DOMO_SYNC_DATASET_NAME = "Issue Rules Domo Sync";

function toBackendColumnName(col) {
  const value = String(col || "").trim();
  if (value === "Datalink") return "Application";
  if (value === "Claim Category") return "Dealer Comment Category";
  return value;
}

function toDisplayColumnName(col) {
  const value = String(col || "").trim();
  return COLUMN_ALIASES[value] || value;
}

function pickFirstPresentValue(source, keys) {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return value;
    }
  }
  return null;
}

function pickFirstNumber(source, keys) {
  const value = pickFirstPresentValue(source, keys);
  if (value === null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function pluralize(count, noun) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function buildActivationSuccessMessage(result, issueId) {
  const taggedCount = pickFirstNumber(result, [
    "taggedClaims",
    "tagged_claims",
    "taggedCount",
    "tagged_count",
    "updatedClaims",
    "updated_claims",
  ]);
  const skippedCount = pickFirstNumber(result, [
    "skippedClaims",
    "skipped_claims",
    "skippedExistingIssueIdClaims",
    "skipped_existing_issue_id_claims",
    "existingIssueIdClaimsSkipped",
    "existing_issue_id_claims_skipped",
  ]);
  const syncedCount = pickFirstNumber(result, [
    "domoSyncRows",
    "domo_sync_rows",
    "domoRows",
    "domo_rows",
    "trimmedClaimsCount",
    "trimmed_claims_count",
  ]);
  const datasetName =
    pickFirstPresentValue(result, [
      "domoDatasetName",
      "domo_dataset_name",
      "datasetName",
      "dataset_name",
    ]) || DOMO_SYNC_DATASET_NAME;

  const messages = ["Issue activated."];

  if (taggedCount !== null) {
    messages.push(
      `${pluralize(taggedCount, "claim")} ${taggedCount === 1 ? "was" : "were"} tagged with Issue ID ${issueId}.`
    );
  } else {
    messages.push(`Matching claims with an empty or null Issue ID were tagged with Issue ID ${issueId}.`);
  }

  if (skippedCount !== null) {
    messages.push(
      `${pluralize(skippedCount, "claim")} with an existing Issue ID ${skippedCount === 1 ? "was" : "were"} skipped.`
    );
  } else {
    messages.push("Claims that already have an Issue ID were not overwritten.");
  }

  if (syncedCount !== null) {
    messages.push(
      `${pluralize(syncedCount, "trimmed row")} ${syncedCount === 1 ? "was" : "were"} prepared for DOMO dataset ${datasetName}.`
    );
  } else {
    messages.push(`The trimmed claims table is ready to sync to DOMO dataset ${datasetName}.`);
  }

  return messages.join(" ");
}

const VALUELESS_OPERANDS = new Set(["IS NULL", "IS NOT NULL"]);
const VALUE_DROPDOWN_OPERANDS = new Set(["=", "<>", "LIKE"]);
const columnValueCache = new Map();

function normalizeOperand(op) {
  return String(op || "").trim().toUpperCase();
}

function shouldUseValueDropdown(col, operand) {
  const normalizedOperand = normalizeOperand(operand);
  if (!col || VALUELESS_OPERANDS.has(normalizedOperand)) return false;
  return VALUE_DROPDOWN_OPERANDS.has(normalizedOperand);
}

function formatValueForOperand(raw, operand) {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (normalizeOperand(operand) !== "LIKE") return text;
  const inner = text.replace(/^\*+|\*+$/g, "").trim();
  return inner ? `*${inner}*` : "";
}

function countChars(text, ch) {
  return Array.from(String(text || "")).filter((c) => c === ch).length;
}

function validateRuleSet(rules, allowedColumns) {
  const errors = [];
  const warnings = [];
  const allowed = new Set((allowedColumns || []).map((c) => String(c).toLowerCase()));
  let depth = 0;

  for (let i = 0; i < rules.length; i += 1) {
    const row = rules[i] || {};
    const rowNum = i + 1;
    const col = toBackendColumnName(row.col);
    const operandRaw = String(row.operand || "").trim();
    const operand = normalizeOperand(operandRaw);
    const val = String(row.val || "").trim();
    const p1 = String(row.p1 || "").trim();
    const p2 = String(row.p2 || "").trim();
    const andOr = String(row.and_or || "").trim();

    if (!col) errors.push(`Row ${rowNum}: Column is required.`);
    if (!operandRaw) errors.push(`Row ${rowNum}: Operand is required.`);
    if (col && allowed.size > 0 && !allowed.has(col.toLowerCase())) {
      errors.push(`Row ${rowNum}: Unknown column "${toDisplayColumnName(col)}".`);
    }

    if (operand === "BETWEEN") {
      const parts = val.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length !== 2) {
        errors.push(`Row ${rowNum}: Between requires "low,high".`);
      }
    } else if (operand === "IN") {
      const parts = val.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length === 0) {
        errors.push(`Row ${rowNum}: In requires comma-separated values.`);
      }
    } else if (VALUELESS_OPERANDS.has(operand)) {
      if (val) warnings.push(`Row ${rowNum}: Value is ignored for ${operandRaw}.`);
    } else if (operandRaw && !val) {
      errors.push(`Row ${rowNum}: Value is required for ${operandRaw}.`);
    }

    if (i < rules.length - 1) {
      if (andOr && !/^(And|Or)$/i.test(andOr)) {
        errors.push(`Row ${rowNum}: And/Or must be "And" or "Or".`);
      }
    } else if (andOr) {
      warnings.push(`Row ${rowNum}: Last row And/Or is ignored.`);
    }

    depth += countChars(p1, "(");
    depth -= countChars(p1, ")");
    if (depth < 0) {
      errors.push(`Row ${rowNum}: Closing parenthesis before opening.`);
      depth = 0;
    }
    depth += countChars(p2, "(");
    depth -= countChars(p2, ")");
    if (depth < 0) {
      errors.push(`Row ${rowNum}: Closing parenthesis before opening.`);
      depth = 0;
    }
  }

  if (depth !== 0) {
    errors.push("Parentheses are unbalanced across rule rows.");
  }
  return { valid: errors.length === 0, errors, warnings };
}

function buildRowValidationMap(errors, warnings) {
  const map = new Map();
  const add = (kind, text) => {
    const match = /^Row\s+(\d+):\s*(.+)$/.exec(String(text || "").trim());
    if (!match) return;
    const rowIdx = Number(match[1]) - 1;
    if (rowIdx < 0) return;
    const msg = match[2];
    if (!map.has(rowIdx)) map.set(rowIdx, { errors: [], warnings: [] });
    map.get(rowIdx)[kind].push(msg);
  };

  (errors || []).forEach((m) => add("errors", m));
  (warnings || []).forEach((m) => add("warnings", m));
  return map;
}

function getFixHint(message) {
  const m = String(message || "");
  if (m.includes("Column is required")) return "Select a column.";
  if (m.includes("Operand is required")) return "Select an operand.";
  if (m.includes("Unknown column")) return "Pick a column from the dropdown list.";
  if (m.includes("Between requires")) return "Enter two values like low,high.";
  if (m.includes("In requires")) return "Enter one or more comma-separated values.";
  if (m.includes("Value is required")) return "Provide a value or change operand.";
  if (m.includes("And/Or must be")) return "Choose And or Or.";
  if (m.includes("Last row And/Or is ignored")) return "Leave And/Or empty on the last row.";
  if (m.includes("Closing parenthesis before opening")) return "Remove extra closing parenthesis.";
  if (m.includes("Parentheses are unbalanced")) return "Balance opening and closing parentheses.";
  return "";
}

/*  Dark-theme colours (matching IssueList)  */
const DK = {
  cardBg:    "#2D2D2D",
  headerBg:  "#383838",
  rowBg:     "#2D2D2D",
  rowAlt:    "#333333",
  rowHover:  "#3A3A3A",
  border:    "#444",
  borderHd:  "#4A4A4A",
  text:      "#E2E8F0",
  dim:       "#A0AEC0",
  inputBg:   "#3A3A3A",
  inputBdr:  "#555",
};

function ChevronIcon({ direction = "down", size = 14 }) {
  const rotations = {
    down: "0deg",
    up: "180deg",
    left: "90deg",
    right: "-90deg",
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      style={{ display: "block", transform: `rotate(${rotations[direction] || "0deg"})` }}
      aria-hidden="true"
    >
      <path
        d="M4.5 6.5L8 10L11.5 6.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CopyIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="6" y="5" width="7" height="8" rx="1.4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 5V4a1.4 1.4 0 0 0-1.4-1.4H4.4A1.4 1.4 0 0 0 3 4v6.2A1.8 1.8 0 0 0 4.8 12H6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function TrashIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3 4.5H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6 4.5V3.5C6 2.95 6.45 2.5 7 2.5H9C9.55 2.5 10 2.95 10 3.5V4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M4.5 4.5L5.1 12.3C5.17 13.18 5.9 13.85 6.79 13.85H9.21C10.1 13.85 10.83 13.18 10.9 12.3L11.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6.9 7.1V11.3M9.1 7.1V11.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/*  Standalone Commodity Dropdown  */
function CommodityDropdown({ options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const selected = options.find((o) => String(o.value) === String(value));
  const selectedText =
    selected?.selected_label ||
    selected?.product_description ||
    (selected?.label ? String(selected.label).split("|")[0].trim() : "");
  const displayText = selectedText || value || "Select";

  const query = search.trim().toLowerCase();
  const filtered = options.filter((o) => {
    if (!query) return true;
    return [
      o.label,
      o.selected_label,
      o.product_description,
      o.value,
    ].some((v) => String(v || "").toLowerCase().includes(query));
  });

  return (
    <div ref={ref} style={{ position: "relative", minWidth: 160 }}>
      <button
        type="button"
        onClick={() => { setOpen((o) => !o); setSearch(""); }}
        style={{
          ...darkSelectStyle,
          width: "100%",
          textAlign: "left",
          fontWeight: 600,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {displayText}
        </span>
        <span style={{ color: DK.dim, display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
          <ChevronIcon direction={open ? "up" : "down"} />
        </span>
      </button>

      {open && (
        <div style={{
          position: "absolute",
          top: "calc(100% + 2px)",
          left: 0,
          width: 460,
          maxWidth: "min(460px, 80vw)",
          background: "#2a2a2a",
          border: "1px solid #666",
          borderRadius: 6,
          zIndex: 9999,
          boxShadow: "0 12px 32px rgba(0,0,0,0.7)",
        }}>
          <div style={{ padding: 6 }}>
            <input
              autoFocus
              type="text"
              placeholder="Search commodities"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: "100%",
                padding: "6px 10px",
                borderRadius: 4,
                border: "1px solid #666",
                fontSize: 12,
                color: "#E2E8F0",
                background: "#383838",
                outline: "none",
                fontFamily: "inherit",
              }}
            />
          </div>
          <div style={{ maxHeight: 240, overflowY: "auto" }}>
            {filtered.length === 0 ? (
              <div style={{ padding: 12, color: "#888", fontSize: 12, textAlign: "center" }}>
                {options.length === 0 ? "Loading" : "No matches"}
              </div>
            ) : (
              filtered.map((opt) => (
                <div
                  key={opt.value}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  style={{
                    padding: "8px 12px",
                    fontSize: 12,
                    color: "#E2E8F0",
                    cursor: "pointer",
                    background: String(opt.value) === String(value) ? "#505050" : "transparent",
                    borderBottom: "1px solid #3a3a3a",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "#505050"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = String(opt.value) === String(value) ? "#505050" : "transparent"; }}
                >
                  {opt.label}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ColumnDropdown({ options, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  const normalizedOptions = useMemo(() => {
    const list = Array.from(new Set((options || []).map((o) => String(o || "").trim()).filter(Boolean)));
    return list.sort((a, b) => toDisplayColumnName(a).localeCompare(toDisplayColumnName(b)));
  }, [options]);

  const selectedText = value ? toDisplayColumnName(value) : "";
  const displayText = selectedText || "Select...";
  const query = search.trim().toLowerCase();
  const filtered = normalizedOptions.filter((col) => {
    if (!query) return true;
    const backend = String(col || "").toLowerCase();
    const display = toDisplayColumnName(col).toLowerCase();
    return backend.includes(query) || display.includes(query);
  });

  return (
    <div ref={ref} style={{ position: "relative", minWidth: 220 }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              const rect = buttonRef.current?.getBoundingClientRect();
              if (rect) {
                const panelHeight = 280;
                const spaceBelow = window.innerHeight - rect.bottom;
                const spaceAbove = rect.top;
                setOpenUpward(spaceBelow < panelHeight && spaceAbove > spaceBelow);
              } else {
                setOpenUpward(false);
              }
              setSearch("");
            }
            return next;
          });
        }}
        style={{
          ...darkSelectStyle,
          textAlign: "left",
          fontWeight: 600,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {displayText}
        </span>
        <span style={{ color: DK.dim, display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
          <ChevronIcon direction={open ? "up" : "down"} />
        </span>
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: openUpward ? "auto" : "calc(100% + 8px)",
            bottom: openUpward ? "calc(100% + 8px)" : "auto",
            left: 0,
            width: 420,
            maxWidth: "min(420px, 72vw)",
            background: "#2a2a2a",
            border: "1px solid #666",
            borderRadius: 6,
            zIndex: 9999,
            boxShadow: "0 12px 32px rgba(0,0,0,0.7)",
          }}
        >
          <div style={{ padding: 6 }}>
            <input
              ref={inputRef}
              type="text"
              placeholder="Type to filter columns..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filtered.length > 0) {
                  e.preventDefault();
                  onChange(filtered[0]);
                  setOpen(false);
                }
              }}
              style={{
                width: "100%",
                padding: "6px 10px",
                borderRadius: 4,
                border: "1px solid #666",
                fontSize: 12,
                color: "#E2E8F0",
                background: "#383838",
                outline: "none",
                fontFamily: "inherit",
              }}
            />
          </div>
          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            {filtered.length === 0 ? (
              <div style={{ padding: 12, color: "#888", fontSize: 12, textAlign: "center" }}>
                No matching columns
              </div>
            ) : (
              filtered.map((col) => (
                <div
                  key={col}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(col);
                    setOpen(false);
                  }}
                  style={{
                    padding: "8px 12px",
                    fontSize: 12,
                    color: "#E2E8F0",
                    cursor: "pointer",
                    background: String(col) === String(value) ? "#505050" : "transparent",
                    borderBottom: "1px solid #3a3a3a",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "#505050";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = String(col) === String(value) ? "#505050" : "transparent";
                  }}
                >
                  {toDisplayColumnName(col)}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ValueDropdown({ column, operand, value, onChange, placeholder = "value" }) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const inputRef = useRef(null);
  const requestIdRef = useRef(0);
  const backendColumn = toBackendColumnName(column);

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  useEffect(() => {
    if (!open || !backendColumn) return;
    const cleanedSearch = String(search || "").replace(/\*/g, "").trim();
    const cacheKey = `${backendColumn}::${cleanedSearch.toLowerCase()}`;
    const cached = columnValueCache.get(cacheKey);
    if (cached) {
      setOptions(cached);
      setLoadError("");
      setLoading(false);
      return;
    }

    let cancelled = false;
    const reqId = ++requestIdRef.current;
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const data = await api.getColumnValues(backendColumn, cleanedSearch);
        if (cancelled || reqId !== requestIdRef.current) return;
        const normalized = Array.from(
          new Set((data || []).map((v) => String(v || "").trim()).filter(Boolean))
        );
        columnValueCache.set(cacheKey, normalized);
        setOptions(normalized);
        setLoadError("");
      } catch (err) {
        if (cancelled || reqId !== requestIdRef.current) return;
        setOptions([]);
        setLoadError(err?.message || "Could not load values");
      } finally {
        if (!cancelled && reqId === requestIdRef.current) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, backendColumn, search]);

  const filtered = useMemo(() => {
    const q = String(search || "").toLowerCase().trim();
    const base = Array.isArray(options) ? options : [];
    if (!q) return base;
    return base.filter((opt) => String(opt || "").toLowerCase().includes(q));
  }, [options, search]);

  const displayValue = String(value || "").trim() || placeholder;
  const typedValue = String(search || "").trim();
  const hasExactTyped = filtered.some((opt) => String(opt) === typedValue);

  function pick(raw) {
    onChange(formatValueForOperand(raw, operand));
    setOpen(false);
  }

  return (
    <div ref={ref} style={{ position: "relative", minWidth: 180 }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) {
              const rect = buttonRef.current?.getBoundingClientRect();
              if (rect) {
                const panelHeight = 320;
                const spaceBelow = window.innerHeight - rect.bottom;
                const spaceAbove = rect.top;
                setOpenUpward(spaceBelow < panelHeight && spaceAbove > spaceBelow);
              } else {
                setOpenUpward(false);
              }
              setSearch("");
            }
            return next;
          });
        }}
        disabled={!backendColumn}
        style={{
          ...darkSelectStyle,
          textAlign: "left",
          fontWeight: 600,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          opacity: backendColumn ? 1 : 0.5,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {displayValue}
        </span>
        <span style={{ color: DK.dim, display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
          <ChevronIcon direction={open ? "up" : "down"} />
        </span>
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: openUpward ? "auto" : "calc(100% + 8px)",
            bottom: openUpward ? "calc(100% + 8px)" : "auto",
            left: 0,
            width: 360,
            maxWidth: "min(360px, 68vw)",
            background: "#2a2a2a",
            border: "1px solid #666",
            borderRadius: 6,
            zIndex: 10000,
            boxShadow: "0 12px 32px rgba(0,0,0,0.7)",
          }}
        >
          <div style={{ padding: 6, borderBottom: "1px solid #3a3a3a" }}>
            <input
              ref={inputRef}
              type="text"
              placeholder="Type to filter values..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (typedValue) {
                    pick(typedValue);
                  } else if (filtered.length > 0) {
                    pick(filtered[0]);
                  }
                }
              }}
              style={{
                width: "100%",
                padding: "6px 10px",
                borderRadius: 4,
                border: "1px solid #666",
                fontSize: 12,
                color: "#E2E8F0",
                background: "#383838",
                outline: "none",
                fontFamily: "inherit",
              }}
            />
          </div>

          {typedValue && !hasExactTyped && (
            <div
              onMouseDown={(e) => {
                e.preventDefault();
                pick(typedValue);
              }}
              style={{
                padding: "8px 12px",
                fontSize: 12,
                color: "#93C5FD",
                cursor: "pointer",
                borderBottom: "1px solid #3a3a3a",
              }}
            >
              Use "{typedValue}"
            </div>
          )}

          <div style={{ maxHeight: 300, overflowY: "auto" }}>
            {loading ? (
              <div style={{ padding: 12, color: "#888", fontSize: 12, textAlign: "center" }}>
                Loading values...
              </div>
            ) : loadError ? (
              <div style={{ padding: 12, color: "#FCA5A5", fontSize: 12, textAlign: "center" }}>
                {loadError}
              </div>
            ) : filtered.length === 0 ? (
              <div style={{ padding: 12, color: "#888", fontSize: 12, textAlign: "center" }}>
                No matching values
              </div>
            ) : (
              filtered.map((opt) => (
                <div
                  key={opt}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(opt);
                  }}
                  style={{
                    padding: "8px 12px",
                    fontSize: 12,
                    color: "#E2E8F0",
                    cursor: "pointer",
                    background: String(opt) === String(value) ? "#505050" : "transparent",
                    borderBottom: "1px solid #3a3a3a",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "#505050";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = String(opt) === String(value) ? "#505050" : "transparent";
                  }}
                >
                  {opt}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RuleEditor({ issue, onBack, showToast }) {
  const [issueRecord, setIssueRecord] = useState(issue || null);
  const issueId = issueRecord?.["Issue ID"] || issue?.["Issue ID"];
  const [rules, setRules] = useState([]);
  const [hasUnsavedRuleChanges, setHasUnsavedRuleChanges] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  /* preview / activate state */
  const [previewing, setPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [activating, setActivating] = useState(false);
  const [confirmActivate, setConfirmActivate] = useState(false);

  /* SQL code */
  const [sqlCode, setSqlCode] = useState("");
  const [showSql, setShowSql] = useState(false);

  /* dynamic columns from claims_prod */
  const [columns, setColumns] = useState([]);
  const columnOptions = useMemo(() => {
    const all = [
      ...(columns || []).map(toBackendColumnName),
      ...rules.map((r) => toBackendColumnName(r.col)).filter(Boolean),
      "Application",
      "Dealer Comment Category",
    ];
    return Array.from(new Set(all.filter(Boolean)));
  }, [columns, rules]);

  /* commodity options for Product Description dropdown */
  const [commodityOptions, setCommodityOptions] = useState([]);
  const [selectedDnPartId, setSelectedDnPartId] = useState(issue?.["DN Part ID"] || "");
  const [validationErrors, setValidationErrors] = useState([]);
  const [validationWarnings, setValidationWarnings] = useState([]);
  const localValidation = useMemo(
    () => validateRuleSet(rules, columnOptions),
    [rules, columnOptions]
  );
  const rowValidation = useMemo(
    () => buildRowValidationMap(validationErrors, validationWarnings),
    [validationErrors, validationWarnings]
  );
  const hasValidationErrors = validationErrors.length > 0;
  const saveDisabled = saving || hasValidationErrors;
  const previewDisabled = previewing || rules.length === 0 || hasUnsavedRuleChanges || hasValidationErrors;
  const activateDisabled = activating || rules.length === 0 || hasUnsavedRuleChanges || hasValidationErrors;

  useEffect(() => {
    setIssueRecord(issue || null);
    setSelectedDnPartId(issue?.["DN Part ID"] || "");
  }, [issue]);

  useEffect(() => {
    setValidationErrors(localValidation.errors);
    setValidationWarnings(localValidation.warnings);
  }, [localValidation]);

  /*  Load columns + commodities from API  */
  useEffect(() => {
    api.getColumns()
      .then((data) => setColumns(data || []))
      .catch(() => {});
    api.getCommodityOptions()
      .then((data) => setCommodityOptions(data || []))
      .catch(() => {});
  }, []);

  /*  Load rules  */
  useEffect(() => {
    loadRules();
  }, [issueId]);

  async function loadRules() {
    try {
      setLoading(true);
      const data = await api.getRules(issueId);
      const mapped = (data || []).map((r) => ({
        p1: r.P1 || "",
        col: toBackendColumnName(r.Col || ""),
        operand: r.Operand || "",
        val: r.Val || "",
        p2: r.P2 || "",
        and_or: r["And Or"] || "And",
        logic_number: r["Logic Number"],
      }));
      setRules(normalizeRuleConnectors(mapped));
      setHasUnsavedRuleChanges(false);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  /*  Rule manipulation  */
  function addRule() {
    setRules((prev) => normalizeRuleConnectors([...prev, { ...EMPTY_RULE }]));
    setHasUnsavedRuleChanges(true);
  }

  function updateRule(idx, field, value) {
    const normalizedValue =
      field === "col" ? toBackendColumnName(value) : value;
    setRules((prev) =>
      normalizeRuleConnectors(
        prev.map((r, i) => (i === idx ? { ...r, [field]: normalizedValue } : r))
      )
    );
    setHasUnsavedRuleChanges(true);
  }

  function removeRule(idx) {
    setRules((prev) => normalizeRuleConnectors(prev.filter((_, i) => i !== idx)));
    setHasUnsavedRuleChanges(true);
  }

  function moveRule(idx, dir) {
    setRules((prev) => {
      const arr = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= arr.length) return arr;
      [arr[idx], arr[target]] = [arr[target], arr[idx]];
      return normalizeRuleConnectors(arr);
    });
    setHasUnsavedRuleChanges(true);
  }

  function toRulePayload(ruleList) {
    return ruleList.map((r, i) => ({
      logic_number: i + 1,
      p1: r.p1,
      col: r.col,
      operand: r.operand,
      val: r.val,
      p2: r.p2,
      and_or: i < ruleList.length - 1 ? (String(r.and_or || "").trim() || "And") : "",
    }));
  }

  function runValidation({ toastOnSuccess = false, toastOnError = true } = {}) {
    const result = validateRuleSet(rules, columnOptions);
    setValidationErrors(result.errors);
    setValidationWarnings(result.warnings);

    if (!result.valid && toastOnError) {
      showToast(`Logic validation failed (${result.errors.length} issue${result.errors.length === 1 ? "" : "s"})`, "error");
      return result;
    }

    if (toastOnSuccess) {
      if (result.warnings.length > 0) {
        showToast(`Logic valid with ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"}`, "warn");
      } else {
        showToast("Logic validated", "success");
      }
    }
    return result;
  }

  async function runServerValidation({
    ruleList = rules,
    toastOnSuccess = false,
    toastOnError = true,
  } = {}) {
    const local = validateRuleSet(ruleList, columnOptions);
    setValidationErrors(local.errors);
    setValidationWarnings(local.warnings);
    if (!local.valid) {
      if (toastOnError) {
        showToast(`Logic validation failed (${local.errors.length} issue${local.errors.length === 1 ? "" : "s"})`, "error");
      }
      return local;
    }

    try {
      const payload = toRulePayload(ruleList);
      const result = await api.validateRules(issueId, payload);
      setValidationErrors(result.errors || []);
      setValidationWarnings(result.warnings || []);
      if (!result.valid) {
        if (toastOnError) {
          showToast(`Logic validation failed (${(result.errors || []).length} issue${(result.errors || []).length === 1 ? "" : "s"})`, "error");
        }
        return {
          valid: false,
          errors: result.errors || [],
          warnings: result.warnings || [],
        };
      }
      if (toastOnSuccess) {
        if ((result.warnings || []).length > 0) {
          showToast(`Logic valid with ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"}`, "warn");
        } else {
          showToast("Logic validated", "success");
        }
      }
      return {
        valid: true,
        errors: result.errors || [],
        warnings: result.warnings || [],
      };
    } catch (err) {
      const errors = Array.isArray(err.details) && err.details.length > 0
        ? err.details
        : [err.message || "Validation request failed"];
      const warnings = Array.isArray(err.warnings) ? err.warnings : [];
      setValidationErrors(errors);
      setValidationWarnings(warnings);
      if (toastOnError) showToast(errors[0], "error");
      return { valid: false, errors, warnings };
    }
  }

  function autoFixRules() {
    let changes = 0;
    setRules((prev) =>
      normalizeRuleConnectors(prev.map((r, idx) => {
        const next = { ...r };
        const fixedCol = toBackendColumnName(next.col || "");
        if ((next.col || "") !== fixedCol) {
          next.col = fixedCol;
          changes += 1;
        }
        for (const field of ["p1", "p2", "val"]) {
          const trimmed = String(next[field] || "").trim();
          if ((next[field] || "") !== trimmed) {
            next[field] = trimmed;
            changes += 1;
          }
        }
        const operand = normalizeOperand(next.operand);
        if (VALUELESS_OPERANDS.has(operand) && next.val) {
          next.val = "";
          changes += 1;
        }
        if (idx === prev.length - 1 && next.and_or) {
          next.and_or = "";
          changes += 1;
        }
        if (idx < prev.length - 1 && !next.and_or) {
          next.and_or = "And";
          changes += 1;
        }
        return next;
      }))
    );

    setTimeout(() => {
      if (changes > 0) setHasUnsavedRuleChanges(true);
      const result = runValidation();
      if (changes === 0) {
        showToast("No auto-fix changes were needed", result.valid ? "success" : "warn");
      } else {
        showToast(
          `Auto-fix applied (${changes} change${changes === 1 ? "" : "s"})`,
          result.valid ? "success" : "warn"
        );
      }
    }, 0);
  }

  function requestActivate() {
    if (hasUnsavedRuleChanges) {
      showToast("Save rules before activation", "warn");
      return;
    }
    runServerValidation().then((result) => {
      if (!result.valid) return;
      setConfirmActivate(true);
    });
  }

  /*  Save  */
  async function handleSave() {
    const result = await runServerValidation();
    if (!result.valid) return;

    try {
      setSaving(true);
      const payload = toRulePayload(rules);
      await api.saveRules(issueId, payload);
      showToast("Rules saved", "success");
      setHasUnsavedRuleChanges(false);
      await loadRules();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  /*  Preview  */
  async function handlePreview() {
    if (hasUnsavedRuleChanges) {
      showToast("Save rules before preview", "warn");
      return;
    }
    const result = await runServerValidation();
    if (!result.valid) return;

    try {
      setPreviewing(true);
      setPreviewData(null);
      const data = await api.preview(issueId, 500);
      setPreviewData(data);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setPreviewing(false);
    }
  }

  /*  Activate  */
  async function handleActivate() {
    const validation = await runServerValidation();
    if (!validation.valid) {
      setConfirmActivate(false);
      return;
    }
    try {
      setActivating(true);
      setConfirmActivate(false);
      const result = await api.activate(issueId);
      setIssueRecord((prev) => ({
        ...(prev || issue || {}),
        Activated: "Yes",
      }));
      showToast(buildActivationSuccessMessage(result, issueId), "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setActivating(false);
    }
  }

  /*  SQL Code  */
  async function handleGetSql() {
    const result = await runServerValidation();
    if (!result.valid) return;

    try {
      const dnPartId = selectedDnPartId || issueRecord?.["DN Part ID"] || issue?.["DN Part ID"] || "";
      if (!dnPartId) {
        showToast("Select a Product Description before generating SQL", "warn");
        return;
      }

      const payload = toRulePayload(rules).map(({ logic_number, ...rest }) => rest);

      const data = await api.getSqlCodeAdHoc({
        dn_part_id: dnPartId,
        customer: issueRecord?.Customer || issue?.Customer || "",
        rules: payload,
      });
      setSqlCode(data.sql_code || "No SQL generated");
      setShowSql(true);
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  if (loading) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 400, gap: 12 }}>
        <Spinner size={24} />
        <span style={{ color: DK.dim, fontSize: 14 }}>Loading rules</span>
      </div>
    );
  }

  const previewRows = previewData?.rows || [];
  const previewCols = previewData?.columns ||
    (previewRows.length > 0 ? Object.keys(previewRows[0]) : []);

  return (
    <div style={{
      background: DK.cardBg,
      borderRadius: 10,
      padding: "24px 28px",
      minHeight: "calc(100vh - 80px)",
    }}>
      <ConfirmDialog
        open={confirmActivate}
        title="Activate Issue"
        message={(
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div>
              This will run the rule logic against the claims database and tag matching claims with Issue ID {issueId}.
            </div>
            <div>
              Only claims where Issue ID is empty or null will be updated. Claims that already have an Issue ID will be skipped and left unchanged.
            </div>
            <div>
              After tagging, the app will push the trimmed claims table to the DOMO dataset <strong>{DOMO_SYNC_DATASET_NAME}</strong>.
            </div>
          </div>
        )}
        onConfirm={handleActivate}
        onCancel={() => setConfirmActivate(false)}
      />

      {/*  Header  */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <button onClick={onBack} style={backBtnStyle}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <ChevronIcon direction="left" size={15} />
            <span>Back</span>
          </span>
        </button>
      </div>

      {/*  Issue Summary Table (single-row, dark theme)  */}
      <div style={{
        background: DK.cardBg,
        border: `1px solid ${DK.border}`,
        borderRadius: 8,
        overflow: "visible",
        marginBottom: 20,
      }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: DK.headerBg, borderBottom: `2px solid ${DK.borderHd}` }}>
              {["Issue ID", "Subject", "Customer", "Product Description", "Active"].map((h) => (
                <th key={h} style={summaryThStyle}>{h}</th>
              ))}
              <th style={{ ...summaryThStyle, textAlign: "center" }} />
            </tr>
          </thead>
          <tbody>
            <tr style={{ borderBottom: `1px solid ${DK.border}` }}>
              <td style={summaryTdStyle}>{issueId}</td>
              <td style={summaryTdStyle}>{issueRecord?.Subject || issue?.Subject || "-"}</td>
              <td style={summaryTdStyle}>
                <span style={{
                  background: "#4A4A4A", color: DK.text,
                  padding: "3px 10px", borderRadius: 4, fontSize: 12, fontWeight: 600,
                }}>{issueRecord?.Customer || issue?.Customer || "-"}</span>
              </td>
              <td style={{ ...summaryTdStyle, position: "relative" }}>
                <CommodityDropdown
                  options={commodityOptions}
                  value={selectedDnPartId}
                  onChange={(val) => {
                    setSelectedDnPartId(val);
                    api.updateIssue(issueId, { dn_part_id: val })
                      .then(() => {
                        setIssueRecord((prev) => ({
                          ...(prev || issue || {}),
                          "DN Part ID": val,
                        }));
                        showToast("Product Description updated", "success");
                      })
                      .catch((err) => showToast(err.message, "error"));
                  }}
                />
              </td>
              <td style={summaryTdStyle}>
                <span style={{
                  background: (issueRecord?.Activated || issue?.Activated) === "Yes" ? "#065F46" : "#4A4A4A",
                  color: (issueRecord?.Activated || issue?.Activated) === "Yes" ? "#6EE7B7" : DK.text,
                  padding: "3px 10px", borderRadius: 4, fontSize: 12, fontWeight: 600,
                }}>{issueRecord?.Activated || issue?.Activated || "No"}</span>
              </td>
              <td style={{ ...summaryTdStyle, textAlign: "center" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "center" }}>
                  <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                    <button
                      onClick={handlePreview}
                    disabled={previewDisabled}
                    style={{
                      ...actionBtnStyle,
                      background: "linear-gradient(135deg, #06B6D4, #0891B2)",
                      opacity: previewDisabled ? 0.5 : 1,
                    }}
                  >
                    Preview Filter Data
                  </button>
                    <button
                      onClick={requestActivate}
                    disabled={activateDisabled}
                    style={{
                      ...actionBtnStyle,
                      background: "linear-gradient(135deg, #10B981, #059669)",
                      opacity: activateDisabled ? 0.5 : 1,
                    }}
                    >
                    {activating ? "Activating..." : "Activate Rule"}
                  </button>
                  </div>
                  {hasUnsavedRuleChanges && (
                    <span style={{ color: "#FCD34D", fontSize: 11, fontWeight: 600 }}>
                      Save rules to enable Preview/Activate
                    </span>
                  )}
                  {hasValidationErrors && (
                    <span style={{ color: "#FCA5A5", fontSize: 11, fontWeight: 600 }}>
                      Resolve validation errors to continue
                    </span>
                  )}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/*  Rule Logic Table  */}
      <div style={{
        background: DK.cardBg,
        border: `1px solid ${DK.border}`,
        borderRadius: 8,
        overflow: "visible",
        marginBottom: 20,
      }}>
        <div style={{ overflow: "visible" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: DK.headerBg, borderBottom: `2px solid ${DK.borderHd}` }}>
                <th style={{ ...ruleThStyle, width: 90 }}>Logic ID</th>
                <th style={{ ...ruleThStyle, width: 72 }}>Rule ID</th>
                <th style={{ ...ruleThStyle, width: 60 }}>Logic #</th>
                <th style={ruleThStyle}>(</th>
                <th style={{ ...ruleThStyle, minWidth: 220 }}>Col</th>
                <th style={{ ...ruleThStyle, minWidth: 130 }}>Operand</th>
                <th style={{ ...ruleThStyle, minWidth: 180 }}>Value</th>
                <th style={ruleThStyle}>)</th>
                <th style={ruleThStyle}>And/Or</th>
                <th style={{ ...ruleThStyle, textAlign: "center" }}>
                  <button onClick={addRule} style={{
                    ...actionBtnStyle,
                    background: "linear-gradient(135deg, #10B981, #059669)",
                    fontSize: 12, padding: "5px 14px",
                  }}>
                    + Add Logic
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {rules.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ padding: 32, textAlign: "center", color: DK.dim, fontSize: 13 }}>
                    No rules yet. Click <strong style={{ color: "#10B981" }}>+ Add Logic</strong> to begin.
                  </td>
                </tr>
              ) : (
                rules.map((rule, idx) => {
                  const rowMeta = rowValidation.get(idx) || { errors: [], warnings: [] };
                  const rowHasError = rowMeta.errors.length > 0;
                  const rowHasWarning = !rowHasError && rowMeta.warnings.length > 0;
                  const rowMessage = rowMeta.errors[0] || rowMeta.warnings[0] || "";
                  const rowHint = getFixHint(rowMessage);
                  return (
                  <tr key={idx} style={{
                    background: idx % 2 === 0 ? DK.rowBg : DK.rowAlt,
                    borderBottom: `1px solid ${DK.border}`,
                    borderLeft: rowHasError
                      ? "3px solid #DC2626"
                      : rowHasWarning
                        ? "3px solid #D97706"
                        : "3px solid transparent",
                  }}>
                    <td style={{ ...ruleTdStyle, width: 90, whiteSpace: "nowrap" }}>
                      <span style={{ color: DK.text, fontWeight: 700 }}>{issueId}-{idx + 1}</span>
                    </td>
                    <td style={{ ...ruleTdStyle, width: 72, whiteSpace: "nowrap" }}>
                      <span style={{ color: DK.text, fontWeight: 600 }}>{issueId}</span>
                    </td>
                    <td style={{ ...ruleTdStyle, width: 60, whiteSpace: "nowrap" }}>
                      <span style={{ color: DK.text, fontWeight: 600 }}>{idx + 1}</span>
                    </td>
                    <td style={ruleTdStyle}>
                      <select value={rule.p1} onChange={(e) => updateRule(idx, "p1", e.target.value)} style={darkMiniSelect}>
                        <option value=""> </option>
                        <option value="(">(</option>
                        <option value="((">((</option>
                      </select>
                    </td>
                    <td style={ruleTdStyle}>
                      <ColumnDropdown
                        options={columnOptions}
                        value={rule.col}
                        onChange={(next) => updateRule(idx, "col", next)}
                      />
                    </td>
                    <td style={ruleTdStyle}>
                      <select value={rule.operand} onChange={(e) => updateRule(idx, "operand", e.target.value)} style={darkSelectStyle}>
                        <option value="">Select</option>
                        {OPERAND_OPTIONS.map((o) => (
                          <option key={o.db} value={o.db}>{o.label}</option>
                        ))}
                      </select>
                    </td>
                    <td style={ruleTdStyle}>
                      {shouldUseValueDropdown(rule.col, rule.operand) ? (
                        <ValueDropdown
                          column={rule.col}
                          operand={rule.operand}
                          value={rule.val}
                          onChange={(next) => updateRule(idx, "val", next)}
                          placeholder="value"
                        />
                      ) : (
                        <input
                          type="text"
                          value={rule.val}
                          onChange={(e) => updateRule(idx, "val", e.target.value)}
                          placeholder={
                            rule.operand === "IS NULL" || rule.operand === "IS NOT NULL" ? "-"
                              : rule.operand === "BETWEEN" ? "low,high"
                              : rule.operand === "IN" ? "a,b,c" : "value"
                          }
                          disabled={rule.operand === "IS NULL" || rule.operand === "IS NOT NULL"}
                          style={{
                            ...darkInputStyle,
                            opacity: rule.operand === "IS NULL" || rule.operand === "IS NOT NULL" ? 0.4 : 1,
                          }}
                        />
                      )}
                    </td>
                    <td style={ruleTdStyle}>
                      <select value={rule.p2} onChange={(e) => updateRule(idx, "p2", e.target.value)} style={darkMiniSelect}>
                        <option value=""> </option>
                        <option value=")">)</option>
                        <option value="))">))</option>
                      </select>
                    </td>
                    <td style={ruleTdStyle}>
                      {idx < rules.length - 1 ? (
                        <select value={rule.and_or} onChange={(e) => updateRule(idx, "and_or", e.target.value)} style={darkMiniSelect}>
                          <option value="And">And</option>
                          <option value="Or">Or</option>
                        </select>
                      ) : (
                        <span style={{ color: DK.dim }}>-</span>
                      )}
                    </td>
                    <td style={ruleTdStyle}>
                      <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>
                        <button
                          onClick={() => moveRule(idx, -1)}
                          disabled={idx === 0}
                          style={{ ...darkIconBtn, opacity: idx === 0 ? 0.35 : 1 }}
                          title="Move up"
                          aria-label="Move row up"
                        >
                          <ChevronIcon direction="up" />
                        </button>
                        <button
                          onClick={() => moveRule(idx, 1)}
                          disabled={idx === rules.length - 1}
                          style={{ ...darkIconBtn, opacity: idx === rules.length - 1 ? 0.35 : 1 }}
                          title="Move down"
                          aria-label="Move row down"
                        >
                          <ChevronIcon direction="down" />
                        </button>
                        <button onClick={() => {
                          const clone = { ...rules[idx] };
                          setRules((prev) =>
                            normalizeRuleConnectors([...prev.slice(0, idx + 1), clone, ...prev.slice(idx + 1)])
                          );
                          setHasUnsavedRuleChanges(true);
                        }} style={{ ...darkIconBtn, color: "#60A5FA" }} title="Duplicate row" aria-label="Duplicate row">
                          <CopyIcon />
                        </button>
                        <button onClick={() => removeRule(idx)} style={{ ...darkIconBtn, color: "#F87171" }} title="Delete row" aria-label="Delete row">
                          <TrashIcon />
                        </button>
                      </div>
                      {rowMessage && (
                        <div style={{
                          marginTop: 6,
                          maxWidth: 220,
                          fontSize: 11,
                          lineHeight: 1.35,
                          color: rowHasError ? "#FCA5A5" : "#FCD34D",
                        }}>
                          {rowMessage}{rowHint ? ` Fix: ${rowHint}` : ""}
                        </div>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/*  Action Bar  */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 20 }}>
        <button onClick={() => runServerValidation({ toastOnSuccess: true })} style={{
          ...actionBtnStyle,
          background: "linear-gradient(135deg, #F59E0B, #D97706)",
        }}>
          Validate Logic
        </button>
        <button onClick={autoFixRules} style={{
          ...actionBtnStyle,
          background: "linear-gradient(135deg, #6B7280, #4B5563)",
        }}>
          Auto-Fix (Safe)
        </button>
        <button onClick={handleSave} disabled={saveDisabled} style={{
          ...actionBtnStyle,
          background: "linear-gradient(135deg, #3B82F6, #2563EB)",
          opacity: saveDisabled ? 0.5 : 1,
        }}>
          {saving ? "Saving..." : "Save Rules"}
        </button>
        <button onClick={handleGetSql} style={{
          ...actionBtnStyle,
          background: "linear-gradient(135deg, #8B5CF6, #7C3AED)",
        }}>
          View SQL
        </button>
      </div>
      {(validationErrors.length > 0 || validationWarnings.length > 0) && (
        <div style={{
          background: "#2A2A2A",
          border: `1px solid ${validationErrors.length > 0 ? "#7F1D1D" : "#3F3F46"}`,
          borderRadius: 8,
          padding: "10px 14px",
          marginBottom: 20,
        }}>
          {validationErrors.length > 0 && (
            <div style={{ marginBottom: validationWarnings.length > 0 ? 8 : 0 }}>
              <div style={{ color: "#FCA5A5", fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
                Validation Errors
              </div>
              <div style={{ color: "#FECACA", fontSize: 12, lineHeight: 1.45 }}>
                {validationErrors.join(" ")}
              </div>
            </div>
          )}
          {validationWarnings.length > 0 && (
            <div>
              <div style={{ color: "#FCD34D", fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
                Warnings
              </div>
              <div style={{ color: "#FDE68A", fontSize: 12, lineHeight: 1.45 }}>
                {validationWarnings.join(" ")}
              </div>
            </div>
          )}
        </div>
      )}


      {/*  SQL Code  */}
      {showSql && (
        <div style={{
          background: DK.cardBg, border: `1px solid ${DK.border}`,
          borderRadius: 8, marginBottom: 20, overflow: "hidden",
        }}>
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            padding: "10px 16px", background: DK.headerBg, borderBottom: `1px solid ${DK.border}`,
          }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: T.red }}>Generated SQL</span>
            <button onClick={() => {
              navigator.clipboard.writeText(sqlCode);
              showToast("SQL copied to clipboard");
            }} style={{ ...actionBtnStyle, fontSize: 11, padding: "3px 10px", background: "#4A4A4A" }}>
              Copy
            </button>
          </div>
          <pre style={{
            color: DK.text, padding: 16, fontSize: 12, lineHeight: 1.6,
            overflow: "auto", maxHeight: 300, whiteSpace: "pre-wrap",
            wordBreak: "break-word", margin: 0,
          }}>
            {sqlCode}
          </pre>
        </div>
      )}

      {/*  Preview Results Table  */}
      {previewData && (
        <div style={{
          background: DK.cardBg, border: `1px solid ${DK.border}`,
          borderRadius: 8, overflow: "hidden",
        }}>
          <div style={{
            padding: "10px 16px", borderBottom: `1px solid ${DK.border}`,
            background: DK.headerBg, display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: T.red }}>Preview Results</span>
            <span style={{
              background: "#065F46", color: "#6EE7B7",
              padding: "2px 10px", borderRadius: 10, fontSize: 11, fontWeight: 700,
            }}>
              {previewData.preview_count ?? previewRows.length} claim{(previewData.preview_count ?? previewRows.length) !== 1 ? "s" : ""}
              {previewData.total_count > previewRows.length
                ? ` (of ${previewData.total_count} total)` : ""}
            </span>
          </div>
          {previewRows.length === 0 ? (
            <div style={{ padding: 32, textAlign: "center", color: DK.dim, fontSize: 13 }}>
              No claims matched this rule logic.
            </div>
          ) : (
            <div style={{ overflow: "auto", maxHeight: 480 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
                <thead>
                  <tr style={{ background: DK.headerBg, position: "sticky", top: 0, zIndex: 2 }}>
                    {previewCols.map((col) => (
                      <th key={col} style={{
                        padding: "8px 10px", textAlign: "left", fontWeight: 700,
                        fontSize: 10, color: T.red, textTransform: "uppercase",
                        letterSpacing: 0.4, borderBottom: `2px solid ${DK.borderHd}`,
                        whiteSpace: "nowrap", background: DK.headerBg,
                      }}>
                        {toDisplayColumnName(col)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, i) => (
                    <tr key={i} style={{
                      borderBottom: `1px solid ${DK.border}`,
                      background: i % 2 === 0 ? DK.rowBg : DK.rowAlt,
                    }}>
                      {previewCols.map((col) => (
                        <td key={col} style={{
                          padding: "6px 10px", whiteSpace: "nowrap",
                          maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", color: DK.text,
                        }}>
                          {row[col] ?? "-"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/*  Styles  */

const backBtnStyle = {
  display: "inline-flex",
  alignItems: "center",
  background: "none",
  border: `1px solid ${DK.border}`,
  color: DK.text,
  padding: "6px 14px",
  borderRadius: 6,
  cursor: "pointer",
  fontSize: 13,
  fontFamily: "inherit",
};

const summaryThStyle = {
  padding: "10px 14px",
  textAlign: "left",
  fontWeight: 700,
  fontSize: 11,
  color: T.red,
  textTransform: "uppercase",
  letterSpacing: 0.5,
  fontStyle: "italic",
  whiteSpace: "nowrap",
};

const summaryTdStyle = {
  padding: "10px 14px",
  color: DK.text,
  fontSize: 13,
  verticalAlign: "middle",
};

const ruleThStyle = {
  padding: "10px 10px",
  textAlign: "left",
  fontWeight: 700,
  fontSize: 11,
  color: T.red,
  textTransform: "uppercase",
  letterSpacing: 0.5,
  fontStyle: "italic",
  whiteSpace: "nowrap",
};

const ruleTdStyle = {
  padding: "6px 8px",
  verticalAlign: "middle",
  color: DK.text,
};

const actionBtnStyle = {
  border: "none",
  color: "#fff",
  padding: "7px 18px",
  borderRadius: 6,
  cursor: "pointer",
  fontSize: 13,
  fontWeight: 600,
  fontFamily: "inherit",
  whiteSpace: "nowrap",
};

const darkSelectStyle = {
  width: "100%",
  padding: "5px 8px",
  borderRadius: 4,
  border: `1px solid ${DK.inputBdr}`,
  fontSize: 12,
  fontFamily: "inherit",
  color: DK.text,
  background: DK.inputBg,
  outline: "none",
  cursor: "pointer",
};

const darkMiniSelect = {
  padding: "5px 6px",
  borderRadius: 4,
  border: `1px solid ${DK.inputBdr}`,
  fontSize: 12,
  fontFamily: "inherit",
  color: DK.text,
  background: DK.inputBg,
  outline: "none",
  cursor: "pointer",
};

const darkInputStyle = {
  width: "100%",
  padding: "5px 8px",
  borderRadius: 4,
  border: `1px solid ${DK.inputBdr}`,
  fontSize: 12,
  fontFamily: "inherit",
  color: DK.text,
  background: DK.inputBg,
  outline: "none",
};

const darkIconBtn = {
  width: 26,
  height: 26,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  background: "#3A3A3A",
  border: `1px solid ${DK.inputBdr}`,
  cursor: "pointer",
  padding: 0,
  borderRadius: 6,
  color: DK.dim,
};




