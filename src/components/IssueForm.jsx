import React, { useState, useEffect, useRef } from "react";
import { api } from "../api";
import { T, CUSTOMERS, STATUSES } from "../theme";
import { Btn, Input, Select, TextArea, Card } from "./UI";

const SERVICE_CONTRIBUTION_OPTIONS = ["100%", "50%", "25%", "0%"];
const FALLBACK_DESIGN_LOCATIONS = ["Battle Creek", "Kariya", "Hiroshima", "Other"];
const FALLBACK_PLANTS = [
  "BC-1",
  "BC-2",
  "BC-3",
  "Guelph",
  "Athens",
  "Kariya",
  "Other",
].map((v) => ({ value: v, label: v }));
const FALLBACK_RESPONSIBILITY = [
  "Design",
  "Manufacturing",
  "Supplier",
  "Customer",
  "Unknown",
];
const DK = {
  cardBg: "#2D2D2D",
  border: "#444",
  text: "#E2E8F0",
  dim: "#A0AEC0",
  inputBg: "#3A3A3A",
  inputBdr: "#555",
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

function CommodityDropdown({ options, value, onChange, placeholder = "Select", disabled = false }) {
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

  const selected = (options || []).find((o) => String(o?.value) === String(value));
  const selectedText =
    selected?.selected_label ||
    selected?.product_description ||
    (selected?.label ? String(selected.label).split("|")[0].trim() : "");
  const displayText = selectedText || value || placeholder;

  const query = search.trim().toLowerCase();
  const filtered = (options || []).filter((o) => {
    if (!query) return true;
    return [
      o?.label,
      o?.selected_label,
      o?.product_description,
      o?.value,
    ].some((v) => String(v || "").toLowerCase().includes(query));
  });

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
          setSearch("");
        }}
        style={{
          ...darkControlStyle,
          width: "100%",
          padding: "12px 14px",
          borderRadius: 8,
          textAlign: "left",
          fontWeight: 600,
          cursor: disabled ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          opacity: disabled ? 0.65 : 1,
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
          top: "calc(100% + 4px)",
          left: 0,
          width: "100%",
          background: "#2a2a2a",
          border: `1px solid ${DK.inputBdr}`,
          borderRadius: 8,
          boxShadow: "0 10px 24px rgba(0,0,0,0.35)",
          zIndex: 30,
          maxHeight: 320,
          overflow: "hidden",
        }}>
          <div style={{ padding: 8, borderBottom: `1px solid ${DK.border}` }}>
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search commodities"
              style={{
                width: "100%",
                ...darkControlStyle,
                padding: "8px 10px",
                borderRadius: 6,
                fontSize: 12,
                outline: "none",
              }}
            />
          </div>
          <div style={{ maxHeight: 260, overflowY: "auto" }}>
            {filtered.length === 0 ? (
              <div style={{ padding: "10px 12px", fontSize: 12, color: DK.dim }}>
                No matches
              </div>
            ) : (
              filtered.map((opt) => {
                const optionText = String(opt?.label || opt?.selected_label || opt?.product_description || opt?.value || "");
                const selectedOpt = String(opt?.value) === String(value);
                return (
                  <div
                    key={String(opt?.value)}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onChange(String(opt?.value || ""));
                      setOpen(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onChange(String(opt?.value || ""));
                        setOpen(false);
                      }
                    }}
                    style={{
                      padding: "9px 12px",
                      fontSize: 12,
                      color: selectedOpt ? "#FFFFFF" : DK.text,
                      cursor: "pointer",
                      background: selectedOpt ? "#4B5563" : "transparent",
                      borderBottom: `1px solid ${DK.border}`,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {optionText}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function withCurrentValue(options, currentValue) {
  if (!currentValue) return options;
  const exists = options.some((opt) => {
    if (typeof opt === "object") {
      return String(opt.value) === String(currentValue);
    }
    return String(opt) === String(currentValue);
  });
  return exists
    ? options
    : [{ value: String(currentValue), label: String(currentValue) }, ...options];
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "";
  const rounded = Math.round(value * 10000) / 10000;
  return String(rounded).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

function toPercentDisplay(raw) {
  if (raw === null || raw === undefined || raw === "") return "";
  const text = String(raw).trim();
  if (!text) return "";

  if (text.endsWith("%")) {
    return text.replace("%", "").trim();
  }

  const num = Number(text);
  if (!Number.isFinite(num)) return text;
  const percent = num >= 0 && num <= 1 ? num * 100 : num;
  return formatNumber(percent);
}

function toPercentLabel(raw) {
  const percent = toPercentDisplay(raw);
  return percent ? `${percent}%` : "";
}

function toDecimalRatio(raw) {
  if (raw === null || raw === undefined || raw === "") return "";
  const text = String(raw).trim().replace("%", "");
  if (!text) return "";

  const num = Number(text);
  if (!Number.isFinite(num)) return raw;
  const decimal = num >= 0 && num <= 1 ? num : num / 100;
  return formatNumber(decimal);
}

const EMPTY_ISSUE = {
  owner: "",
  customer: "",
  subject: "",
  status: "Investigating",
  dn_part_id: "",
  checksheet_id: "",
  major_issue_no: "",
  customer_tracking_number: "",
  bulletin_number: "",
  dn_design_location: "",
  dn_plant_id: "",
  responsibility_category: "",
  progress_updates: "",
  countermeasure: "",
  vehicles_affected: "",
  failure_ratio: "",
  dn_share_ratio: "",
  service_contribution_ratio: "",
};

export default function IssueForm({ issue, onBack, onSaved, showToast }) {
  const isEdit = !!issue;
  const [form, setForm] = useState(EMPTY_ISSUE);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [loadingLookups, setLoadingLookups] = useState(false);
  const [commodityOptions, setCommodityOptions] = useState([]);
  const [customerOptions, setCustomerOptions] = useState(CUSTOMERS);
  const [statusOptions, setStatusOptions] = useState(STATUSES);
  const [designLocationOptions, setDesignLocationOptions] = useState(
    FALLBACK_DESIGN_LOCATIONS
  );
  const [plantOptions, setPlantOptions] = useState(FALLBACK_PLANTS);
  const [responsibilityOptions, setResponsibilityOptions] = useState(
    FALLBACK_RESPONSIBILITY
  );

  useEffect(() => {
    if (issue) {
      setForm({
        owner: issue.Owner || "",
        customer: issue.Customer || "",
        subject: issue.Subject || "",
        status: issue.Status || "Investigating",
        dn_part_id: issue["DN Part ID"] || "",
        checksheet_id: issue["Checksheet ID"] || "",
        major_issue_no: issue["Major Issue No"] || "",
        customer_tracking_number: issue["Customer Tracking Number"] || "",
        bulletin_number: issue["Bulletin Number"] || "",
        dn_design_location: issue["DN Design Location"] || "",
        dn_plant_id: issue["DN Plant ID"] || "",
        responsibility_category: issue["Responsibility Category"] || "",
        progress_updates: issue["Progress Updates"] || "",
        countermeasure: issue.Countermeasure || "",
        vehicles_affected: issue["Vehicles Affected"] || "",
        failure_ratio: toPercentLabel(issue["Failure Ratio"]),
        dn_share_ratio: toPercentLabel(issue["DN Share Ratio"]),
        service_contribution_ratio: toPercentLabel(
          issue["Service Contribution Ratio"]
        ),
      });
    }
  }, [issue]);

  useEffect(() => {
    loadLookupOptions();
  }, []);

  async function loadLookupOptions() {
    try {
      setLoadingLookups(true);

      const [
        commodityRes,
        customersRes,
        statusesRes,
        designLocationsRes,
        plantsRes,
        responsibilityRes,
      ] = await Promise.allSettled([
        api.getCommodityOptions(),
        api.getCustomers(),
        api.getIssueStatuses(),
        api.getDesignLocations(),
        api.getPlants(),
        api.getResponsibilityCategories(),
      ]);

      const commodityData =
        commodityRes.status === "fulfilled" ? commodityRes.value : [];
      setCommodityOptions(
        (commodityData || [])
          .map((item) => ({
            selected_label: item.selected_label || item.product_description || item.label || "",
            product_description: item.product_description || item.selected_label || item.label || "",
            value: String(item.value || ""),
            label: item.label || item.selected_label || item.product_description || String(item.value || ""),
          }))
          .filter((o) => o.value)
      );

      setCustomerOptions(
        customersRes.status === "fulfilled" && (customersRes.value || []).length > 0
          ? customersRes.value
          : CUSTOMERS
      );

      setStatusOptions(
        statusesRes.status === "fulfilled" && (statusesRes.value || []).length > 0
          ? statusesRes.value
          : STATUSES
      );

      setDesignLocationOptions(
        designLocationsRes.status === "fulfilled" &&
          (designLocationsRes.value || []).length > 0
          ? designLocationsRes.value
          : FALLBACK_DESIGN_LOCATIONS
      );

      setPlantOptions(
        plantsRes.status === "fulfilled" && (plantsRes.value || []).length > 0
          ? (plantsRes.value || []).map((item) => ({
              value: String(item.value || ""),
              label: item.label || String(item.value || ""),
            }))
          : FALLBACK_PLANTS
      );

      setResponsibilityOptions(
        responsibilityRes.status === "fulfilled" &&
          (responsibilityRes.value || []).length > 0
          ? (responsibilityRes.value || []).map((item) => ({
              value: String(item.value || ""),
              label: item.label || String(item.value || ""),
            }))
          : FALLBACK_RESPONSIBILITY
      );
    } catch {
      // Non-blocking: create/update still works for required fields.
    } finally {
      setLoadingLookups(false);
    }
  }

  function set(field) {
    return (e) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      if (errors[field]) setErrors((prev) => ({ ...prev, [field]: null }));
    };
  }

  function normalizePercentField(field, withPercentSign = false) {
    return () => {
      setForm((prev) => ({
        ...prev,
        [field]: withPercentSign
          ? toPercentLabel(prev[field])
          : toPercentDisplay(prev[field]),
      }));
    };
  }

  function validate() {
    const errs = {};
    if (!form.customer.trim()) errs.customer = "Customer is required";
    if (!form.subject.trim()) errs.subject = "Subject is required";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;

    try {
      setSaving(true);
      const payload = {
        ...form,
        failure_ratio: toDecimalRatio(form.failure_ratio),
        dn_share_ratio: toDecimalRatio(form.dn_share_ratio),
        service_contribution_ratio: toDecimalRatio(form.service_contribution_ratio),
      };
      if (isEdit) {
        await api.updateIssue(issue["Issue ID"], payload);
      } else {
        await api.createIssue(payload);
      }
      onSaved();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  const serviceContributionOptions =
    form.service_contribution_ratio &&
    !SERVICE_CONTRIBUTION_OPTIONS.includes(form.service_contribution_ratio)
      ? [form.service_contribution_ratio, ...SERVICE_CONTRIBUTION_OPTIONS]
      : SERVICE_CONTRIBUTION_OPTIONS;

  const darkInputProps = {
    labelStyle: darkFieldLabelStyle,
    inputStyle: darkControlStyle,
  };
  const darkSelectProps = {
    labelStyle: darkFieldLabelStyle,
    selectStyle: darkControlStyle,
  };
  const darkTextAreaProps = {
    labelStyle: darkFieldLabelStyle,
    textAreaStyle: darkTextAreaStyle,
  };

  return (
    <div
      style={{
        background: DK.cardBg,
        borderRadius: 10,
        border: `1px solid ${DK.border}`,
        padding: "24px 28px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 24,
        }}
      >
        <Btn variant="ghost" size="sm" onClick={onBack} style={backBtnStyle}>
          Back
        </Btn>
        <h1
          style={{
            fontSize: 20,
            fontWeight: 800,
            color: T.red,
            margin: 0,
          }}
        >
          {isEdit ? `Edit Issue #${issue["Issue ID"]}` : "New Issue"}
        </h1>
      </div>

      <form onSubmit={handleSubmit}>
        <Card style={{ ...formCardStyle, marginBottom: 20 }}>
          <h2 style={sectionTitle}>General Information</h2>
          <div style={grid2}>
            <Input
              {...darkInputProps}
              label="Owner"
              value={form.owner}
              onChange={set("owner")}
              placeholder="e.g. John Smith"
            />
            <Select
              {...darkSelectProps}
              label="Customer *"
              value={form.customer}
              onChange={set("customer")}
              placeholder={loadingLookups ? "Loading..." : "Select customer..."}
              options={withCurrentValue(customerOptions, form.customer)}
              style={
                errors.customer
                  ? { border: `1px solid ${T.red}`, borderRadius: 8 }
                  : undefined
              }
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <Input
              {...darkInputProps}
              label="Subject *"
              value={form.subject}
              onChange={set("subject")}
              placeholder="Brief description of the issue"
              error={errors.subject}
            />
          </div>
          <div style={{ ...grid2, marginTop: 14 }}>
            <Select
              {...darkSelectProps}
              label="Status"
              value={form.status}
              onChange={set("status")}
              placeholder={loadingLookups ? "Loading..." : "Select status..."}
              options={withCurrentValue(statusOptions, form.status)}
            />
            <div>
              <label style={darkFieldLabelStyle}>Product Description</label>
              <CommodityDropdown
                value={form.dn_part_id}
                onChange={(next) =>
                  setForm((prev) => ({ ...prev, dn_part_id: next }))
                }
                placeholder={loadingLookups ? "Loading..." : "Select product..."}
                options={withCurrentValue(commodityOptions, form.dn_part_id)}
                disabled={loadingLookups}
              />
            </div>
          </div>
        </Card>

        <Card style={{ ...formCardStyle, marginBottom: 20 }}>
          <h2 style={sectionTitle}>Tracking Numbers</h2>
          <div style={grid3}>
            <Input
              {...darkInputProps}
              label="Checksheet ID"
              value={form.checksheet_id}
              onChange={set("checksheet_id")}
            />
            <Input
              {...darkInputProps}
              label="Major Issue No"
              value={form.major_issue_no}
              onChange={set("major_issue_no")}
            />
            <Input
              {...darkInputProps}
              label="Customer Tracking #"
              value={form.customer_tracking_number}
              onChange={set("customer_tracking_number")}
            />
          </div>
          <div style={{ ...grid3, marginTop: 14 }}>
            <Input
              {...darkInputProps}
              label="Bulletin Number"
              value={form.bulletin_number}
              onChange={set("bulletin_number")}
            />
            <Select
              {...darkSelectProps}
              label="Design Location"
              value={form.dn_design_location}
              onChange={set("dn_design_location")}
              placeholder={loadingLookups ? "Loading..." : "Select..."}
              options={withCurrentValue(designLocationOptions, form.dn_design_location)}
            />
            <Select
              {...darkSelectProps}
              label="DN Plant"
              value={form.dn_plant_id}
              onChange={set("dn_plant_id")}
              placeholder={loadingLookups ? "Loading..." : "Select..."}
              options={withCurrentValue(plantOptions, form.dn_plant_id)}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <Select
              {...darkSelectProps}
              label="Responsibility Category"
              value={form.responsibility_category}
              onChange={set("responsibility_category")}
              placeholder={loadingLookups ? "Loading..." : "Select..."}
              options={withCurrentValue(responsibilityOptions, form.responsibility_category)}
              style={{ maxWidth: 300 }}
            />
          </div>
        </Card>

        <Card style={{ ...formCardStyle, marginBottom: 20 }}>
          <h2 style={sectionTitle}>Details</h2>
          <div style={grid2}>
            <TextArea
              {...darkTextAreaProps}
              label="Progress Updates"
              value={form.progress_updates}
              onChange={set("progress_updates")}
              rows={4}
            />
            <TextArea
              {...darkTextAreaProps}
              label="Countermeasure"
              value={form.countermeasure}
              onChange={set("countermeasure")}
              rows={4}
            />
          </div>
        </Card>

        <Card style={{ ...formCardStyle, marginBottom: 20 }}>
          <h2 style={sectionTitle}>Metrics</h2>
          <div style={grid4}>
            <Input
              {...darkInputProps}
              label="Vehicles Affected"
              type="number"
              value={form.vehicles_affected}
              onChange={set("vehicles_affected")}
              placeholder="0"
            />
            <Input
              {...darkInputProps}
              label="Failure Ratio (%)"
              type="text"
              inputMode="decimal"
              value={form.failure_ratio}
              onChange={set("failure_ratio")}
              onBlur={normalizePercentField("failure_ratio", true)}
              placeholder="e.g. 6% or 0.06"
            />
            <Input
              {...darkInputProps}
              label="DN Share Ratio (%)"
              type="text"
              inputMode="decimal"
              value={form.dn_share_ratio}
              onChange={set("dn_share_ratio")}
              onBlur={normalizePercentField("dn_share_ratio", true)}
              placeholder="e.g. 6% or 0.06"
            />
            <Select
              {...darkSelectProps}
              label="Service Contribution Ratio (%)"
              value={form.service_contribution_ratio}
              onChange={set("service_contribution_ratio")}
              placeholder="Select..."
              options={serviceContributionOptions}
            />
          </div>
        </Card>

        <div style={{ display: "flex", gap: 10 }}>
          <Btn
            type="submit"
            disabled={saving}
            style={{ background: "linear-gradient(135deg, #3B82F6, #2563EB)" }}
          >
            {saving ? "Saving..." : isEdit ? "Save Changes" : "Create Issue"}
          </Btn>
          <Btn
            variant="secondary"
            onClick={onBack}
            type="button"
            style={{ background: "#4A4A4A", borderColor: DK.inputBdr, color: DK.text }}
          >
            Cancel
          </Btn>
        </div>
      </form>
    </div>
  );
}

const sectionTitle = {
  fontSize: 12,
  fontWeight: 700,
  color: T.red,
  marginBottom: 14,
  marginTop: 0,
  textTransform: "uppercase",
  letterSpacing: 0.5,
  fontStyle: "italic",
};

const formCardStyle = {
  background: DK.cardBg,
  border: `1px solid ${DK.border}`,
};

const backBtnStyle = {
  border: `1px solid ${DK.border}`,
  color: DK.text,
  background: "transparent",
};

const darkFieldLabelStyle = {
  color: DK.dim,
  fontSize: 11,
  letterSpacing: 0.3,
  textTransform: "uppercase",
};

const darkControlStyle = {
  border: `1px solid ${DK.inputBdr}`,
  background: DK.inputBg,
  color: DK.text,
};

const darkTextAreaStyle = {
  border: `1px solid ${DK.inputBdr}`,
  background: DK.inputBg,
  color: DK.text,
  minHeight: 110,
};

const grid2 = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 14,
};

const grid3 = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr 1fr",
  gap: 14,
};

const grid4 = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr 1fr 1fr",
  gap: 14,
};
