import React, { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowDown, ArrowUp, ArrowUpDown, Eye, FilterX, Info, Package, Scale, Tag } from "lucide-react";
import {
  ErrorBanner,
  formatAxisCurrency,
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

function ProductChartTooltip({ active, payload, label, mode = "currency" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800">
      <p className="mb-1 font-semibold text-slate-900 dark:text-white">
        {mode === "weight" ? `Weight Bin: ${label} (Unit Unspecified)` : label}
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
            {mode === "weight"
              ? `${formatNumber(entry.value)} sales records`
              : formatCurrency(entry.value)}
          </span>
        </p>
      ))}
    </div>
  );
}

export default function ProductCategoryAnalysis() {
  const [filters, setFilters] = useState({
    category: "",
    fat_content: "",
    outlet_type: "",
    location_type: "",
  });
  const [catSort, setCatSort] = useState({ key: "total_sales", dir: "desc" });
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
      fat_content: "",
      outlet_type: "",
      location_type: "",
    });
  }

  function toggleCategorySort(key) {
    setCatSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "desc" ? "asc" : "desc" }
        : { key, dir: "desc" }
    );
  }

  const sortedCategories = useMemo(() => {
    const list = [...(data?.category_performance || [])];
    const mult = catSort.dir === "asc" ? 1 : -1;
    list.sort((a, b) => {
      const av = Number(a?.[catSort.key] ?? 0);
      const bv = Number(b?.[catSort.key] ?? 0);
      return (av - bv) * mult;
    });
    return list;
  }, [data, catSort]);

  if (loading && !data) return <LoadingSpinner label="Loading product and category analytics..." />;
  if (error && !data) return <ErrorBanner message={error} onRetry={() => loadAnalytics(filters)} />;
  if (!data) return null;

  const opts = data.filter_options || {};
  const summary = data.summary || {};
  const fatAnalysis = data.fat_content_analysis || [];
  const weight = data.weight_analysis || {};
  const vis = data.visibility_analysis || {};
  const topProducts = data.top_products || [];
  const hasActiveFilters = Boolean(
    filters.category || filters.fat_content || filters.outlet_type || filters.location_type
  );
  const isEmptyFiltered =
    data.status === "empty" ||
    data.status === "empty_filtered" ||
    (summary.record_count ?? 0) === 0;

  const filteredTotalSales = Number(summary.total_sales || 0);
  const skuMean = weight.sku_mean_weight ?? weight.mean_weight;
  const recordMean = weight.record_mean_weight ?? weight.mean_weight;
  const skuMissing = weight.sku_missing_count ?? weight.missing_count ?? 0;

  function renderSortIcon(colKey) {
    if (catSort.key !== colKey) return <ArrowUpDown className="inline h-3.5 w-3.5 opacity-60" />;
    return catSort.dir === "asc" ? (
      <ArrowUp className="inline h-3.5 w-3.5 text-blue-300" />
    ) : (
      <ArrowDown className="inline h-3.5 w-3.5 text-blue-300" />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product and Category Analysis"
        subtitle="Big Mart Item_Type, Item_Fat_Content, Item_Weight, Item_Visibility, and top Item_Identifier performance"
        actions={
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              hasActiveFilters
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                : "bg-blue-100 text-navy-800 dark:bg-blue-950/60 dark:text-blue-300"
            }`}
          >
            {hasActiveFilters
              ? `Filtered: ${formatNumber(summary.record_count)} records · ${formatNumber(
                  summary.unique_products
                )} SKUs`
              : `All ${formatNumber(summary.record_count)} Records · ${formatNumber(
                  summary.unique_products
                )} SKUs`}
          </span>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => loadAnalytics(filters)} />}

      <InfoCallout>
        Products are identified strictly by actual <code>Item_Identifier</code> codes (e.g., <code>FDY55</code>, <code>FDA15</code>). No fabricated branded product names or selling prices are introduced. Weight units are omitted because <code>bigmart_dataset.csv</code> does not specify weight units.
      </InfoCallout>

      {/* Interactive Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label
            htmlFor="pc-item-type"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Item Type
          </label>
          <select
            id="pc-item-type"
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
            htmlFor="pc-fat-content"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Fat Content (Standardized)
          </label>
          <select
            id="pc-fat-content"
            value={filters.fat_content}
            onChange={(e) => setFilters((f) => ({ ...f, fat_content: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Fat Content Classes</option>
            {(opts.fat_contents || []).map((fc) => (
              <option key={fc} value={fc}>{fc}</option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pc-outlet-type"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Outlet Type
          </label>
          <select
            id="pc-outlet-type"
            value={filters.outlet_type}
            onChange={(e) => setFilters((f) => ({ ...f, outlet_type: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Outlet Types</option>
            {(opts.outlet_types || []).map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pc-location-tier"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Location Tier
          </label>
          <select
            id="pc-location-tier"
            value={filters.location_type}
            onChange={(e) => setFilters((f) => ({ ...f, location_type: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Location Tiers</option>
            {(opts.location_types || []).map((t) => (
              <option key={t} value={t}>{t}</option>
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
              No Product or Category Records Match Active Filters
            </h3>
            <p className="mt-1 max-w-lg text-xs text-slate-600 dark:text-slate-300">
              {data.message ||
                "Try adjusting or resetting your filter selections (e.g., Non-Edible items appear only in Household, Health and Hygiene, and Others)."}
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
          {/* Weight, Visibility & Summary KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Mean SKU Weight"
              value={skuMean !== null && skuMean !== undefined ? `${skuMean}` : "N/A"}
              valueTooltip={
                skuMean !== null && skuMean !== undefined
                  ? `SKU-level mean (${formatNumber(weight.sku_non_null_count)} SKUs): ${skuMean} | Record-level mean (${formatNumber(weight.non_null_count)} records): ${recordMean}`
                  : ""
              }
              subtitle={
                skuMean !== null && skuMean !== undefined
                  ? `SKU range ${weight.min_weight}–${weight.max_weight} · Record mean ${recordMean} · ${skuMissing} unrecorded SKU(s)${
                      weight.raw_missing_weight_count !== null && weight.raw_missing_weight_count !== undefined
                        ? ` (${formatNumber(weight.raw_missing_weight_count)} raw CSV nulls)`
                        : ""
                    }`
                  : "All matching SKUs missing weight"
              }
              icon={Scale}
            />
            <KpiCard
              title="Mean Item Visibility"
              value={vis.mean_visibility ?? "N/A"}
              valueTooltip={
                vis.positive_mean_visibility !== null && vis.positive_mean_visibility !== undefined
                  ? `All ${formatNumber(vis.total_records_evaluated)} rows (incl. zeros): ${vis.mean_visibility} | Positive-only (${formatNumber(vis.positive_visibility_count)} rows): ${vis.positive_mean_visibility}`
                  : ""
              }
              subtitle={`Zero-visibility rows: ${formatNumber(vis.zero_visibility_count)} of ${formatNumber(vis.total_records_evaluated)} records`}
              icon={Eye}
              tone="amber"
            />
            <KpiCard
              title="Weight vs Sales Corr (r)"
              value={weight.weight_vs_sales_corr ?? "N/A"}
              subtitle={`Pairwise over ${formatNumber(weight.non_null_count)} SKU-resolved records (${formatNumber(weight.missing_count)} null rows dropped)`}
              icon={Package}
            />
            <KpiCard
              title="Visibility vs Sales Corr (r)"
              value={vis.visibility_vs_sales_corr ?? "N/A"}
              subtitle={`All ${formatNumber(vis.total_records_evaluated)} rows incl. zeros (${vis.positive_visibility_vs_sales_corr !== null && vis.positive_visibility_vs_sales_corr !== undefined ? `r = ${vis.positive_visibility_vs_sales_corr} excl. zeros` : "n/a"})`}
              icon={Tag}
            />
          </div>

          {/* Statistical Methodology Note */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
            <strong>SKU vs. Record Statistics &amp; Missing-Value Handling:</strong> In SQLite, cross-outlet SKU lookup resolves <code>Item_Weight</code> for <strong>{formatNumber(weight.sku_non_null_count)}</strong> of <strong>{formatNumber(weight.sku_total_count)}</strong> distinct SKUs (<strong>{formatNumber(weight.non_null_count)}</strong> records), leaving <strong>{formatNumber(skuMissing)}</strong> unrecorded SKU(s) (<strong>{formatNumber(weight.missing_count)}</strong> record(s)) whose weights never appeared at any outlet{weight.raw_missing_weight_count !== null && weight.raw_missing_weight_count !== undefined ? ` (vs. ${formatNumber(weight.raw_missing_weight_count)} raw NULL rows in data/raw/bigmart_dataset.csv)` : ""}. Weight Pearson correlation drops null weights pairwise; Visibility Pearson correlation evaluates all matching records including zero-visibility rows as <code>0.0</code>.
          </div>

          {/* Section 1: Dual-Axis Fat Content Chart + Separate Item Weight Distribution Chart */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Fat Content Analysis (Standardized)
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Average Sales / Record (left axis) vs Average Item MRP (right axis) · Includes Non-Edible for NC* SKUs
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fatAnalysis} margin={{ top: 8, right: 8, left: 4, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis dataKey="fat_content" interval={0} tick={AXIS_TICK} />
                    <YAxis
                      yAxisId="sales"
                      tickFormatter={formatAxisCurrency}
                      width={56}
                      tick={AXIS_TICK}
                    />
                    <YAxis
                      yAxisId="mrp"
                      orientation="right"
                      tickFormatter={formatAxisCurrency}
                      width={52}
                      tick={AXIS_TICK}
                    />
                    <Tooltip content={<ProductChartTooltip mode="currency" />} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      yAxisId="sales"
                      dataKey="avg_sales"
                      name="Average Sales / Record"
                      fill="#1e3a8a"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      yAxisId="mrp"
                      dataKey="avg_mrp"
                      name="Average Item MRP"
                      fill="#d97706"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-1.5 text-xs">
                {fatAnalysis.map((f) => (
                  <div
                    key={f.fat_content}
                    className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-1.5 dark:border-slate-800"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {f.fat_content}
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {formatNumber(f.unique_products)} SKUs · {formatNumber(f.record_count)} records · Total{" "}
                      {formatCurrency(f.total_sales)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Standalone Section: Item Weight Distribution Histogram */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Item Weight Distribution Histogram (Sales Records)
              </h3>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                Frequency represents <strong>sales records</strong> ({formatNumber(weight.non_null_count)} SKU-resolved records across {formatNumber(weight.sku_non_null_count)} SKUs; weight unit unspecified in dataset)
              </p>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={weight.weight_bins || []}
                    margin={{ top: 8, right: 12, left: 10, bottom: 26 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                    <XAxis
                      dataKey="range_label"
                      interval={0}
                      tick={AXIS_TICK}
                      label={{
                        value: "Item_Weight Range (Numeric — Unit Unspecified in Dataset)",
                        position: "insideBottom",
                        offset: -14,
                        ...AXIS_LABEL_STYLE,
                      }}
                    />
                    <YAxis
                      tickFormatter={formatNumber}
                      width={58}
                      tick={AXIS_TICK}
                      label={{
                        value: "Sales Record Count",
                        angle: -90,
                        position: "insideLeft",
                        offset: 0,
                        ...AXIS_LABEL_STYLE,
                      }}
                    />
                    <Tooltip content={<ProductChartTooltip mode="weight" />} />
                    <Bar dataKey="count" name="Sales Records" fill="#0d9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Standalone Section: Top Performing Item_Identifiers */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Top Performing Item_Identifiers (Top {Math.min(10, topProducts.length)})
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Max outlet coverage in filter: {formatNumber(summary.unique_outlets)} outlet(s)
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Note: Product rankings reflect cumulative total recorded sales and may be influenced by the number of outlets carrying each SKU (<code>Outlets</code> column).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800 sm:text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wider dark:bg-slate-800">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Item_Identifier</th>
                    <th className="px-4 py-2.5 text-left">Item_Type</th>
                    <th className="px-4 py-2.5 text-right">Outlets Carrying SKU</th>
                    <th className="px-4 py-2.5 text-right">Avg MRP</th>
                    <th className="px-4 py-2.5 text-right">Avg Sales / Outlet</th>
                    <th className="px-4 py-2.5 text-right">Total Recorded Sales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {topProducts.map((p) => (
                    <tr key={p.sku_code} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-bold text-navy-700 dark:text-blue-300">
                        {p.sku_code}
                      </td>
                      <td className="px-4 py-2.5">{p.category}</td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        {p.outlet_count} / {summary.unique_outlets}
                      </td>
                      <td className="px-4 py-2.5 text-right">{formatCurrency(p.avg_mrp)}</td>
                      <td className="px-4 py-2.5 text-right">{formatCurrency(p.avg_sales)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(p.total_sales)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* All Categories Full Sortable Table with Sales Share % */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Category-wise Performance Table ({sortedCategories.length} Item_Type
                  {sortedCategories.length === 1 ? "" : "s"})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Click sortable column headers or choose a sort order; Sales Share % uses filtered total sales ({formatCurrency(filteredTotalSales)})
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="cat-sort-select" className="font-semibold text-slate-600 dark:text-slate-300">
                  Sort by:
                </label>
                <select
                  id="cat-sort-select"
                  value={`${catSort.key}:${catSort.dir}`}
                  onChange={(e) => {
                    const [key, dir] = e.target.value.split(":");
                    setCatSort({ key, dir });
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="total_sales:desc">Total Sales (High to Low)</option>
                  <option value="total_sales:asc">Total Sales (Low to High)</option>
                  <option value="avg_sales:desc">Average Sales (High to Low)</option>
                  <option value="avg_sales:asc">Average Sales (Low to High)</option>
                  <option value="avg_mrp:desc">Average MRP (High to Low)</option>
                  <option value="avg_mrp:asc">Average MRP (Low to High)</option>
                  <option value="unique_products:desc">Unique Products (High to Low)</option>
                  <option value="unique_products:asc">Unique Products (Low to High)</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
                <thead className="bg-navy-900 text-xs uppercase tracking-wider text-slate-100">
                  <tr>
                    <th className="px-4 py-3 text-left">Category (Item_Type)</th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleCategorySort("unique_products")}
                        className="inline-flex items-center gap-1 uppercase hover:text-blue-200"
                      >
                        Unique Products {renderSortIcon("unique_products")}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Records</th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleCategorySort("avg_mrp")}
                        className="inline-flex items-center gap-1 uppercase hover:text-blue-200"
                      >
                        Average Category MRP {renderSortIcon("avg_mrp")}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleCategorySort("avg_sales")}
                        className="inline-flex items-center gap-1 uppercase hover:text-blue-200"
                      >
                        Average Sales {renderSortIcon("avg_sales")}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleCategorySort("total_sales")}
                        className="inline-flex items-center gap-1 uppercase hover:text-blue-200"
                      >
                        Total Recorded Sales {renderSortIcon("total_sales")}
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Sales Contribution %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedCategories.map((c) => {
                    const sharePct =
                      filteredTotalSales > 0 ? ((c.total_sales / filteredTotalSales) * 100).toFixed(2) : "0.00";
                    return (
                      <tr key={c.category} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-medium">{c.category}</td>
                        <td className="px-4 py-2.5 text-right">{formatNumber(c.unique_products)}</td>
                        <td className="px-4 py-2.5 text-right">{formatNumber(c.record_count)}</td>
                        <td className="px-4 py-2.5 text-right">{formatCurrency(c.avg_mrp)}</td>
                        <td className="px-4 py-2.5 text-right">{formatCurrency(c.avg_sales)}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-navy-700 dark:text-blue-300">
                          {formatCurrency(c.total_sales)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold text-slate-700 dark:text-slate-200">
                          {sharePct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
