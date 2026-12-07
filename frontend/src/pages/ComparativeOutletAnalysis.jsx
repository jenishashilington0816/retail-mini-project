import React, { useEffect, useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, ArrowDownRight, Award, FilterX, Info } from "lucide-react";
import {
  ErrorBanner,
  formatAxisCurrency,
  formatCurrency,
  InfoCallout,
  KpiCard,
  LoadingSpinner,
  PageHeader,
} from "../components/CommonUI";
import { extractApiError, fetchOutletComparison } from "../services/api";

const AXIS_TICK = { fontSize: 11, fill: "#64748b" };
const GRID_STROKE = "rgba(148, 163, 184, 0.25)";

function OutletChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800">
      <p className="mb-1 font-semibold text-slate-900 dark:text-white">
        {label}
        {row?.outlet_type ? ` (${row.outlet_type})` : ""}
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
          <span className="font-semibold">{formatCurrency(entry.value)}</span>
        </p>
      ))}
    </div>
  );
}

export default function ComparativeOutletAnalysis() {
  const [filters, setFilters] = useState({
    outlet_type: "",
    location_type: "",
    outlet_size: "",
  });
  const [sortBy, setSortBy] = useState("total_sales_desc");
  const [selectedOutlets, setSelectedOutlets] = useState(["OUT027", "OUT049", "OUT010"]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadOutlets(activeFilters) {
    setLoading(true);
    setError("");
    try {
      const res = await fetchOutletComparison(activeFilters);
      setData(res);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOutlets(filters);
  }, [filters]);

  const sortedOutlets = useMemo(() => {
    const list = [...(data?.outlets || [])];
    list.sort((a, b) => {
      if (sortBy === "total_sales_desc") return b.total_sales - a.total_sales;
      if (sortBy === "avg_sales_desc") return b.avg_sales_per_record - a.avg_sales_per_record;
      if (sortBy === "products_desc") return b.unique_products - a.unique_products;
      if (sortBy === "mrp_desc") return b.avg_mrp - a.avg_mrp;
      if (sortBy === "year_asc") return (a.establishment_year || 0) - (b.establishment_year || 0);
      return 0;
    });
    return list;
  }, [data, sortBy]);

  const sideBySide = useMemo(() => {
    const all = data?.outlets || [];
    return all.filter((o) => selectedOutlets.includes(o.outlet_code));
  }, [data, selectedOutlets]);

  function toggleOutletSelection(code) {
    setSelectedOutlets((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  function handleResetFilters() {
    setFilters({ outlet_type: "", location_type: "", outlet_size: "" });
    setSortBy("total_sales_desc");
  }

  if (loading && !data) return <LoadingSpinner label="Comparing Big Mart outlets..." />;
  if (error && !data) return <ErrorBanner message={error} onRetry={() => loadOutlets(filters)} />;

  const highlights = data?.highlights || {};
  const opts = data?.filter_options || {};
  const availableOutlets = data?.outlets || [];
  const hasActiveFilters = Boolean(
    filters.outlet_type || filters.location_type || filters.outlet_size
  );
  const scopeBadgeText = hasActiveFilters
    ? `Filtered Outlets Only (${availableOutlets.length} matching outlet${
        availableOutlets.length === 1 ? "" : "s"
      })`
    : `All ${availableOutlets.length || 10} Big Mart Outlets`;

  const topTotal = highlights.highest_by_total_sales;
  const topAvg = highlights.highest_by_avg_sales;
  const lowTotal = highlights.lowest_by_total_sales;
  const lowAvg = highlights.lowest_by_avg_sales;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comparative Outlet Analysis"
        subtitle="Side-by-side comparison and ranking across Big Mart's 10 retail outlets"
      />

      {error && <ErrorBanner message={error} onRetry={() => loadOutlets(filters)} />}

      <InfoCallout>
        <strong>Analytical Disclaimer:</strong> {data?.profitability_note}
      </InfoCallout>

      {/* KPI Scope Indicator + Highest & Lowest Outlet Highlights */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Outlet Performance Highlights
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              hasActiveFilters
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                : "bg-blue-100 text-navy-800 dark:bg-blue-950/60 dark:text-blue-300"
            }`}
          >
            KPI Scope: {scopeBadgeText}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Highest Total Sales Outlet"
            value={topTotal?.outlet_code || "No match"}
            subtitle={
              topTotal
                ? `${topTotal.outlet_type} · ${formatCurrency(topTotal.value)}`
                : "No outlets match active filters"
            }
            icon={Award}
            tone="green"
          />
          <KpiCard
            title="Highest Avg Sales Outlet"
            value={topAvg?.outlet_code || "No match"}
            subtitle={
              topAvg
                ? `${formatCurrency(topAvg.value)} per record`
                : "No outlets match active filters"
            }
            icon={Award}
            tone="green"
          />
          <KpiCard
            title="Lowest Total Sales Outlet"
            value={lowTotal?.outlet_code || "No match"}
            subtitle={
              lowTotal
                ? `${lowTotal.outlet_type} · ${formatCurrency(lowTotal.value)}`
                : "No outlets match active filters"
            }
            icon={ArrowDownRight}
            tone="red"
          />
          <KpiCard
            title="Lowest Avg Sales Outlet"
            value={lowAvg?.outlet_code || "No match"}
            subtitle={
              lowAvg
                ? `${formatCurrency(lowAvg.value)} per record`
                : "No outlets match active filters"
            }
            icon={AlertCircle}
            tone="red"
          />
        </div>
      </div>

      {/* Filters + Sort */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 xl:grid-cols-12">
        <div className="xl:col-span-2">
          <label
            htmlFor="filter-outlet-type"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Outlet Type
          </label>
          <select
            id="filter-outlet-type"
            value={filters.outlet_type}
            onChange={(e) => setFilters((f) => ({ ...f, outlet_type: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Outlet Types</option>
            {(opts.outlet_types || []).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="xl:col-span-2">
          <label
            htmlFor="filter-location-tier"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Location Tier
          </label>
          <select
            id="filter-location-tier"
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

        <div className="xl:col-span-2">
          <label
            htmlFor="filter-outlet-size"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Outlet Size
          </label>
          <select
            id="filter-outlet-size"
            value={filters.outlet_size}
            onChange={(e) => setFilters((f) => ({ ...f, outlet_size: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="">All Outlet Sizes</option>
            {(opts.outlet_sizes || []).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2 xl:col-span-4">
          <label
            htmlFor="sort-outlets-by"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            Ranking &amp; Sort Order
          </label>
          <select
            id="sort-outlets-by"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="total_sales_desc">Total Sales (High to Low)</option>
            <option value="avg_sales_desc">Average Sales / Record (High to Low)</option>
            <option value="products_desc">Unique Products / SKUs (High to Low)</option>
            <option value="mrp_desc">Average Item MRP (High to Low)</option>
            <option value="year_asc">Establishment Year (Oldest First)</option>
          </select>
        </div>

        <div className="flex items-end sm:col-span-2 xl:col-span-2">
          <button
            onClick={handleResetFilters}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <FilterX className="h-3.5 w-3.5" />
            Reset Filters
          </button>
        </div>
      </div>

      {/* Ranking Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Outlet Ranking Table ({sortedOutlets.length}{" "}
            {sortedOutlets.length === 1 ? "outlet" : "outlets"})
          </h3>
          {loading && (
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Updating...
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800 sm:text-sm">
            <thead className="bg-navy-900 text-xs uppercase tracking-wider text-slate-100">
              <tr>
                <th className="px-4 py-3 text-left">Rank</th>
                <th className="px-4 py-3 text-left">Outlet</th>
                <th className="px-4 py-3 text-left">Outlet Type</th>
                <th className="px-4 py-3 text-left">Location Tier</th>
                <th className="px-4 py-3 text-left">Size</th>
                <th className="px-4 py-3 text-right">Est. Year</th>
                <th className="px-4 py-3 text-right">Unique SKUs</th>
                <th className="px-4 py-3 text-right">Avg MRP</th>
                <th className="px-4 py-3 text-right">Avg Sales</th>
                <th className="px-4 py-3 text-right">Total Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedOutlets.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    No outlets match the selected filter combination. Click Reset Filters to view all 10 outlets.
                  </td>
                </tr>
              ) : (
                sortedOutlets.map((o) => {
                  const isTop = o.outlet_code === highlights.highest_by_total_sales?.outlet_code;
                  const isLow = o.outlet_code === highlights.lowest_by_total_sales?.outlet_code;
                  return (
                    <tr key={o.outlet_code} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-bold">#{o.sales_rank}</td>
                      <td className="px-4 py-3 font-bold text-navy-700 dark:text-blue-300">
                        {o.outlet_code}
                      </td>
                      <td className="px-4 py-3">{o.outlet_type}</td>
                      <td className="px-4 py-3">{o.location_type}</td>
                      <td className="px-4 py-3">{o.outlet_size}</td>
                      <td className="px-4 py-3 text-right">{o.establishment_year}</td>
                      <td className="px-4 py-3 text-right">{o.unique_products}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(o.avg_mrp)}</td>
                      <td className="px-4 py-3 text-right font-medium">
                        {formatCurrency(o.avg_sales_per_record)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold ${
                          isTop
                            ? "text-emerald-700 dark:text-emerald-400"
                            : isLow
                            ? "text-rose-700 dark:text-rose-400"
                            : ""
                        }`}
                      >
                        {formatCurrency(o.total_sales)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Side-by-Side Comparison Selector + Dual-Axis Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Side-by-Side Outlet Selector
            </h3>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setSelectedOutlets(availableOutlets.map((o) => o.outlet_code))}
                disabled={availableOutlets.length === 0}
                className="rounded border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => setSelectedOutlets([])}
                disabled={selectedOutlets.length === 0}
                className="rounded border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Clear
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select two or more outlets to compare directly ({sideBySide.length} shown):
          </p>

          <div className="flex flex-wrap gap-2">
            {availableOutlets.map((o) => {
              const active = selectedOutlets.includes(o.outlet_code);
              return (
                <button
                  key={o.outlet_code}
                  type="button"
                  onClick={() => toggleOutletSelection(o.outlet_code)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-navy-700 text-white"
                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {o.outlet_code}
                </button>
              );
            })}
          </div>

          {sideBySide.length === 0 ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>
                {availableOutlets.length === 0
                  ? "No outlets match the active filters."
                  : "No outlets selected. Click one or more outlet codes above to inspect side-by-side metrics."}
              </span>
            </div>
          ) : (
            <>
              {sideBySide.length === 1 && (
                <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/70 p-2.5 text-xs text-navy-800 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    1 outlet selected ({sideBySide[0].outlet_code}). Select at least one more outlet above for a side-by-side comparison.
                  </span>
                </div>
              )}
              <div className="space-y-2 pt-1">
                {sideBySide.map((o) => (
                  <div
                    key={o.outlet_code}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-navy-700 dark:text-blue-300">
                        {o.outlet_code} ({o.outlet_type})
                      </span>
                      <span className="font-bold">{formatCurrency(o.total_sales)}</span>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">
                      Avg Sales: {formatCurrency(o.avg_sales_per_record)} · SKUs: {o.unique_products} · Avg MRP:{" "}
                      {formatCurrency(o.avg_mrp)} · {o.location_type} · Size: {o.outlet_size}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Selected Outlets: Total Sales &amp; Average Sales Comparison
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Total sales (left axis) &amp; average sales per record (right axis)
          </p>

          {sideBySide.length === 0 ? (
            <div className="flex h-72 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
              <Info className="mb-2 h-6 w-6 text-slate-400" />
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                No outlets available for comparison chart
              </p>
              <p className="mt-1 max-w-sm">
                {availableOutlets.length === 0
                  ? "Adjust or reset your filters above to display matching Big Mart outlets."
                  : "Select one or more outlets on the left to compare Total Sales and Average Sales per Record."}
              </p>
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={sideBySide} margin={{ top: 8, right: 12, left: 4, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
                  <XAxis
                    dataKey="outlet_code"
                    interval={0}
                    angle={sideBySide.length > 6 ? -25 : 0}
                    textAnchor={sideBySide.length > 6 ? "end" : "middle"}
                    height={sideBySide.length > 6 ? 48 : 32}
                    tick={AXIS_TICK}
                  />
                  <YAxis
                    yAxisId="total"
                    tickFormatter={formatAxisCurrency}
                    width={58}
                    tick={AXIS_TICK}
                  />
                  <YAxis
                    yAxisId="avg"
                    orientation="right"
                    tickFormatter={formatAxisCurrency}
                    width={58}
                    tick={AXIS_TICK}
                  />
                  <Tooltip content={<OutletChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    yAxisId="total"
                    dataKey="total_sales"
                    name="Total Sales"
                    fill="#1e3a8a"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={64}
                  />
                  <Line
                    yAxisId="avg"
                    type="monotone"
                    dataKey="avg_sales_per_record"
                    name="Average Sales / Record"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#f59e0b" }}
                    activeDot={{ r: 6 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
