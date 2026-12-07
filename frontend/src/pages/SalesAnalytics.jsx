import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FilterX, Info } from "lucide-react";
import {
  ErrorBanner,
  formatAxisCurrency,
  formatCompactCurrency,
  formatCurrency,
  formatNumber,
  InfoCallout,
  KpiCard,
  LoadingSpinner,
  PageHeader,
} from "../components/CommonUI";
import { extractApiError, fetchSalesAnalytics } from "../services/api";

const AXIS_TICK = { fontSize: 11, fill: "#64748b" };
const AXIS_LABEL_STYLE = { fontSize: 11, fill: "#64748b" };
const GRID_STROKE = "rgba(148, 163, 184, 0.25)";

function formatBinLabel(rangeLabel) {
  if (!rangeLabel || !String(rangeLabel).includes("-")) return rangeLabel;
  const [loStr, hiStr] = String(rangeLabel).split("-");
  const lo = Number(loStr);
  const hi = Number(hiStr);
  if (Number.isNaN(lo) || Number.isNaN(hi)) return rangeLabel;
  return `${formatAxisCurrency(lo)}–${formatAxisCurrency(hi).replace(/^₹/, "")}`;
}

function formatBinTooltipTitle(rangeLabel) {
  if (!rangeLabel || !String(rangeLabel).includes("-")) return `Sales Range: ₹${rangeLabel}`;
  const [loStr, hiStr] = String(rangeLabel).split("-");
  const lo = Number(loStr);
  const hi = Number(hiStr);
  if (Number.isNaN(lo) || Number.isNaN(hi)) return `Sales Range: ₹${rangeLabel}`;
  return `Sales Range: ₹${formatNumber(lo)} – ₹${formatNumber(hi)}`;
}

function AnalyticsChartTooltip({ active, payload, label, metricType = "currency" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800">
      <p className="mb-1 font-semibold text-slate-900 dark:text-white">
        {metricType === "histogram" ? formatBinTooltipTitle(label) : label}
      </p>
      {payload.map((entry, idx) => (
        <p
          key={idx}
          className="flex items-center justify-between gap-4 text-slate-700 dark:text-slate-200"
        >
          <span className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: entry.color || "#1e3a8a" }}
            />
            {entry.name}:
          </span>
          <span className="font-semibold">
            {metricType === "histogram"
              ? `${formatNumber(entry.value)} records`
              : formatCurrency(entry.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

function ScatterPlotTooltip({ active, payload, xMode = "mrp" }) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800">
      <p className="font-semibold text-slate-900 dark:text-white">
        {point.sku_code}
        {point.outlet_type ? ` · ${point.outlet_type}` : ""}
      </p>
      {point.category && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{point.category}</p>
      )}
      <div className="mt-1 space-y-0.5 text-slate-700 dark:text-slate-200">
        {xMode === "mrp" ? (
          <p>
            Item MRP: <span className="font-semibold">{formatCurrency(point.mrp)}</span>
          </p>
        ) : (
          <p>
            Item Visibility:{" "}
            <span className="font-semibold">{Number(point.visibility).toFixed(4)}</span>
          </p>
        )}
        <p>
          Recorded Sales: <span className="font-semibold">{formatCurrency(point.total_sales)}</span>
        </p>
      </div>
    </div>
  );
}

export default function SalesAnalytics() {
  const [filters, setFilters] = useState({
    category: "",
    outlet_type: "",
    location_type: "",
    outlet_size: "",
    broad_category: "",
  });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadAnalytics(activeFilters) {
    setLoading(true);
    setError("");
    try {
      const res = await fetchSalesAnalytics(activeFilters);
      setData(res);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAnalytics(filters);
  }, [filters]);

  function handleResetFilters() {
    setFilters({
      category: "",
      outlet_type: "",
      location_type: "",
      outlet_size: "",
      broad_category: "",
    });
  }

  if (loading && !data) return <LoadingSpinner label="Querying Big Mart sales analytics..." />;
  if (error && !data) return <ErrorBanner message={error} onRetry={() => loadAnalytics(filters)} />;
  if (!data) return null;

  const opts = data.filter_options || {};
  const summary = data.summary || {};
  const hasActiveFilters = Boolean(
    filters.category ||
      filters.outlet_type ||
      filters.location_type ||
      filters.outlet_size ||
      filters.broad_category
  );
  const isEmptyFiltered =
    data.status === "empty" ||
    data.status === "empty_filtered" ||
    (summary.record_count ?? 0) === 0;

  const totalMatching = summary.record_count ?? 0;
  const mrpSample = data.mrp_scatter_sample || [];
  const visSample = data.visibility_analysis?.visibility_scatter_sample || [];
  const outletCount = (data.outlet_performance || []).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Analytics"
        subtitle="Outlet-wise, category-wise, format, size, location tier, visibility, MRP, and distribution analysis"
        actions={
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              hasActiveFilters
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                : "bg-blue-100 text-navy-800 dark:bg-blue-950/60 dark:text-blue-300"
            }`}
          >
            {hasActiveFilters
              ? `Filtered Subset: ${formatNumber(totalMatching)} records`
              : `All ${formatNumber(totalMatching)} Records`}
          </span>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => loadAnalytics(filters)} />}
      {data.time_series_note && <InfoCallout>{data.time_series_note}</InfoCallout>}

      {/* Multi-field Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label
            htmlFor="sa-item-type"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Item Type
          </label>
          <select
            id="sa-item-type"
            value={filters.category}
            onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Item Types</option>
            {(opts.categories || []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="sa-outlet-type"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Outlet Type
          </label>
          <select
            id="sa-outlet-type"
            value={filters.outlet_type}
            onChange={(e) => setFilters((f) => ({ ...f, outlet_type: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Outlet Types</option>
            {(opts.outlet_types || []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="sa-location-tier"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Location Tier
          </label>
          <select
            id="sa-location-tier"
            value={filters.location_type}
            onChange={(e) => setFilters((f) => ({ ...f, location_type: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Location Tiers</option>
            {(opts.location_types || []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="sa-outlet-size"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Outlet Size
          </label>
          <select
            id="sa-outlet-size"
            value={filters.outlet_size}
            onChange={(e) => setFilters((f) => ({ ...f, outlet_size: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Outlet Sizes</option>
            {(opts.outlet_sizes || []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="sa-broad-category"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Broad Category
          </label>
          <select
            id="sa-broad-category"
            value={filters.broad_category}
            onChange={(e) => setFilters((f) => ({ ...f, broad_category: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Broad Categories</option>
            {(opts.broad_categories || []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex items-end gap-2">
          <button
            onClick={handleResetFilters}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FilterX className="h-3.5 w-3.5" />
            Reset Filters
          </button>
          {loading && (
            <span className="shrink-0 pb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Updating...
            </span>
          )}
        </div>
      </div>

      {isEmptyFiltered ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-8 text-center dark:border-amber-800 dark:bg-amber-950/30">
          <Info className="h-7 w-7 text-amber-600 dark:text-amber-400" />
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              No Records Match the Selected Filters
            </h3>
            <p className="mt-1 max-w-lg text-xs text-slate-600 dark:text-slate-300">
              {data.message ||
                "Try broadening or resetting your filter selections (for example, Grocery Store outlets do not exist in Medium size or Tier 2 locations)."}
            </p>
          </div>
          <button
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-700 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
          >
            <FilterX className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <KpiCard
              title="Total Sales"
              value={formatCompactCurrency(summary.total_sales)}
              valueClassName="whitespace-nowrap text-lg xl:text-xl"
              valueTooltip={`Exact Total: ${formatCurrency(summary.total_sales)}`}
              subtitle="Hover value for exact ₹"
            />
            <KpiCard title="Average Sales" value={formatCurrency(summary.average_sales)} />
            <KpiCard title="Median Sales" value={formatCurrency(summary.median_sales)} />
            <KpiCard
              title="Mean Item MRP"
              value={formatCurrency(summary.mean_mrp)}
              subtitle={`Corr(MRP, Sales) = ${summary.mrp_vs_sales_corr ?? "Data not available"}`}
            />
            <KpiCard title="Filtered Records" value={formatNumber(totalMatching)} />
          </div>

          {/* Outlet-wise Dual-Axis Combination Chart & Category-wise */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Outlet-wise Total &amp; Average Sales
              </h3>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Total sales (left axis bars) &amp; average sales per record (right axis line) across {outletCount} outlet{outletCount === 1 ? "" : "s"}
              </p>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={data.outlet_performance || []}
                    margin={{ top: 8, right: 8, left: 4, bottom: 18 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis
                      dataKey="store_code"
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
                    <Tooltip content={<AnalyticsChartTooltip />} />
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
                      dataKey="avg_sales"
                      name="Average Sales / Record"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: "#f59e0b" }}
                      activeDot={{ r: 5.5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Category-wise Total Recorded Sales (Top 10)
              </h3>
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                Metric: Total cumulative Item_Outlet_Sales by Item_Type
              </p>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={(data.category_performance || []).slice(0, 10)}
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
                    <Tooltip content={<AnalyticsChartTooltip />} />
                    <Bar dataKey="total_sales" name="Total Sales" fill="#2563eb" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Outlet Type, Outlet Size, Location Tier */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Outlet-Type: Average Sales / Record
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Metric: Mean Item_Outlet_Sales per record by store format
              </p>
              <div className="mt-3 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.outlet_type_performance || []}
                    margin={{ top: 6, right: 8, left: 4, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis
                      dataKey="outlet_type"
                      interval={0}
                      angle={-18}
                      textAnchor="end"
                      height={58}
                      tick={AXIS_TICK}
                    />
                    <YAxis
                      tickFormatter={formatAxisCurrency}
                      width={52}
                      tick={AXIS_TICK}
                    />
                    <Tooltip content={<AnalyticsChartTooltip />} />
                    <Bar dataKey="avg_sales" name="Average Sales / Record" fill="#1e40af" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Outlet-Size: Average Sales / Record
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Metric: Mean Item_Outlet_Sales per record (includes Missing size outlets)
              </p>
              <div className="mt-3 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.outlet_size_performance || []}
                    margin={{ top: 6, right: 8, left: 4, bottom: 12 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="outlet_size" interval={0} tick={AXIS_TICK} />
                    <YAxis
                      tickFormatter={formatAxisCurrency}
                      width={52}
                      tick={AXIS_TICK}
                    />
                    <Tooltip content={<AnalyticsChartTooltip />} />
                    <Bar dataKey="avg_sales" name="Average Sales / Record" fill="#0f766e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Location-Tier: Total Recorded Sales
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Metric: Total cumulative Item_Outlet_Sales by city tier
              </p>
              <div className="mt-3 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.location_tier_performance || []}
                    margin={{ top: 6, right: 8, left: 4, bottom: 12 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="location_type" interval={0} tick={AXIS_TICK} />
                    <YAxis
                      tickFormatter={formatAxisCurrency}
                      width={54}
                      tick={AXIS_TICK}
                    />
                    <Tooltip content={<AnalyticsChartTooltip />} />
                    <Bar dataKey="total_sales" name="Total Sales" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Item MRP vs Sales + Item Visibility vs Sales */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Item MRP vs Recorded Sales
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Pearson r = {summary.mrp_vs_sales_corr ?? "N/A"} (calculated across all{" "}
                {formatNumber(totalMatching)} matching rows) · Plot displays{" "}
                {formatNumber(mrpSample.length)} sampled rows · Item_MRP is not verified selling price
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 8, right: 16, left: 10, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis
                      type="number"
                      dataKey="mrp"
                      name="Item MRP"
                      tickFormatter={(v) => `₹${Math.round(v)}`}
                      tick={AXIS_TICK}
                      label={{
                        value: "Item MRP (₹)",
                        position: "insideBottom",
                        offset: -12,
                        ...AXIS_LABEL_STYLE,
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="total_sales"
                      name="Recorded Sales"
                      tickFormatter={formatAxisCurrency}
                      width={62}
                      tick={AXIS_TICK}
                      label={{
                        value: "Recorded Sales (₹)",
                        angle: -90,
                        position: "insideLeft",
                        offset: -2,
                        ...AXIS_LABEL_STYLE,
                      }}
                    />
                    <Tooltip cursor={{ strokeDasharray: "3 3" }} content={<ScatterPlotTooltip xMode="mrp" />} />
                    <Scatter name="SKU-Outlet" data={mrpSample} fill="#d97706" />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Item Visibility vs Recorded Sales
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Pearson r = {data.visibility_analysis?.visibility_vs_sales_corr ?? "N/A"} (calculated across all{" "}
                {formatNumber(totalMatching)} matching rows) · Plot displays{" "}
                {formatNumber(visSample.length)} sampled rows · Zero-visibility rows:{" "}
                {formatNumber(data.visibility_analysis?.zero_visibility_count ?? 0)}
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 8, right: 16, left: 10, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis
                      type="number"
                      dataKey="visibility"
                      name="Item Visibility"
                      tickFormatter={(v) => Number(v).toFixed(2)}
                      tick={AXIS_TICK}
                      label={{
                        value: "Item Visibility (Display Share)",
                        position: "insideBottom",
                        offset: -12,
                        ...AXIS_LABEL_STYLE,
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="total_sales"
                      name="Recorded Sales"
                      tickFormatter={formatAxisCurrency}
                      width={62}
                      tick={AXIS_TICK}
                      label={{
                        value: "Recorded Sales (₹)",
                        angle: -90,
                        position: "insideLeft",
                        offset: -2,
                        ...AXIS_LABEL_STYLE,
                      }}
                    />
                    <Tooltip cursor={{ strokeDasharray: "3 3" }} content={<ScatterPlotTooltip xMode="visibility" />} />
                    <Scatter name="Visibility Sample" data={visSample} fill="#0d9488" />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Sales Distribution Histogram */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Sales Distribution Histogram
            </h3>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Frequency distribution of Item_Outlet_Sales across all {formatNumber(totalMatching)} matching records
            </p>
            <div className="mt-2 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.sales_distribution || []}
                  margin={{ top: 8, right: 16, left: 12, bottom: 34 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis
                    dataKey="range_label"
                    interval={0}
                    angle={-20}
                    textAnchor="end"
                    height={56}
                    tickFormatter={formatBinLabel}
                    tick={{ fontSize: 10, fill: "#64748b" }}
                    label={{
                      value: "Recorded Sales Range (₹)",
                      position: "insideBottom",
                      offset: -20,
                      ...AXIS_LABEL_STYLE,
                    }}
                  />
                  <YAxis
                    tickFormatter={formatNumber}
                    width={62}
                    tick={AXIS_TICK}
                    label={{
                      value: "Number of Records",
                      angle: -90,
                      position: "insideLeft",
                      offset: 0,
                      ...AXIS_LABEL_STYLE,
                    }}
                  />
                  <Tooltip content={<AnalyticsChartTooltip metricType="histogram" />} />
                  <Bar dataKey="count" name="Record Count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Product Ranking Disclaimer + Top & Bottom Item_Identifiers */}
          <div className="space-y-4">
            <InfoCallout>
              <strong>Product Ranking Disclaimer:</strong> Product rankings below are based on total cumulative recorded sales and may be influenced by the number of outlets carrying each product (<code>Outlets</code> column).
            </InfoCallout>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {[
                {
                  title: "Top 10 Performing Item_Identifiers",
                  rows: data.top_products || [],
                  tone: "text-emerald-700 dark:text-emerald-400",
                },
                {
                  title: "Bottom 10 Performing Item_Identifiers",
                  rows: data.lowest_products || [],
                  tone: "text-rose-700 dark:text-rose-400",
                },
              ].map((panel) => (
                <div
                  key={panel.title}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{panel.title}</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
                      <thead className="bg-slate-50 dark:bg-slate-800">
                        <tr>
                          <th className="px-4 py-2.5 text-left">Item_Identifier</th>
                          <th className="px-4 py-2.5 text-left">Category</th>
                          <th className="px-4 py-2.5 text-right">Avg MRP</th>
                          <th className="px-4 py-2.5 text-right">Outlets</th>
                          <th className="px-4 py-2.5 text-right">Total Sales</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {panel.rows.map((r) => (
                          <tr key={r.sku_code} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="px-4 py-2 font-semibold">{r.sku_code}</td>
                            <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{r.category}</td>
                            <td className="px-4 py-2 text-right">{formatCurrency(r.avg_mrp)}</td>
                            <td className="px-4 py-2 text-right">{r.outlet_count}</td>
                            <td className={`px-4 py-2 text-right font-bold ${panel.tone}`}>
                              {formatCurrency(r.total_sales)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
