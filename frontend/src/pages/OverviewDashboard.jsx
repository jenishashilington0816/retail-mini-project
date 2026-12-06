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
  formatCurrency,
  formatNumber,
  KpiCard,
  LoadingSpinner,
  PageHeader,
} from "../components/CommonUI";
import { extractApiError, fetchDashboardSummary } from "../services/api";

export default function OverviewDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");
    try {
      const res = await fetchDashboardSummary();
      setData(res);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  if (loading) return <LoadingSpinner label="Loading Big Mart dashboard KPIs..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadData} />;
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
            onClick={loadData}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Data
          </button>
        }
      />

      {/* 8 Revised KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Recorded Outlet Sales"
          value={formatCurrency(kpis.total_outlet_sales)}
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
            Comparison across all 10 Big Mart outlets
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={outletSales}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="outlet_code" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Legend />
                <Bar dataKey="total_sales" name="Total Sales" fill="#1e3a8a" radius={[4, 4, 0, 0]} />
              </BarChart>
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
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={outletTypes}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="outlet_type" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Legend />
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
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categorySales.slice(0, 10)} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="category" type="category" width={125} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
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
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={mlSummary}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="model_name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="r2_score" name="Test R² Score" fill="#1e40af" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
