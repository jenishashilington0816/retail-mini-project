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
import { AlertCircle, ArrowDownRight, Award, FilterX } from "lucide-react";
import {
  ErrorBanner,
  formatCurrency,
  InfoCallout,
  KpiCard,
  LoadingSpinner,
  PageHeader,
} from "../components/CommonUI";
import { extractApiError, fetchOutletComparison } from "../services/api";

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

  if (loading) return <LoadingSpinner label="Comparing Big Mart outlets..." />;
  if (error) return <ErrorBanner message={error} onRetry={() => loadOutlets(filters)} />;

  const highlights = data?.highlights || {};
  const opts = data?.filter_options || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comparative Outlet Analysis"
        subtitle="Side-by-side comparison and ranking across Big Mart's 10 retail outlets"
      />

      <InfoCallout>
        <strong>Analytical Disclaimer:</strong> {data?.profitability_note}
      </InfoCallout>

      {/* Highest & Lowest Outlet Highlights */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Highest Total Sales Outlet"
          value={highlights.highest_by_total_sales?.outlet_code || "—"}
          subtitle={`${highlights.highest_by_total_sales?.outlet_type || ""} · ${formatCurrency(
            highlights.highest_by_total_sales?.value
          )}`}
          icon={Award}
          tone="green"
        />
        <KpiCard
          title="Highest Avg Sales Outlet"
          value={highlights.highest_by_avg_sales?.outlet_code || "—"}
          subtitle={`${formatCurrency(highlights.highest_by_avg_sales?.value)} per record`}
          icon={Award}
          tone="green"
        />
        <KpiCard
          title="Lowest Total Sales Outlet"
          value={highlights.lowest_by_total_sales?.outlet_code || "—"}
          subtitle={`${highlights.lowest_by_total_sales?.outlet_type || ""} · ${formatCurrency(
            highlights.lowest_by_total_sales?.value
          )}`}
          icon={ArrowDownRight}
          tone="red"
        />
        <KpiCard
          title="Lowest Avg Sales Outlet"
          value={highlights.lowest_by_avg_sales?.outlet_code || "—"}
          subtitle={`${formatCurrency(highlights.lowest_by_avg_sales?.value)} per record`}
          icon={AlertCircle}
          tone="red"
        />
      </div>

      {/* Filters + Sort */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-5">
        <select
          value={filters.outlet_type}
          onChange={(e) => setFilters((f) => ({ ...f, outlet_type: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Outlet Types</option>
          {(opts.outlet_types || []).map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>

        <select
          value={filters.location_type}
          onChange={(e) => setFilters((f) => ({ ...f, location_type: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Location Tiers</option>
          {(opts.location_types || []).map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>

        <select
          value={filters.outlet_size}
          onChange={(e) => setFilters((f) => ({ ...f, outlet_size: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Outlet Sizes</option>
          {(opts.outlet_sizes || []).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="total_sales_desc">Rank: Total Sales (High → Low)</option>
          <option value="avg_sales_desc">Rank: Avg Sales (High → Low)</option>
          <option value="products_desc">Rank: Unique Products</option>
          <option value="mrp_desc">Rank: Average MRP</option>
          <option value="year_asc">Sort: Establishment Year</option>
        </select>

        <button
          onClick={() => setFilters({ outlet_type: "", location_type: "", outlet_size: "" })}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <FilterX className="h-3.5 w-3.5" />
          Reset Filters
        </button>
      </div>

      {/* Ranking Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Outlet Ranking Table ({sortedOutlets.length} outlets)
          </h3>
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
              {sortedOutlets.map((o) => {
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
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Side-by-Side Comparison Selector + Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Side-by-Side Outlet Selector
          </h3>
          <p className="text-xs text-slate-500">
            Select two or more outlets to compare directly:
          </p>
          <div className="flex flex-wrap gap-2">
            {(data?.outlets || []).map((o) => {
              const active = selectedOutlets.includes(o.outlet_code);
              return (
                <button
                  key={o.outlet_code}
                  onClick={() => toggleOutletSelection(o.outlet_code)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-navy-700 text-white"
                      : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {o.outlet_code}
                </button>
              );
            })}
          </div>

          <div className="space-y-2 pt-2">
            {sideBySide.map((o) => (
              <div
                key={o.outlet_code}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60"
              >
                <div className="flex items-center justify-between">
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
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Selected Outlets: Total Sales &amp; Average Sales Comparison
          </h3>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sideBySide}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="outlet_code" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Legend />
                <Bar dataKey="total_sales" name="Total Sales" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avg_sales_per_record" name="Avg Sales / Record" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
