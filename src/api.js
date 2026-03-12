const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

async function request(url, options = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${url}`, {
      headers: { "Content-Type": "application/json", ...options.headers },
      ...options,
    });
  } catch (err) {
    throw new Error("Cannot reach the server. Is the backend running?");
  }
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Server returned non-JSON response (${res.status})`);
  }
  if (!res.ok) {
    const err = new Error(data.error || `Request failed: ${res.status}`);
    err.status = res.status;
    err.details = data.details;
    err.warnings = data.warnings;
    throw err;
  }
  return data;
}

export const api = {
  // Health
  health: () => request("/health"),

  // Issues CRUD
  getIssues: () => request("/issues"),
  getIssue: (id) => request(`/issues/${id}`),
  createIssue: (data) =>
    request("/issues", { method: "POST", body: JSON.stringify(data) }),
  updateIssue: (id, data) =>
    request(`/issues/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteIssue: (id) => request(`/issues/${id}`, { method: "DELETE" }),

  // Rules
  getRules: (issueId) => request(`/issues/${issueId}/rules`),
  validateRules: (issueId, rules) =>
    request(`/issues/${issueId}/validate-rules`, {
      method: "POST",
      body: rules ? JSON.stringify({ rules }) : JSON.stringify({}),
    }),
  saveRules: (issueId, rules) =>
    request(`/issues/${issueId}/rules`, {
      method: "PUT",
      body: JSON.stringify({ rules }),
    }),
  addRule: (issueId, rule) =>
    request(`/issues/${issueId}/rules`, {
      method: "POST",
      body: JSON.stringify(rule),
    }),
  deleteRule: (issueId, logicNum) =>
    request(`/issues/${issueId}/rules/${logicNum}`, { method: "DELETE" }),

  // Preview & Activate
  preview: (issueId, limit = 500) =>
    request(`/issues/${issueId}/preview?limit=${limit}`),
  previewAdHoc: (body) =>
    request("/preview", { method: "POST", body: JSON.stringify(body) }),
  activate: (issueId, options = {}) =>
    request(`/issues/${issueId}/run`, {
      method: "POST",
      body: JSON.stringify(options),
    }),
  deactivate: (issueId) =>
    request(`/issues/${issueId}/deactivate`, { method: "POST" }),

  // SQL Code
  getSqlCode: (issueId) => request(`/issues/${issueId}/sql-code`),
  getSqlCodeAdHoc: (body) =>
    request("/sql-code", { method: "POST", body: JSON.stringify(body) }),

  // Columns & Lookups
  getColumns: () => request("/columns"),
  getColumnValues: (col, search = "") =>
    request(
      `/columns/${encodeURIComponent(col)}/values${search ? `?search=${encodeURIComponent(search)}` : ""}`
    ),
  getCommodityOptions: () => request("/lookups/commodities/options"),
  getCommodityProducts: () => request("/lookups/commodities/products"),
  getDnPartIds: (product) =>
    request(
      `/lookups/commodities/dn-part-ids?product=${encodeURIComponent(product)}`
    ),
  getCustomers: () => request("/lookups/customers"),
  getIssueStatuses: () => request("/lookups/issue-statuses"),
  getDesignLocations: () => request("/lookups/design-locations"),
  getPlants: () => request("/lookups/plants"),
  getResponsibilityCategories: () =>
    request("/lookups/responsibility-categories"),
};
