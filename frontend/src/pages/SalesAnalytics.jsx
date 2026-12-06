import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FilterX } from "lucide-react";
import {
  ErrorBanner,
  formatCurrency,
  formatNumber,
  InfoCallout,
  KpiCard,
  LoadingSpinner,
  PageHeader,
} from "../components/CommonUI";
import { extractApiError, fetchSalesAnalytics } from "../services/api";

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

  if (loading) return <LoadingSpinner label="Querying Big Mart sales analytics..." />;
  if (error) return <ErrorBanner message={error} onRetry={() => loadAnalytics(filters)} />;
  if (!data) return null;

  const opts = data.filter_options || {};
  const summary = data.summary || {};

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Analytics"
        subtitle="Outlet-wise, category-wise, format, size, location tier, visibility, MRP, and distribution analysis"
      />

      {data.time_series_note && <InfoCallout>{data.time_series_note}</InfoCallout>}

      {/* Multi-field Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-6">
        <select
          value={filters.category}
          onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Item Types</option>
          {(opts.categories || []).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={filters.outlet_type}
          onChange={(e) => setFilters((f) => ({ ...f, outlet_type: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Outlet Types</option>
          {(opts.outlet_types || []).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={filters.location_type}
          onChange={(e) => setFilters((f) => ({ ...f, location_type: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Location Tiers</option>
          {(opts.location_types || []).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={filters.outlet_size}
          onChange={(e) => setFilters((f) => ({ ...f, outlet_size: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Outlet Sizes</option>
          {(opts.outlet_sizes || []).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={filters.broad_category}
          onChange={(e) => setFilters((f) => ({ ...f, broad_category: e.target.value }))}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        >
          <option value="">All Broad Categories</option>
          {(opts.broad_categories || []).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <button
          onClick={() =>
            setFilters({
              category: "",
              outlet_type: "",
              location_type: "",
              outlet_size: "",
              broad_category: "",
            })
          }
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <FilterX className="h-3.5 w-3.5" />
          Reset Filters
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard title="Total Sales" value={formatCurrency(summary.total_sales)} />
        <KpiCard title="Average Sales" value={formatCurrency(summary.average_sales)} />
        <KpiCard title="Median Sales" value={formatCurrency(summary.median_sales)} />
        <KpiCard
          title="Mean Item MRP"
          value={formatCurrency(summary.mean_mrp)}
          subtitle={`Corr(MRP, Sales) = ${summary.mrp_vs_sales_corr ?? "—"}`}
        />
        <KpiCard title="Filtered Records" value={formatNumber(summary.record_count)} />
      </div>

      {/* Outlet-wise & Category-wise */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold">Outlet-wise Sales</h3>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.outlet_performance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="store_code" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Legend />
                <Bar dataKey="total_sales" name="Total Sales" fill="#1e3a8a" />
                <Bar dataKey="avg_sales" name="Avg Sales" fill="#0d9488" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold">Category-wise Sales (Top 10)</h3>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(data.category_performance || []).slice(0, 10)} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="category" type="category" width={125} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Bar dataKey="total_sales" name="Total Sales" fill="#2563eb" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Outlet Type, Outlet Size, Location Tier */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold">Outlet-Type Performance</h3>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.outlet_type_performance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="outlet_type" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Bar dataKey="avg_sales" name="Avg Sales" fill="#1e40af" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold">Outlet-Size Performance</h3>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.outlet_size_performance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="outlet_size" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Bar dataKey="avg_sales" name="Avg Sales" fill="#0f766e" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-bold">Location-Tier Performance</h3>
          <div className="mt-3 h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.location_tier_performance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="location_type" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Bar dataKey="total_sales" name="Total Sales" fill="#4f46e5" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Item MRP vs Sales + Item Visibility vs Sales */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold">Item MRP vs Recorded Sales</h3>
          <p className="mb-3 text-xs text-slate-500">
            Pearson correlation = {summary.mrp_vs_sales_corr ?? "—"} (Item_MRP is not verified selling price)
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" dataKey="mrp" name="Item MRP" tick={{ fontSize: 11 }} />
                <YAxis type="number" dataKey="total_sales" name="Sales" tick={{ fontSize: 11 }} />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                <Scatter name="SKU-Outlet" data={data.mrp_scatter_sample || []} fill="#d97706" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold">Item Visibility vs Recorded Sales</h3>
          <p className="mb-3 text-xs text-slate-500">
            Pearson correlation = {data.visibility_analysis?.visibility_vs_sales_corr ?? "—"} · Zero visibility rows:{" "}
            {data.visibility_analysis?.zero_visibility_count ?? 0}
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" dataKey="visibility" name="Visibility" tick={{ fontSize: 11 }} />
                <YAxis type="number" dataKey="total_sales" name="Sales" tick={{ fontSize: 11 }} />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                <Scatter
                  name="Visibility Sample"
                  data={data.visibility_analysis?.visibility_scatter_sample || []}
                  fill="#0d9488"
                />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sales Distribution Histogram */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-base font-bold">Sales Distribution Histogram</h3>
        <div className="mt-4 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.sales_distribution || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="range_label" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" name="Record Count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top & Bottom Item_Identifiers */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {[
          { title: "Top 10 Performing Item_Identifiers", rows: data.top_products || [], tone: "text-emerald-700 dark:text-emerald-400" },
          { title: "Bottom 10 Performing Item_Identifiers", rows: data.lowest_products || [], tone: "text-rose-700 dark:text-rose-400" },
        ].map((panel) => (
          <div key={panel.title} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-sm font-bold">{panel.title}</h3>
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
                    <tr key={r.sku_code}>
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
  );
}
