import axios from "axios";

const isViteServed =
  typeof window !== "undefined" &&
  ["5173", "4173"].includes(window.location.port);

const envApiBase = (import.meta.env.VITE_API_BASE_URL || "").trim();

export const API_BASE_URL =
  envApiBase || (isViteServed ? "" : "http://127.0.0.1:8000");

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

export function extractApiError(error) {
  if (error?.response?.data?.detail) {
    return typeof error.response.data.detail === "string"
      ? error.response.data.detail
      : JSON.stringify(error.response.data.detail);
  }
  if (!error?.response && error?.request) {
    return "Cannot reach the FastAPI backend (http://127.0.0.1:8000). Ensure the backend server is running and retry.";
  }
  if (error?.message) {
    return error.message;
  }
  return "An unexpected network error occurred.";
}

export async function fetchHealth() {
  const { data } = await apiClient.get("/health");
  return data;
}

export async function fetchDashboardSummary() {
  const { data } = await apiClient.get("/api/dashboard/summary");
  return data;
}

export async function fetchOutletComparison(filters = {}) {
  const cleanParams = {};
  Object.entries(filters).forEach(([k, v]) => {
    if (v) cleanParams[k] = v;
  });
  const { data } = await apiClient.get("/api/outlets/comparison", { params: cleanParams });
  return data;
}

export async function fetchSalesAnalytics(filters = {}) {
  const cleanParams = {};
  Object.entries(filters).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      cleanParams[k] = v;
    }
  });
  const { data } = await apiClient.get("/api/analytics/sales", { params: cleanParams });
  return data;
}

export async function fetchMrpProducts(params = {}) {
  const { data } = await apiClient.get("/api/mrp/products", { params });
  return data;
}

export async function calculateOutletMrpBasket(items) {
  const { data } = await apiClient.post("/api/mrp/basket", { items });
  return data;
}

export async function fetchMLModels() {
  const { data } = await apiClient.get("/api/ml/models");
  return data;
}

export async function fetchMLOptions() {
  const { data } = await apiClient.get("/api/ml/options");
  return data;
}

export async function predictBigMartSales(payload) {
  const { data } = await apiClient.post("/api/ml/predict", payload);
  return data;
}

export async function fetchDatasetPreview(limit = 25, offset = 0) {
  const { data } = await apiClient.get("/api/datasets/preview", { params: { limit, offset } });
  return data;
}

export async function inspectDatasetUpload(file, sheetName = null) {
  const formData = new FormData();
  formData.append("file", file);
  if (sheetName) {
    formData.append("sheet_name", sheetName);
  }
  const { data } = await apiClient.post("/api/uploads/inspect", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function ingestDatasetUpload({
  file,
  columnMapping,
  sheetName = null,
  sourceName = "",
}) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("column_mapping_json", JSON.stringify(columnMapping));
  if (sheetName) {
    formData.append("sheet_name", sheetName);
  }
  if (sourceName) {
    formData.append("source_name", sourceName);
  }
  const { data } = await apiClient.post("/api/uploads/ingest", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function fetchUploadHistory() {
  const { data } = await apiClient.get("/api/uploads/history");
  return data;
}

export async function fetchUploadQuality() {
  const { data } = await apiClient.get("/api/uploads/quality");
  return data;
}

export function getTemplateDownloadUrl() {
  return `${API_BASE_URL}/api/uploads/template`;
}

export function getCleanedDatasetDownloadUrl() {
  return `${API_BASE_URL}/api/datasets/cleaned/download`;
}

export function getPbixDownloadUrl() {
  return `${API_BASE_URL}/api/powerbi/pbix/download`;
}

export async function fetchPowerBIStatus() {
  const { data } = await apiClient.get("/api/powerbi/status");
  return data;
}

export async function fetchRelianceOverview() {
  const { data } = await apiClient.get("/api/powerbi/reliance");
  return data;
}

export async function downloadReportExport(reportType, format = "csv") {
  const response = await apiClient.get("/api/reports/export", {
    params: { report_type: reportType, format },
    responseType: "blob",
  });
  triggerBlobDownload(response.data, `${reportType}.${format}`);
}

export function triggerBlobDownload(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export default apiClient;
