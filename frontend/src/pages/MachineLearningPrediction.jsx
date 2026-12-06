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
import { Award, BrainCircuit, Sparkles } from "lucide-react";
import {
  ErrorBanner,
  formatCurrency,
  InfoCallout,
  LoadingSpinner,
  PageHeader,
} from "../components/CommonUI";
import {
  extractApiError,
  fetchMLModels,
  fetchMLOptions,
  predictBigMartSales,
} from "../services/api";

export default function MachineLearningPrediction() {
  const [modelsData, setModelsData] = useState(null);
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    model_name: "Random Forest",
    Item_Identifier: "FDA15",
    Item_Weight: "9.3",
    Item_Fat_Content: "Low Fat",
    Item_Visibility: "0.016",
    Item_Type: "Dairy",
    Item_MRP: "249.81",
    Outlet_Identifier: "OUT049",
    Outlet_Establishment_Year: 1999,
    Outlet_Size: "Medium",
    Outlet_Location_Type: "Tier 1",
    Outlet_Type: "Supermarket Type1",
  });
  const [formError, setFormError] = useState("");
  const [predicting, setPredicting] = useState(false);
  const [prediction, setPrediction] = useState(null);

  useEffect(() => {
    async function loadML() {
      setLoading(true);
      setError("");
      try {
        const [mRes, oRes] = await Promise.all([fetchMLModels(), fetchMLOptions()]);
        setModelsData(mRes);
        setOptions(oRes);
      } catch (err) {
        setError(extractApiError(err));
      } finally {
        setLoading(false);
      }
    }
    loadML();
  }, []);

  function handleOutletChange(outletId) {
    const matched = (options?.outlets || []).find((o) => o.Outlet_Identifier === outletId);
    if (matched) {
      setForm((prev) => ({
        ...prev,
        Outlet_Identifier: matched.Outlet_Identifier,
        Outlet_Establishment_Year: matched.Outlet_Establishment_Year || 1999,
        Outlet_Size: matched.Outlet_Size || "",
        Outlet_Location_Type: matched.Outlet_Location_Type || "Tier 1",
        Outlet_Type: matched.Outlet_Type || "Supermarket Type1",
      }));
    } else {
      setForm((prev) => ({ ...prev, Outlet_Identifier: outletId }));
    }
  }

  function handleSkuPick(sku) {
    const matched = (options?.sample_skus || []).find((s) => s.Item_Identifier === sku);
    if (matched) {
      setForm((prev) => ({
        ...prev,
        Item_Identifier: matched.Item_Identifier,
        Item_Type: matched.Item_Type || prev.Item_Type,
        Item_Weight:
          matched.Item_Weight !== null && matched.Item_Weight !== undefined
            ? String(matched.Item_Weight)
            : "",
        Item_Fat_Content: matched.Item_Fat_Content === "Regular" ? "Regular" : "Low Fat",
      }));
    }
  }

  async function handlePredict(e) {
    e.preventDefault();
    setFormError("");
    setPrediction(null);

    const mrpVal = Number(form.Item_MRP);
    const visVal = Number(form.Item_Visibility);
    const wtVal = form.Item_Weight === "" ? null : Number(form.Item_Weight);

    if (!form.Item_Identifier.trim()) {
      setFormError("Item_Identifier is required.");
      return;
    }
    if (Number.isNaN(mrpVal) || mrpVal <= 0) {
      setFormError("Item_MRP must be greater than 0.");
      return;
    }
    if (Number.isNaN(visVal) || visVal < 0 || visVal > 1) {
      setFormError("Item_Visibility must be between 0 and 1.");
      return;
    }
    if (wtVal !== null && (Number.isNaN(wtVal) || wtVal < 0)) {
      setFormError("Item_Weight must be non-negative if provided.");
      return;
    }

    setPredicting(true);
    try {
      const payload = {
        model_name: form.model_name,
        Item_Identifier: form.Item_Identifier.trim(),
        Item_Weight: wtVal,
        Item_Fat_Content: form.Item_Fat_Content,
        Item_Visibility: visVal,
        Item_Type: form.Item_Type,
        Item_MRP: mrpVal,
        Outlet_Identifier: form.Outlet_Identifier,
        Outlet_Establishment_Year: Number(form.Outlet_Establishment_Year),
        Outlet_Size: form.Outlet_Size === "" ? null : form.Outlet_Size,
        Outlet_Location_Type: form.Outlet_Location_Type,
        Outlet_Type: form.Outlet_Type,
      };
      const res = await predictBigMartSales(payload);
      setPrediction(res);
    } catch (err) {
      setFormError(extractApiError(err));
    } finally {
      setPredicting(false);
    }
  }

  if (loading) return <LoadingSpinner label="Loading Big Mart ML evaluation & models..." />;
  if (error) return <ErrorBanner message={error} />;

  const models = modelsData?.models || [];
  const bestModel = models.find((m) => m.is_best_model);
  const selectedModelMetrics = models.find((m) => m.model_name === form.model_name) || bestModel;
  const actualVsPred = modelsData?.actual_vs_predicted || [];
  const featureImp = modelsData?.feature_importance?.[form.model_name] || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Machine Learning Sales Prediction"
        subtitle="Predict Big Mart Item_Outlet_Sales using leak-free Linear Regression, Random Forest, and XGBoost pipelines"
      />

      <InfoCallout>
        <strong>Methodology Note:</strong> All preprocessing (weight medians, positive visibility means, outlet size modes, one-hot encoding, and scaling) is fitted strictly on <code>X_train</code> (80%, 6,818 rows) and evaluated on held-out <code>X_test</code> (20%, 1,705 rows). <strong>R² measures explained variance in regression (not classification accuracy).</strong> Predictions estimate historical item-outlet sales from item/outlet attributes and are not future time-series forecasts.
      </InfoCallout>

      {/* Model Evaluation Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {models.map((m) => {
          const isSelected = m.model_name === form.model_name;
          return (
            <div
              key={m.model_name}
              onClick={() => setForm((prev) => ({ ...prev, model_name: m.model_name }))}
              className={`cursor-pointer rounded-xl border p-5 shadow-sm transition-all ${
                isSelected
                  ? "border-navy-700 ring-2 ring-navy-700/20 dark:border-blue-400"
                  : m.is_best_model
                  ? "border-emerald-400 bg-emerald-50/40 dark:border-emerald-700 dark:bg-emerald-950/20"
                  : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{m.model_name}</h3>
                {m.is_best_model && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    <Award className="h-3 w-3" /> Best Model
                  </span>
                )}
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg bg-slate-100/80 p-2.5 dark:bg-slate-800">
                  <dt className="text-slate-500">Test R²</dt>
                  <dd className="mt-1 text-base font-bold text-navy-700 dark:text-blue-300">{m.r2_score}</dd>
                </div>
                <div className="rounded-lg bg-slate-100/80 p-2.5 dark:bg-slate-800">
                  <dt className="text-slate-500">MAE</dt>
                  <dd className="mt-1 text-base font-bold">{m.mae}</dd>
                </div>
                <div className="rounded-lg bg-slate-100/80 p-2.5 dark:bg-slate-800">
                  <dt className="text-slate-500">RMSE</dt>
                  <dd className="mt-1 text-base font-bold">{m.rmse}</dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                5-Fold Train CV R²: <strong>{m.cv_r2_mean}</strong> · CV RMSE: <strong>{m.cv_rmse_mean}</strong>
              </p>
            </div>
          );
        })}
      </div>

      {/* Interactive Prediction Form + Actual vs Predicted */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handlePredict}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <BrainCircuit className="h-5 w-5 text-navy-700 dark:text-blue-400" />
              Sales Estimation Form
            </h3>
            {options?.sample_skus?.length > 0 && (
              <select
                onChange={(e) => handleSkuPick(e.target.value)}
                defaultValue=""
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="" disabled>Autofill sample SKU...</option>
                {options.sample_skus.slice(0, 15).map((s) => (
                  <option key={s.Item_Identifier} value={s.Item_Identifier}>
                    {s.Item_Identifier} ({s.Item_Type})
                  </option>
                ))}
              </select>
            )}
          </div>

          {formError && <ErrorBanner message={formError} />}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Select Regression Model</label>
              <select
                value={form.model_name}
                onChange={(e) => setForm({ ...form, model_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="Random Forest">Random Forest (Best Model — R² 0.6183)</option>
                <option value="XGBoost">XGBoost (R² 0.6029)</option>
                <option value="Linear Regression">Linear Regression (R² 0.5959)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Item Identifier</label>
              <input
                type="text"
                value={form.Item_Identifier}
                onChange={(e) => setForm({ ...form, Item_Identifier: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Item MRP (₹)</label>
              <input
                type="number"
                step="0.01"
                value={form.Item_MRP}
                onChange={(e) => setForm({ ...form, Item_MRP: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Item Type</label>
              <select
                value={form.Item_Type}
                onChange={(e) => setForm({ ...form, Item_Type: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {(options?.item_types || ["Dairy"]).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Fat Content</label>
              <select
                value={form.Item_Fat_Content}
                onChange={(e) => setForm({ ...form, Item_Fat_Content: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="Low Fat">Low Fat</option>
                <option value="Regular">Regular</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Item Weight (optional)</label>
              <input
                type="number"
                step="0.01"
                placeholder="Blank = train-only imputation"
                value={form.Item_Weight}
                onChange={(e) => setForm({ ...form, Item_Weight: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Item Visibility (0 to 1)</label>
              <input
                type="number"
                step="0.001"
                value={form.Item_Visibility}
                onChange={(e) => setForm({ ...form, Item_Visibility: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Outlet Identifier</label>
              <select
                value={form.Outlet_Identifier}
                onChange={(e) => handleOutletChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {(options?.outlets || []).map((o) => (
                  <option key={o.Outlet_Identifier} value={o.Outlet_Identifier}>
                    {o.Outlet_Identifier} — {o.Outlet_Type} ({o.Outlet_Location_Type})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Outlet Attributes</label>
              <input
                type="text"
                readOnly
                value={`${form.Outlet_Type} · ${form.Outlet_Size || "Missing"} · Est. ${form.Outlet_Establishment_Year}`}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={predicting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {predicting ? "Running Regression Model..." : `Predict Sales (${form.model_name})`}
          </button>

          {prediction && (
            <div className="rounded-xl border border-blue-300 bg-blue-50/70 p-4 dark:border-blue-800 dark:bg-blue-950/30">
              <p className="text-xs font-bold uppercase tracking-wider text-navy-700 dark:text-blue-300">
                Estimated Item_Outlet_Sales (Not Future Time-Series Forecast)
              </p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(prediction.predicted_sales)}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Model: <strong>{prediction.model_used}</strong> (R² = {selectedModelMetrics?.r2_score}, MAE = {selectedModelMetrics?.mae}, RMSE = {selectedModelMetrics?.rmse})
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{prediction.note}</p>
            </div>
          )}
        </form>

        {/* Right Column: Actual vs Predicted + Model Comparison */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Actual vs Predicted Sales ({bestModel?.model_name || "Random Forest"})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              100 sampled held-out test records (R² = {bestModel?.r2_score}, RMSE = {bestModel?.rmse})
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" dataKey="actual_sales" name="Actual Sales" tick={{ fontSize: 11 }} />
                <YAxis type="number" dataKey="predicted_sales" name="Predicted Sales" tick={{ fontSize: 11 }} />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                <Scatter name="Test Sample" data={actualVsPred} fill="#1e40af" />
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          <h4 className="text-sm font-bold">Model Error Comparison (RMSE &amp; MAE)</h4>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={models}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="model_name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="rmse" name="Test RMSE" fill="#1e3a8a" />
                <Bar dataKey="mae" name="Test MAE" fill="#0d9488" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Feature Importance Section */}
      {featureImp.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Top Feature Importances — {form.model_name}
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            {form.model_name === "Linear Regression"
              ? "Normalized absolute standardized regression coefficients (top 15 features)"
              : "Gini / Gain feature importance weights from the fitted pipeline (top 15 features)"}
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={featureImp} layout="vertical" margin={{ left: 90 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="feature" type="category" width={200} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="importance" name="Importance" fill="#2563eb" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
