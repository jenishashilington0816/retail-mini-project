import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  BrainCircuit,
  Building2,
  IndianRupee,
  Layers,
  Package,
  RefreshCw,
  Tag,
  TrendingUp,
} from "lucide-react";
import {
  ErrorBanner,
  formatAxisCurrency,
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
  KpiCard,
  LoadingSpinner,
  PageHeader,
} from "../components/CommonUI";
import { extractApiError, fetchDashboardSummary } from "../services/api";

const AXIS_TICK = { fontSize: 11, fill: "#64748b" };
const GRID_STROKE = "rgba(148, 163, 184, 0.25)";

function ChartTooltip({ active, payload, label, mode = "currency" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800">
      <p className="mb-1 font-semibold text-slate-900 dark:text-white">{label}</p>
      {payload.map((entry, idx) => (
        <p key={idx} className="flex items-center justify-between gap-4 text-slate-700 dark:text-slate-200">
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: entry.color || "#1e3a8a" }}
            />
            {entry.name}:
          </span>
          <span className="font-semibold">
            {mode === "r2"
              ? Number(entry.value).toFixed(4)
              : formatCurrency(entry.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

export default function OverviewDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function loadData(isRefresh = false) {
    if (isRefresh && data) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError("");
    try {
      const res = await fetchDashboardSummary();
      setData(res);
      if (isRefresh) {
        window.dispatchEvent(new Event("bigmart:dataset-updated"));
      }
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadData(false);
  }, []);

  if (loading && !data) return <LoadingSpinner label="Loading Big Mart dashboard KPIs..." />;
  if (error && !data) return <ErrorBanner message={error} onRetry={() => loadData(false)} />;
  if (!data) return null;

  const kpis = data.overview_kpis || {};
  const outletSales = data?.charts?.outlet_sales || [];
  const categorySales = data?.charts?.category_sales || [];
  const outletTypes = data?.charts?.outlet_type_performance || [];
  const mlSummary = data?.ml_summary || [];
  const topOutlet = kpis.highest_performing_outlet;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview Dashboard"
        subtitle={data.project_title}
        actions={
          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Refreshing..." : "Refresh Data"}
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => loadData(true)} />}

      {/* 8 Revised KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Recorded Outlet Sales"
          value={formatCompactCurrency(kpis.total_outlet_sales)}
          valueTooltip={`Exact Total: ${formatCurrency(kpis.total_outlet_sales)}`}
          subtitle={`Across ${formatNumber(kpis.total_records)} records (${data.dataset_source})`}
          icon={IndianRupee}
          tone="navy"
        />
        <KpiCard
          title="Total Unique Products"
          value={formatNumber(kpis.total_unique_products)}
          subtitle="Distinct Item_Identifier SKUs"
          icon={Package}
          tone="navy"
        />
        <KpiCard
          title="Total Retail Outlets"
          value={formatNumber(kpis.total_retail_outlets)}
          subtitle="Big Mart store locations"
          icon={Building2}
          tone="navy"
        />
        <KpiCard
          title="Total Product Categories"
          value={formatNumber(kpis.total_product_categories)}
          subtitle="Distinct Item_Type categories"
          icon={Layers}
          tone="navy"
        />

        <KpiCard
          title="Average Recorded Sales"
          value={formatCurrency(kpis.average_recorded_sales)}
          subtitle="Mean Item_Outlet_Sales per record"
          icon={TrendingUp}
          tone="navy"
        />
        <KpiCard
          title="Average Product MRP"
          value={formatCurrency(kpis.average_product_mrp)}
          subtitle="Recorded Item_MRP (not selling price)"
          icon={Tag}
          tone="amber"
        />
        <KpiCard
          title="Highest-Performing Outlet"
          value={topOutlet?.outlet_code || "—"}
          subtitle={
            topOutlet
              ? `${topOutlet.outlet_type} · ${formatCurrency(topOutlet.value)}`
              : ""
          }
          icon={Award}
          tone="green"
        />
        <KpiCard
          title="Best-Performing ML Model"
          value={kpis.best_ml_model || "—"}
          subtitle={
            kpis.best_ml_r2 !== null && kpis.best_ml_r2 !== undefined
              ? `Test R² = ${kpis.best_ml_r2} (Regression)`
              : ""
          }
          icon={BrainCircuit}
          tone="green"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Outlet-wise Total &amp; Average Sales
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Total sales (left axis) &amp; average sales per record (right axis) across all 10 outlets
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={outletSales} margin={{ top: 8, right: 8, left: 4, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                <XAxis
                  dataKey="outlet_code"
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={48}
                  tick={AXIS_TICK}
                />
                <YAxis
                  yAxisId="total"
                  tickFormatter={formatAxisCurrency}
                  width={56}
                  tick={AXIS_TICK}
                />
                <YAxis
                  yAxisId="avg"
                  orientation="right"
                  tickFormatter={formatAxisCurrency}
                  width={56}
                  tick={AXIS_TICK}
                />
                <Tooltip content={<ChartTooltip mode="currency" />} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar
                  yAxisId="total"
                  dataKey="total_sales"
                  name="Total Sales"
                  fill="#1e3a8a"
                  radius={[4, 4, 0, 0]}
                />
                <Line
                  yAxisId="avg"
                  type="monotone"
                  dataKey="avg_sales_per_record"
                  name="Average Sales / Record"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "#f59e0b" }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Outlet-Type Performance
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Mean &amp; median sales across store formats
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={outletTypes} margin={{ top: 8, right: 12, left: 4, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                <XAxis
                  dataKey="outlet_type"
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={58}
                  tick={AXIS_TICK}
                />
                <YAxis
                  tickFormatter={formatAxisCurrency}
                  width={56}
                  tick={AXIS_TICK}
                />
                <Tooltip content={<ChartTooltip mode="currency" />} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="avg_sales" name="Mean Sales" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="median_sales" name="Median Sales" fill="#0f766e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Category-wise Recorded Sales (Top 10 Item_Types)
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Total Item_Outlet_Sales per product category
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categorySales.slice(0, 10)}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                <XAxis
                  type="number"
                  tickFormatter={formatAxisCurrency}
                  tick={AXIS_TICK}
                />
                <YAxis
                  dataKey="category"
                  type="category"
                  width={145}
                  interval={0}
                  tick={AXIS_TICK}
                />
                <Tooltip content={<ChartTooltip mode="currency" />} />
                <Bar dataKey="total_sales" name="Total Sales" fill="#0d9488" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Machine Learning Model Comparison (Test R²)
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Held-out regression R² on Big Mart Item_Outlet_Sales
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mlSummary} margin={{ top: 8, right: 12, left: 4, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                <XAxis dataKey="model_name" interval={0} tick={AXIS_TICK} />
                <YAxis domain={[0, 1]} tick={AXIS_TICK} />
                <Tooltip content={<ChartTooltip mode="r2" />} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="r2_score" name="Test R² Score" fill="#1e40af" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
