import React from "react";
import { InfoCallout, PageHeader } from "../components/CommonUI";

export default function AboutProject() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="About Project"
        subtitle="Comparative Retail Outlet Sales Analysis and Machine Learning-Based Sales Prediction of Big Mart Using Power BI"
      />

      <InfoCallout>
        <strong>Scope Clarification:</strong> This project analyzes and compares Big Mart's 10 retail outlets, 1,559 SKUs, and 16 product categories using the verified 8,523-row Big Mart dataset because genuine comparable Reliance Retail data was unavailable.
      </InfoCallout>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">Abstract &amp; Problem Statement</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Retail chains face wide sales variance across store formats, city tiers, and product categories. Without rigorous data validation and leak-free modeling, outlet benchmarks and MRP-based pricing decisions can easily be distorted. This platform provides full-stack analytical exploration across Big Mart's 10 outlets, enforces strict separation between <code>Item_MRP</code> and selling prices, trains reproducible ML regressors, and exports Star Schema tables for Power BI.
          </p>

          <h4 className="mt-4 text-sm font-bold">Project Objectives</h4>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
            <li>Compare sales across Big Mart outlets, types, sizes, location tiers, and categories.</li>
            <li>Analyze SKU visibility, weight, fat content, and Item_MRP distributions honestly.</li>
            <li>Build leak-free Linear Regression, Random Forest, and XGBoost models evaluated via R², MAE, and RMSE.</li>
            <li>Generate clean CSV and Excel Star Schema tables ready for Microsoft Power BI Desktop.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">Methodology &amp; System Architecture</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <li><strong>Storage Layer:</strong> SQLite database via SQLAlchemy ORM (stores 10 outlets, 1,559 SKUs, 8,523 prices, 8,523 sales records, and 3 ML evaluations).</li>
            <li><strong>Preprocessing Layer:</strong> Standardizes fat content labels and broad categories while keeping missing weights/sizes unfabricated in storage; ML imputers fit strictly on <code>X_train</code> inside scikit-learn Pipelines.</li>
            <li><strong>Machine Learning Layer:</strong> 80/20 train-test split + 5-fold train CV using Random Forest (Best: Test R² 0.6183, RMSE 1018.61), XGBoost (R² 0.6029), and Linear Regression (R² 0.5959).</li>
            <li><strong>API &amp; Presentation Layer:</strong> FastAPI REST backend serving React 18, Vite, Tailwind CSS, and Recharts interactive dashboards + Power BI Excel/CSV exporters.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">Dataset Description &amp; Limitations</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <li><strong>Dataset:</strong> <code>bigmart_dataset.csv</code> (8,523 rows × 12 columns; 1,559 unique <code>Item_Identifier</code>s across 10 outlets).</li>
            <li><strong>MRP vs Selling Price:</strong> Only <code>Item_MRP</code> exists; no verified selling price or discount column is present.</li>
            <li><strong>No Dates / Time Series:</strong> No transaction timestamps exist (<code>Outlet_Establishment_Year</code> is opening year only), so monthly/yearly sales trends are omitted.</li>
            <li><strong>Missing &amp; Zero Values:</strong> 1,463 missing <code>Item_Weight</code>, 2,410 missing <code>Outlet_Size</code>, and 526 zero <code>Item_Visibility</code> entries.</li>
            <li><strong>No Profitability Claims:</strong> Recorded gross sales do not capture operating costs, margins, or net profit.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-bold text-navy-800 dark:text-blue-300">Technologies, Outcomes &amp; Future Enhancements</h3>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            <strong>Stack:</strong> Python 3.15, FastAPI, Uvicorn, SQLAlchemy, SQLite, Pandas, scikit-learn, XGBoost, Joblib, OpenPyXL, React 18, Vite, Tailwind CSS, Recharts, Axios, Microsoft Power BI Desktop.
          </p>
          <h4 className="mt-3 text-sm font-bold">Expected Outcomes</h4>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Interactive identification of high-performing store formats (e.g., Supermarket Type3 <code>OUT027</code>), category revenue drivers, SKU MRP coverage across outlets, and reproducible ML sales estimates.
          </p>
          <h4 className="mt-3 text-sm font-bold">Future Enhancements</h4>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-600 dark:text-slate-300">
            <li>Integrate transaction timestamps for true seasonal/monthly forecasting.</li>
            <li>Add verified point-of-sale selling prices and cost-of-goods data for margin analytics.</li>
            <li>Extend multi-retailer benchmarking if verified comparable datasets become available.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
