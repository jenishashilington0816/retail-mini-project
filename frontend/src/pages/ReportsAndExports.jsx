import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  LayoutPanelLeft,
  Printer,
} from "lucide-react";
import {
  ErrorBanner,
  formatAxisCurrency,
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
  InfoCallout,
  PageHeader,
  SuccessBanner,
} from "../components/CommonUI";
import {
  downloadReportExport,
  extractApiError,
  fetchDashboardSummary,
  fetchPowerBIStatus,
  getPbixDownloadUrl,
} from "../services/api";

const EXPORT_ITEMS = [
  {
    key: "cleaned_bigmart",
    title: "Cleaned Big Mart Dataset",
    description:
      "Full 8,523-row standardized Big Mart table preserving honest missing values and MRP_ONLY indicators.",
  },
  {
    key: "outlet_analytics",
    title: "Outlet-wise Sales Summary",
    description:
      "All 10 Big Mart outlets with total sales, average sales, median sales, unique SKUs, size, type, and tier.",
  },
  {
    key: "category_summary",
    title: "Product Category Summary",
    description:
      "All 16 Item_Type categories with unique SKUs, record counts, average Item_MRP, and total/mean sales.",
  },
  {
    key: "outlet_comparison",
    title: "Outlet Comparison Table",
    description:
      "Ranked outlet performance table suitable for Power BI outlet comparison dashboards.",
  },
  {
    key: "product_mrp_analysis",
    title: "Product MRP Analysis (1,559 SKUs)",
    description:
      "SKU-level Item_Identifier table with recorded outlet SKU coverage count, min/max/avg MRP, and total sales.",
  },
  {
    key: "location_tier_analysis",
    title: "Location-Tier Analysis",
    description:
      "Tier 1, Tier 2, and Tier 3 aggregate store counts, recorded sales, averages, and MRP summary.",
  },
  {
    key: "ml_evaluation",
    title: "ML Model Evaluation Results",
    description:
      "Test R², MAE, RMSE, and 5-fold CV metrics for Linear Regression, Random Forest, and XGBoost.",
  },
  {
    key: "ml_actual_vs_predicted",
    title: "Actual vs Predicted Sales Sample",
    description:
      "100 sampled held-out test records comparing actual Item_Outlet_Sales against Random Forest predictions.",
  },
  {
    key: "reliance_financials",
    title: "Reliance Retail Financials (FY24–FY26)",
    description:
      "Verified Reliance Retail segment Gross Revenue, Operating Revenue, EBITDA (INR Crore), and store count.",
  },
  {
    key: "reliance_grocery_listings",
    title: "JioMart Public Grocery Listings (30 SKUs)",
    description:
      "Public JioMart pantry snapshot (Listed Price, Reference Price, Discount %, retrieved 2026-12-06 — not sales data).",
  },
];

const EMBED_STORAGE_KEY = "powerbi_embed_url";

function isValidPowerBiEmbedUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "app.powerbi.com" ||
      host.endsWith(".powerbi.com") ||
      host === "app.fabric.microsoft.com"
    );
  } catch {
    return false;
  }
}

export default function ReportsAndExports() {
  const [downloading, setDownloading] = useState("");
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  const [pbiStatus, setPbiStatus] = useState(null);
  const [dashSummary, setDashSummary] = useState(null);
  const [embedInput, setEmbedInput] = useState(() => localStorage.getItem(EMBED_STORAGE_KEY) || "");
  const [activeEmbedUrl, setActiveEmbedUrl] = useState(() => {
    const saved = localStorage.getItem(EMBED_STORAGE_KEY) || "";
    return isValidPowerBiEmbedUrl(saved) ? saved : "";
  });

  useEffect(() => {
    async function loadPowerBIData() {
      try {
        const [pbiRes, dashRes] = await Promise.all([
          fetchPowerBIStatus(),
          fetchDashboardSummary(),
        ]);
        setPbiStatus(pbiRes);
        setDashSummary(dashRes);
      } catch (err) {
        setError(extractApiError(err));
      }
    }
    loadPowerBIData();
  }, []);

  async function handleExport(reportType, format) {
    setDownloading(`${reportType}-${format}`);
    setError("");
    setSuccess("");
    try {
      await downloadReportExport(reportType, format);
      setSuccess(`Downloaded ${reportType}.${format} successfully.`);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setDownloading("");
    }
  }

  function handleSaveEmbedUrl(e) {
    e.preventDefault();
    setError("");
    if (!embedInput.trim()) {
      localStorage.removeItem(EMBED_STORAGE_KEY);
      setActiveEmbedUrl("");
      setSuccess("Cleared Power BI Service embed URL.");
      return;
    }
    if (!isValidPowerBiEmbedUrl(embedInput)) {
      setError(
        "Please enter a valid HTTPS Power BI Service URL from app.powerbi.com or app.fabric.microsoft.com."
      );
      return;
    }
    localStorage.setItem(EMBED_STORAGE_KEY, embedInput.trim());
    setActiveEmbedUrl(embedInput.trim());
    setSuccess(
      "Saved Power BI Service embed URL. Note: Live iframe rendering depends on external Power BI workspace publishing and authentication permissions."
    );
  }

  const pbix = pbiStatus?.pbix;
  const rel = pbiStatus?.reliance_overview;
  const relKpis = rel?.kpis || {};
  const bmKpis = dashSummary?.overview_kpis || {};
  const bmCharts = dashSummary?.charts || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports and Power BI Integration"
        subtitle="PBIX workspace inspector, dark-themed Comparative Dashboard companion, Power BI Service embed, and clean CSV/Excel exports"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {pbix?.pbix_current_exists ? (
              <a
                href={getPbixDownloadUrl()}
                className="no-print inline-flex items-center gap-2 rounded-lg bg-navy-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
              >
                <Download className="h-4 w-4" />
                Download mini project.pbix
              </a>
            ) : (
              pbix?.exists && (
                <span
                  title="Open pbip_workspace/mini project.pbip in Power BI Desktop and export via File -> Save as -> mini project.pbix"
                  className="no-print inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  PBIX Export Pending (Save .pbix from Power BI Desktop)
                </span>
              )
            )}
            <button
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>
          </div>
        }
      />

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      {/* 1. Inspected PBIX Status + Official Embed Connector */}
      {pbix?.exists && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold">
                <LayoutPanelLeft className="h-5 w-5 text-navy-700 dark:text-blue-400" />
                Local Power BI File ({pbix.filename})
              </h3>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-navy-800">
                Theme: {pbix.theme_name}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">{pbix.pbip_note}</p>
            <div className="space-y-2">
              {(pbix.pages || []).map((pg) => (
                <div
                  key={pg.page_id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <span className="font-semibold">{pg.display_name}</span>
                  <span className="text-slate-500 dark:text-slate-300">
                    {pg.visual_count} visual(s) · {pg.width}×{pg.height}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <ExternalLink className="h-5 w-5 text-navy-700 dark:text-blue-400" />
              Optional Power BI Service Embed (External HTTPS Iframe)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Distinct from the built-in React companion view below: after publishing{" "}
              <code>mini project.pbip</code> / <code>.pbix</code> to Power BI Service (
              <em>File → Embed report → Website or portal / Publish to web</em>), paste a verified HTTPS embed URL below.
            </p>
            <form onSubmit={handleSaveEmbedUrl} className="flex flex-col gap-2 sm:flex-row">
              <input
                type="url"
                value={embedInput}
                onChange={(e) => setEmbedInput(e.target.value)}
                placeholder="https://app.powerbi.com/reportEmbed?reportId=..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="shrink-0 rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
              >
                Load Embed
              </button>
            </form>
            {activeEmbedUrl ? (
              <div className="space-y-2">
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Embed URL configured ({activeEmbedUrl}). Live visibility requires valid Power BI Service authentication/public publish permissions.
                </p>
                <div className="overflow-hidden rounded-lg border border-slate-300 dark:border-slate-700">
                  <iframe
                    title="Power BI Embedded Report"
                    src={activeEmbedUrl}
                    className="h-96 w-full"
                    allowFullScreen
                  />
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
                Power BI Service live embedding is not configured (no valid HTTPS embed URL entered). Inspect the local PBIP/PBIR report in Power BI Desktop or view the React Companion Dashboard below.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Dark-Themed React Companion Dashboard (BigMart Primary | Reliance Supplementary) */}
      {rel?.available && (
        <section className="space-y-5 rounded-2xl border border-slate-700 bg-slate-950 p-6 text-slate-100 shadow-lg">
          <div className="border-b border-slate-800 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-extrabold text-white">
                  React Companion Dashboard — BigMart (Primary) | Reliance Retail (Supplementary)
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Built-in interactive React preview mirroring the Power BI Comparative Retail Analysis page (distinct from external Power BI Service embedding).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-sky-700 bg-sky-900/50 px-3 py-1 text-[11px] font-semibold text-sky-200">
                  Reliance Data: Supplementary Analysis Only
                </span>
                {rel.official_verification?.verified_against_ril_reports && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700 bg-emerald-900/60 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    RIL Official Financial Figures Verified
                  </span>
                )}
              </div>
            </div>
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-700/60 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Scope Integrity:</strong> BigMart metrics reflect historical item-outlet sales (8,523 records; Item_MRP only). Reliance Retail figures represent supplementary corporate segment financials (INR Crore, FY24–FY26) and a 30-SKU public JioMart grocery listing snapshot—NOT store-level sales. Incompatible metrics are never combined or directly benchmarked.
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* LEFT: BIGMART */}
            <div className="space-y-4 rounded-xl border border-blue-900/60 bg-slate-900/90 p-5">
              <h4 className="text-sm font-bold uppercase tracking-wider text-blue-400">
                Left: BigMart Historical Sales &amp; Outlets (Primary)
              </h4>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">Total Sales</p>
                  <p
                    title={`Exact Total: ${formatCurrency(bmKpis.total_outlet_sales)}`}
                    className="mt-1 whitespace-nowrap text-sm font-bold text-white"
                  >
                    {formatCompactCurrency(bmKpis.total_outlet_sales)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">Average Sales</p>
                  <p className="mt-1 whitespace-nowrap text-sm font-bold text-white">
                    {formatCurrency(bmKpis.average_recorded_sales)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">Unique SKUs</p>
                  <p className="mt-1 text-sm font-bold text-white">
                    {formatNumber(bmKpis.total_unique_products)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">BigMart Outlets</p>
                  <p className="mt-1 text-sm font-bold text-white">
                    {formatNumber(bmKpis.total_retail_outlets)}
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={bmCharts.outlet_type_performance || []}
                    margin={{ top: 8, right: 12, left: 4, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis
                      dataKey="outlet_type"
                      interval={0}
                      angle={-16}
                      textAnchor="end"
                      height={54}
                      tick={{ fill: "#cbd5e1", fontSize: 10 }}
                    />
                    <YAxis
                      tickFormatter={formatAxisCurrency}
                      width={52}
                      tick={{ fill: "#cbd5e1", fontSize: 10 }}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", color: "#f8fafc", fontSize: "12px" }}
                      formatter={(v) => [formatCurrency(v), "Total Sales"]}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px", color: "#cbd5e1" }} />
                    <Bar dataKey="total_sales" name="Total Sales by Outlet Type (INR)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* RIGHT: RELIANCE RETAIL */}
            <div className="space-y-4 rounded-xl border border-emerald-900/60 bg-slate-900/90 p-5">
              <h4 className="text-sm font-bold uppercase tracking-wider text-emerald-400">
                Right: Reliance Retail Financials &amp; JioMart Listings (Supplementary)
              </h4>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">Gross Revenue ({relKpis.latest_fiscal_year})</p>
                  <p className="mt-1 whitespace-nowrap text-sm font-bold text-white">
                    ₹{Number(relKpis.latest_gross_revenue_inr_crore || 0).toLocaleString("en-IN")} Crore
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">EBITDA ({relKpis.latest_fiscal_year})</p>
                  <p className="mt-1 whitespace-nowrap text-sm font-bold text-white">
                    ₹{Number(relKpis.latest_ebitda_inr_crore || 0).toLocaleString("en-IN")} Crore
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">Reliance Store Count</p>
                  <p className="mt-1 text-sm font-bold text-white">
                    {Number(relKpis.latest_stores || 0).toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">Avg JioMart Listing Price</p>
                  <p className="mt-1 whitespace-nowrap text-sm font-bold text-white">
                    {formatCurrency(relKpis.avg_grocery_price_inr)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">JioMart Sample SKUs</p>
                  <p className="mt-1 text-sm font-bold text-white">
                    {formatNumber(relKpis.total_grocery_listings)} listings
                  </p>
                </div>
                <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
                  <p className="text-[11px] text-slate-400">Avg Catalog Discount</p>
                  <p className="mt-1 text-sm font-bold text-white">
                    {relKpis.avg_discount_pct}% (snapshot)
                  </p>
                </div>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={rel.financials || []}
                    margin={{ top: 8, right: 16, left: 10, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="Fiscal_Year" interval={0} tick={{ fill: "#cbd5e1", fontSize: 11 }} />
                    <YAxis
                      tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L Cr`}
                      width={68}
                      tick={{ fill: "#cbd5e1", fontSize: 10 }}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", color: "#f8fafc", fontSize: "12px" }}
                      formatter={(v, name) => [`₹${Number(v).toLocaleString("en-IN")} INR Crore`, name]}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px", color: "#cbd5e1" }} />
                    <Line
                      type="monotone"
                      dataKey="Gross_Revenue_INR_Crore"
                      name="Gross Revenue (INR Crore)"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#10b981" }}
                    />
                    <Line
                      type="monotone"
                      dataKey="EBITDA_INR_Crore"
                      name="EBITDA (INR Crore)"
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#38bdf8" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">{rel.official_verification?.summary}</p>
        </section>
      )}

      <InfoCallout>
        <strong>Power BI Desktop Integration:</strong> Export the Star Schema workbook or individual CSV/Excel files below and load them via <em>Power BI Desktop → Get Data</em>. Step-by-step PBIP completion, relationship modeling, and DAX measures are documented in <code>POWER_BI_INTEGRATION_GUIDE.md</code>.
      </InfoCallout>

      {/* Featured Power BI Star Schema Workbook */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border-2 border-navy-700/30 bg-blue-50/40 p-6 shadow-sm dark:border-blue-800 dark:bg-blue-950/20 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-navy-700 dark:text-blue-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Power BI Multi-Sheet Star Schema Workbook (.xlsx)
            </h3>
          </div>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
            Contains clean normalized sheets: <code>Dim_Outlets</code>, <code>Dim_Products</code>,{" "}
            <code>Fact_Sales</code>, <code>Fact_ML_Evaluations</code>, and <code>Fact_ML_Predictions</code>.
          </p>
        </div>
        <button
          onClick={() => handleExport("powerbi_star_schema", "xlsx")}
          disabled={downloading === "powerbi_star_schema-xlsx"}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-navy-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {downloading === "powerbi_star_schema-xlsx"
            ? "Building Workbook..."
            : "Download Power BI Workbook (.xlsx)"}
        </button>
      </div>

      {/* Analytical Export Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {EXPORT_ITEMS.map((item) => (
          <div
            key={item.key}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-navy-700 dark:text-blue-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{item.title}</h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {item.description}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                onClick={() => handleExport(item.key, "csv")}
                disabled={downloading === `${item.key}-csv`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading === `${item.key}-csv` ? "Exporting..." : "Download CSV"}
              </button>
              <button
                onClick={() => handleExport(item.key, "xlsx")}
                disabled={downloading === `${item.key}-xlsx`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading === `${item.key}-xlsx` ? "Exporting..." : "Download Excel (.xlsx)"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
