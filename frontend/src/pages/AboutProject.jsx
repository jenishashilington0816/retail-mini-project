import React from "react";
import { ArrowRight, BarChart3, Cpu, Database, FileSpreadsheet, Layers } from "lucide-react";
import { InfoCallout, PageHeader } from "../components/CommonUI";

const ARCHITECTURE_LAYERS = [
  {
    step: "1. Data Sources",
    icon: FileSpreadsheet,
    tone: "border-blue-200 bg-blue-50/70 dark:border-blue-900 dark:bg-blue-950/30",
    items: [
      "Primary: data/raw/bigmart_dataset.csv (8,523 × 12 historical records)",
      "Supplementary: reliance_retail_dataset.xlsx (FY24–FY26 RIL financials & 30 JioMart listings)",
    ],
  },
  {
    step: "2. Preprocessing & SQLite",
    icon: Database,
    tone: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30",
    items: [
      "Standardizes labels & preserves raw nulls honestly in bigmart_cleaned.csv",
      "SQLite + SQLAlchemy: 10 outlets, 1,559 SKUs, 8,523 recorded MRP values, 8,523 sales records",
    ],
  },
  {
    step: "3. ML & FastAPI Backend",
    icon: Cpu,
    tone: "border-amber-200 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30",
    items: [
      "Leak-free Pipelines (X_train-only fit): Random Forest (R² 0.6183), XGBoost (0.6029), Linear Regression (0.5959)",
      "FastAPI 0.165.1 REST endpoints for analytics, duplicate-guarded uploads, ML inference & exports",
    ],
  },
  {
    step: "4. React UI & Power BI",
    icon: BarChart3,
    tone: "border-indigo-200 bg-indigo-50/70 dark:border-indigo-900 dark:bg-indigo-950/30",
    items: [
      "React 18 + Tailwind + Recharts 9-page analytics app & Companion Dashboard",
      "Power BI Desktop PBIP/PBIR (3 pages) + multi-sheet Star Schema .xlsx & optional HTTPS Service embed",
    ],
  },
];

export default function AboutProject() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="About Project"
        subtitle="Comparative Retail Outlet Sales Analysis and Machine Learning-Based Sales Prediction of Big Mart Using Power BI"
      />

      <InfoCallout>
        <strong>Scope Clarification:</strong> The primary analytical and ML scope evaluates Big Mart's 10 retail outlets, 1,559 unique <code>Item_Identifier</code> SKUs, and 16 product categories using the verified 8,523-row Big Mart dataset because genuine store-level Reliance Retail transaction data was unavailable. Verified RIL corporate segment financials (INR Crore) and 30 public JioMart pantry listings are included strictly as non-mixed supplementary analysis.
      </InfoCallout>

      {/* Responsive System Architecture Diagram */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-2">
          <Layers className="h-5 w-5 text-navy-700 dark:text-blue-400" />
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">
            End-to-End System Architecture
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {ARCHITECTURE_LAYERS.map((layer, idx) => {
            const Icon = layer.icon;
            return (
              <div key={layer.step} className="relative flex flex-col">
                <div className={`h-full rounded-xl border p-4 ${layer.tone}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-slate-800 dark:text-slate-100">
                      <Icon className="h-4 w-4 text-navy-700 dark:text-blue-300" />
                      {layer.step}
                    </span>
                    {idx < ARCHITECTURE_LAYERS.length - 1 && (
                      <ArrowRight className="hidden h-4 w-4 shrink-0 text-slate-400 xl:block" />
                    )}
                  </div>
                  <ul className="mt-2.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {layer.items.map((pt) => (
                      <li key={pt}>{pt}</li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">Abstract &amp; Problem Statement</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Retail chains face wide sales variance across store formats, city tiers, and product categories. Without rigorous data validation and leak-free modeling, outlet benchmarks and MRP-based pricing decisions can easily be distorted. This platform provides full-stack analytical exploration across Big Mart's 10 outlets, enforces strict separation between <code>Item_MRP</code> and selling prices, trains reproducible ML regressors, and integrates Power BI PBIP/PBIR reports and Star Schema exports.
          </p>

          <h4 className="mt-4 text-sm font-bold">Project Objectives</h4>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
            <li>Compare gross recorded sales across Big Mart outlets, outlet types, outlet sizes, location tiers, and product categories.</li>
            <li>Analyze SKU visibility, weight, standardized fat content, and Item_MRP distributions transparently.</li>
            <li>Build leak-free Linear Regression, Random Forest, and XGBoost models evaluated via R², MAE, and RMSE.</li>
            <li>Provide Power BI Desktop PBIP/PBIR dashboards, Star Schema exports, and an optional Power BI Service embed connector.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">
            Data Pipeline, Power BI &amp; Supplementary Reliance Scope
          </h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <li>
              <strong>Storage Layer:</strong> SQLite database via SQLAlchemy ORM containing 10 outlets, 1,559 SKUs, <strong>8,523 recorded MRP values</strong> (tagged <code>MRP_ONLY</code>), 8,523 sales records, and 3 ML model evaluations.
            </li>
            <li>
              <strong>Preprocessing &amp; ML Leakage Guard:</strong> Fat content labels and broad categories are standardized in <code>bigmart_cleaned.csv</code> while missing weights/sizes remain unfabricated in storage; ML imputers and encoders fit strictly on <code>X_train</code> (80%, 6,818 rows) and test on <code>X_test</code> (20%, 1,705 rows).
            </li>
            <li>
              <strong>Supplementary Reliance Retail Analysis:</strong> Verified Reliance Industries Ltd. annual report segment figures (FY24–FY26 in INR Crore) and 30 public JioMart listings provide macro retail context in Power BI and the Reports companion view without fabricating or mixing incompatible Big Mart sales figures.
            </li>
            <li>
              <strong>Power BI Desktop vs. Companion vs. Service Embed:</strong> <code>pbip_workspace/mini project.pbip</code> opens the 3-page PBIR dashboard in Power BI Desktop; the Reports page provides a built-in React companion view and an optional HTTPS iframe connector for Power BI Service embed URLs.
            </li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">Dataset Description &amp; Limitations</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <li><strong>Dataset:</strong> <code>bigmart_dataset.csv</code> (8,523 rows × 12 columns; 1,559 unique <code>Item_Identifier</code> SKUs across 10 outlets; currency assumed INR / ₹).</li>
            <li><strong>MRP vs Selling Price:</strong> Only <code>Item_MRP</code> exists; no verified selling price, discount, or cost-of-goods column is available.</li>
            <li><strong>No Dates / Time Series:</strong> No transaction timestamps exist (<code>Outlet_Establishment_Year</code> is opening year only), so monthly/yearly sales trends are omitted.</li>
            <li><strong>Missing &amp; Zero Values:</strong> 1,463 missing <code>Item_Weight</code> rows in raw CSV (4 SKUs unrecorded across all outlets), 2,410 missing <code>Outlet_Size</code> rows (<code>OUT010</code>, <code>OUT017</code>, <code>OUT045</code>), and 526 zero <code>Item_Visibility</code> entries. Weight units are unspecified in dataset documentation.</li>
            <li><strong>No Profitability Claims:</strong> Recorded gross <code>Item_Outlet_Sales</code> does not measure operating expense, margin, or net profitability.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">Verified Technologies, Outcomes &amp; Enhancements</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <strong>Backend &amp; ML Stack:</strong> Python 3.15.2, FastAPI 0.165.1, Uvicorn 0.55.0, Pydantic 2.14.4, SQLAlchemy 2.1.9, SQLite, Pandas 3.1.1, scikit-learn 1.9.1, XGBoost 3.4.1, Joblib 1.6.0, OpenPyXL 3.1.5.
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <strong>Frontend &amp; BI Stack:</strong> React 18.3.1, Vite 5.4.11, Tailwind CSS 3.4.15, Recharts 2.13.3, Axios 1.7.7, React Router 6.28.0, Lucide React 0.460.0, Microsoft Power BI Desktop (PBIP/PBIR).
          </p>
          <h4 className="mt-3 text-sm font-bold">Expected Outcomes</h4>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Interactive identification of outlet format performance (e.g., Supermarket Type3 <code>OUT027</code>), category revenue drivers, complete vs. incomplete MRP basket coverage across outlets, and reproducible ML sales estimates.
          </p>
          <h4 className="mt-3 text-sm font-bold">Future Enhancements</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
            <li>Integrate transaction timestamps for true seasonal/monthly forecasting.</li>
            <li>Add verified point-of-sale selling prices and cost-of-goods data for margin analytics.</li>
            <li>Extend multi-retailer benchmarking if verified comparable transaction datasets become available.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
