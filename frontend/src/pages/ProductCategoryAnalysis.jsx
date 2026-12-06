import React, { useEffect, useState } from "react";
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
import { Eye, Package, Scale, Tag } from "lucide-react";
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

export default function ProductCategoryAnalysis() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await fetchSalesAnalytics({});
        setData(res);
      } catch (err) {
        setError(extractApiError(err));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <LoadingSpinner label="Loading product and category analytics..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const categories = data.category_performance || [];
  const fatAnalysis = data.fat_content_analysis || [];
  const weight = data.weight_analysis || {};
  const vis = data.visibility_analysis || {};
  const topProducts = data.top_products || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product and Category Analysis"
        subtitle="Big Mart Item_Type, Item_Fat_Content, Item_Weight, Item_Visibility, and top Item_Identifier performance"
      />

      <InfoCallout>
        Products are identified strictly by actual <code>Item_Identifier</code> codes (e.g., <code>FDY55</code>, <code>FDA15</code>). No fabricated branded product names or selling prices are introduced.
      </InfoCallout>

      {/* Weight, Visibility & Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Mean SKU Weight"
          value={weight.mean_weight ? `${weight.mean_weight}` : "—"}
          subtitle={`Range ${weight.min_weight}–${weight.max_weight} · ${weight.missing_count} unrecorded SKUs (1,463 raw nulls)`}
          icon={Scale}
        />
        <KpiCard
          title="Mean Item Visibility"
          value={vis.mean_visibility ?? "—"}
          subtitle={`Zero-visibility rows: ${formatNumber(vis.zero_visibility_count)}`}
          icon={Eye}
          tone="amber"
        />
        <KpiCard
          title="Weight vs Sales Corr"
          value={weight.weight_vs_sales_corr ?? "—"}
          subtitle="Near-zero linear correlation"
          icon={Package}
        />
        <KpiCard
          title="Visibility vs Sales Corr"
          value={vis.visibility_vs_sales_corr ?? "—"}
          subtitle="Slight negative correlation across outlets"
          icon={Tag}
        />
      </div>

      {/* Category Table + Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h3 className="text-base font-bold">Fat Content Analysis (Standardized)</h3>
          <p className="mb-3 text-xs text-slate-500">
            Includes Non-Edible classification for NC* non-consumable items
          </p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={fatAnalysis}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="fat_content" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Legend />
                <Bar dataKey="avg_sales" name="Avg Sales" fill="#1e3a8a" />
                <Bar dataKey="avg_mrp" name="Avg MRP" fill="#d97706" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 space-y-1.5 text-xs">
            {fatAnalysis.map((f) => (
              <div key={f.fat_content} className="flex justify-between border-t border-slate-100 pt-1.5 dark:border-slate-800">
                <span className="font-semibold">{f.fat_content}</span>
                <span>
                  {f.unique_products} SKUs · {formatNumber(f.record_count)} records · Total {formatCurrency(f.total_sales)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <h3 className="text-base font-bold">Item Weight Distribution &amp; Top Item_Identifiers</h3>
          <div className="mt-3 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weight.weight_bins || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="range_label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Record Count" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <h4 className="mt-4 text-sm font-bold">Top Performing Item_Identifiers</h4>
          <div className="mt-2 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left">Item_Identifier</th>
                  <th className="px-3 py-2 text-left">Item_Type</th>
                  <th className="px-3 py-2 text-right">Avg MRP</th>
                  <th className="px-3 py-2 text-right">Total Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {topProducts.slice(0, 6).map((p) => (
                  <tr key={p.sku_code}>
                    <td className="px-3 py-1.5 font-bold">{p.sku_code}</td>
                    <td className="px-3 py-1.5">{p.category}</td>
                    <td className="px-3 py-1.5 text-right">{formatCurrency(p.avg_mrp)}</td>
                    <td className="px-3 py-1.5 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(p.total_sales)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* All 16 Categories Full Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-base font-bold">Category-wise Performance Table ({categories.length} Item_Types)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
            <thead className="bg-navy-900 text-xs uppercase tracking-wider text-slate-100">
              <tr>
                <th className="px-4 py-3 text-left">Category (Item_Type)</th>
                <th className="px-4 py-3 text-right">Unique Products</th>
                <th className="px-4 py-3 text-right">Records</th>
                <th className="px-4 py-3 text-right">Average Category MRP</th>
                <th className="px-4 py-3 text-right">Average Sales</th>
                <th className="px-4 py-3 text-right">Total Recorded Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {categories.map((c) => (
                <tr key={c.category} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-2.5 font-medium">{c.category}</td>
                  <td className="px-4 py-2.5 text-right">{c.unique_products}</td>
                  <td className="px-4 py-2.5 text-right">{c.record_count}</td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(c.avg_mrp)}</td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(c.avg_sales)}</td>
                  <td className="px-4 py-2.5 text-right font-bold text-navy-700 dark:text-blue-300">
                    {formatCurrency(c.total_sales)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
