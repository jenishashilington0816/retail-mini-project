import React, { useEffect, useState } from "react";
import { CheckCircle2, Download, FileSpreadsheet, UploadCloud } from "lucide-react";
import {
  ErrorBanner,
  formatNumber,
  InfoCallout,
  KpiCard,
  LoadingSpinner,
  PageHeader,
  SuccessBanner,
} from "../components/CommonUI";
import {
  extractApiError,
  fetchDatasetPreview,
  fetchUploadHistory,
  fetchUploadQuality,
  getCleanedDatasetDownloadUrl,
  getTemplateDownloadUrl,
  ingestDatasetUpload,
  inspectDatasetUpload,
} from "../services/api";

const MAPPABLE_FIELDS = [
  { key: "sku_code", label: "Item_Identifier / SKU Code (required)" },
  { key: "category", label: "Item_Type / Category" },
  { key: "package_size_value", label: "Item_Weight" },
  { key: "mrp", label: "Item_MRP" },
  { key: "store_code", label: "Outlet_Identifier / Store Code" },
  { key: "store_type", label: "Outlet_Type" },
  { key: "location_type", label: "Outlet_Location_Type" },
  { key: "store_size", label: "Outlet_Size" },
  { key: "total_sales", label: "Item_Outlet_Sales (required)" },
];

export default function DatasetManagement() {
  const [quality, setQuality] = useState(null);
  const [history, setHistory] = useState([]);
  const [preview, setPreview] = useState(null);
  const [previewOffset, setPreviewOffset] = useState(0);
  const [loadingInit, setLoadingInit] = useState(true);

  const [selectedFile, setSelectedFile] = useState(null);
  const [sheetName, setSheetName] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [inspection, setInspection] = useState(null);
  const [mapping, setMapping] = useState({});
  const [inspecting, setInspecting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  async function refreshStatus(nextOffset = 0) {
    setLoadingInit(true);
    setError("");
    const [qRes, hRes, pRes] = await Promise.allSettled([
      fetchUploadQuality(),
      fetchUploadHistory(),
      fetchDatasetPreview(15, nextOffset),
    ]);

    const errors = [];
    if (qRes.status === "fulfilled") {
      setQuality(qRes.value);
    } else {
      errors.push(`Quality metrics: ${extractApiError(qRes.reason)}`);
    }

    if (hRes.status === "fulfilled") {
      setHistory(hRes.value.items || []);
    } else {
      errors.push(`Upload history: ${extractApiError(hRes.reason)}`);
    }

    if (pRes.status === "fulfilled") {
      setPreview(pRes.value);
      setPreviewOffset(nextOffset);
    } else {
      errors.push(`Dataset preview: ${extractApiError(pRes.reason)}`);
    }

    if (errors.length > 0) {
      setError(errors.join(" | "));
    }
    setLoadingInit(false);
  }

  useEffect(() => {
    refreshStatus(0);
  }, []);

  async function handleInspect(chosenSheet = null) {
    if (!selectedFile) {
      setError("Please select a .csv or .xlsx file first.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setImportResult(null);
    setInspecting(true);
    try {
      const res = await inspectDatasetUpload(selectedFile, chosenSheet || sheetName || null);
      setInspection(res);
      setMapping(res.suggested_mapping || {});
      if (res.selected_sheet) {
        setSheetName(res.selected_sheet);
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setInspecting(false);
    }
  }

  async function handleIngest() {
    if (!selectedFile) return;
    if (!mapping.sku_code || !mapping.total_sales) {
      setError("Please map both 'Item_Identifier / SKU Code' and 'Item_Outlet_Sales' columns.");
      return;
    }
    setError("");
    setSuccessMsg("");
    setImporting(true);
    try {
      const res = await ingestDatasetUpload({
        file: selectedFile,
        columnMapping: mapping,
        sheetName: sheetName || null,
        sourceName,
      });
      setImportResult(res);
      const dupSkipped = res.skipped_duplicate_rows ?? res.validation_summary?.skipped_duplicate_rows ?? 0;
      if (res.inserted_rows === 0 && dupSkipped > 0) {
        setError(
          `Duplicate upload blocked: 0 new rows inserted (${dupSkipped} duplicate record(s) already exist in SQLite).`
        );
      } else if (dupSkipped > 0) {
        setSuccessMsg(
          `Imported ${res.inserted_rows} new record(s) into SQLite and skipped ${dupSkipped} duplicate(s).`
        );
      } else {
        setSuccessMsg(
          `Imported ${res.inserted_rows} of ${res.total_rows} Big Mart record(s) into SQLite.`
        );
      }
      window.dispatchEvent(new Event("bigmart:dataset-updated"));
      await refreshStatus(0);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setImporting(false);
    }
  }

  const val = quality?.bigmart_validation || null;
  const summary = quality?.bigmart_summary || null;
  const primary = quality?.primary_dataset || null;
  const rowCount = val?.row_count;
  const colCount = val?.column_count;
  const missingWeight = val?.missing_values_before_cleaning?.Item_Weight;
  const missingOutletSize = val?.missing_values_before_cleaning?.Outlet_Size;
  const missingWeightPct =
    val?.missing_percentages?.Item_Weight ??
    (rowCount && missingWeight !== undefined
      ? ((missingWeight / rowCount) * 100).toFixed(2)
      : null);
  const missingOutletCodes = val?.missing_outlet_size_codes?.length
    ? val.missing_outlet_size_codes.join(", ")
    : null;
  const cleanedShapeText = quality?.cleaned_dataset
    ? `Cleaned export: ${formatNumber(quality.cleaned_dataset.row_count)} × ${formatNumber(quality.cleaned_dataset.column_count)}`
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dataset Management"
        subtitle="Inspect bigmart_dataset.csv quality, preview cleaned records, upload validated CSV/Excel additions, and download datasets"
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href={getCleanedDatasetDownloadUrl()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              Download Cleaned CSV
            </a>
            <a
              href={getTemplateDownloadUrl()}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <Download className="h-4 w-4" />
              Download Upload Template
            </a>
          </div>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => refreshStatus(previewOffset)} />}
      {successMsg && <SuccessBanner message={successMsg} />}

      <InfoCallout>
        <strong>Original Dataset Preserved:</strong> <code>data/raw/bigmart_dataset.csv</code> is read-only and never altered. Missing values are preserved honestly in SQLite and cleaned exports; ML imputations run strictly inside <code>X_train</code> pipelines. Unsuitable and synthetic files are archived in <code>archive/excluded_datasets/</code>.
      </InfoCallout>

      {/* Dataset Statistics & Missing Value Summary */}
      {loadingInit && !quality ? (
        <LoadingSpinner label="Loading dataset quality metrics from FastAPI backend..." />
      ) : quality ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard
            title="Primary Dataset"
            value={primary?.filename || "Data not available"}
            valueClassName="text-base xl:text-lg break-all whitespace-normal leading-snug"
            subtitle={cleanedShapeText || "Original preserved"}
          />
          <KpiCard
            title="Rows × Columns"
            value={
              rowCount !== undefined && colCount !== undefined
                ? `${formatNumber(rowCount)} × ${formatNumber(colCount)}`
                : "Data not available"
            }
            subtitle={`Exact duplicates: ${formatNumber(val?.exact_duplicate_rows)}`}
          />
          <KpiCard
            title="Missing Item_Weight"
            value={formatNumber(missingWeight)}
            subtitle={
              missingWeightPct !== null
                ? `${missingWeightPct}% of raw rows`
                : "Computed from raw CSV"
            }
            tone="amber"
          />
          <KpiCard
            title="Missing Outlet_Size"
            value={formatNumber(missingOutletSize)}
            subtitle={
              missingOutletCodes
                ? `Outlets: ${missingOutletCodes}`
                : "Computed from raw CSV"
            }
            tone="amber"
          />
          <KpiCard
            title="Zero Item_Visibility"
            value={formatNumber(val?.zero_visibility_count)}
            subtitle={`Unique SKUs: ${formatNumber(summary?.unique_products)}`}
            tone="amber"
          />
        </div>
      ) : null}

      {/* Preprocessing Information */}
      {primary?.preprocessing_steps && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold">Data Preprocessing &amp; Validation Pipeline</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
            {primary.preprocessing_steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Dataset Preview */}
      {preview && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h3 className="flex items-center gap-2 text-sm font-bold">
              <FileSpreadsheet className="h-4 w-4 text-navy-700 dark:text-blue-400" />
              Cleaned Dataset Preview ({preview.source_file} — {formatNumber(preview.total)} rows)
            </h3>
            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={() => refreshStatus(Math.max(0, previewOffset - 15))}
                disabled={previewOffset === 0}
                className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
              >
                Prev
              </button>
              <span>
                Rows {previewOffset + 1}–{Math.min(previewOffset + 15, preview.total)}
              </span>
              <button
                onClick={() => refreshStatus(previewOffset + 15)}
                disabled={previewOffset + 15 >= preview.total}
                className="rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
              >
                Next
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-100 dark:bg-slate-800">
                <tr>
                  {(preview.columns || []).slice(0, 12).map((col) => (
                    <th key={col} className="whitespace-nowrap px-3 py-2 text-left font-semibold">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(preview.rows || []).map((row, idx) => (
                  <tr key={idx}>
                    {(preview.columns || []).slice(0, 12).map((col) => (
                      <td key={col} className="whitespace-nowrap px-3 py-1.5">
                        {row[col] === null || row[col] === undefined ? "NULL" : String(row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Upload & Column Mapping */}
      <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="flex items-center gap-2 text-base font-bold">
          <UploadCloud className="h-5 w-5 text-navy-700 dark:text-blue-400" />
          Upload Additional Big Mart CSV / Excel Records
        </h3>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-semibold">Select CSV or Excel (.xlsx)</label>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                setInspection(null);
                setImportResult(null);
                setSheetName("");
              }}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs file:mr-3 file:rounded-md file:border-0 file:bg-navy-700 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={() => handleInspect(null)}
              disabled={!selectedFile || inspecting}
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {inspecting ? "Inspecting..." : "Inspect & Preview"}
            </button>
          </div>
        </div>

        {inspection && (
          <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">
                {inspection.filename} — {inspection.row_count} rows · {inspection.columns.length} columns
              </p>
              {inspection.available_sheets?.length > 0 && (
                <select
                  value={sheetName}
                  onChange={(e) => {
                    setSheetName(e.target.value);
                    handleInspect(e.target.value);
                  }}
                  className="rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  {inspection.available_sheets.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {MAPPABLE_FIELDS.map((field) => (
                <div key={field.key}>
                  <label className="mb-1 block text-xs font-medium">{field.label}</label>
                  <select
                    value={mapping[field.key] || ""}
                    onChange={(e) =>
                      setMapping((prev) => ({ ...prev, [field.key]: e.target.value || null }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">-- Not Mapped --</option>
                    {inspection.columns.map((col) => (
                      <option key={col} value={col}>{col}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <input
                type="text"
                placeholder="Optional source label (e.g., Q4 Store Export)"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                onClick={handleIngest}
                disabled={importing}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {importing ? "Validating & Importing..." : "Import Validated Records"}
              </button>
            </div>
          </div>
        )}

        {importResult && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800">
            Total: {importResult.total_rows} · Inserted: {importResult.inserted_rows} · Duplicates Skipped:{" "}
            {importResult.skipped_duplicate_rows ?? 0} · Rejected: {importResult.rejected_rows}
          </div>
        )}
      </div>

      {/* Upload History */}
      {loadingInit ? (
        <LoadingSpinner label="Loading upload logs..." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <h3 className="text-sm font-bold">Upload History ({history.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="px-4 py-2.5 text-left">File</th>
                  <th className="px-4 py-2.5 text-left">Format</th>
                  <th className="px-4 py-2.5 text-right">Inserted</th>
                  <th className="px-4 py-2.5 text-right">Duplicates Skipped</th>
                  <th className="px-4 py-2.5 text-right">Rejected</th>
                  <th className="px-4 py-2.5 text-left">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      Initial Big Mart dataset seeded into SQLite; no subsequent uploads yet.
                    </td>
                  </tr>
                ) : (
                  history.map((u) => (
                    <tr key={u.id}>
                      <td className="px-4 py-2 font-medium">{u.filename}</td>
                      <td className="px-4 py-2 uppercase">{u.file_format}</td>
                      <td className="px-4 py-2 text-right">{u.inserted_rows}</td>
                      <td className="px-4 py-2 text-right">
                        {u.validation_summary?.skipped_duplicate_rows ?? 0}
                      </td>
                      <td className="px-4 py-2 text-right">{u.rejected_rows}</td>
                      <td className="px-4 py-2 font-semibold">{u.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
