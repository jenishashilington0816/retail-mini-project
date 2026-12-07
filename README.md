# Comparative Retail Outlet Sales Analysis and Machine Learning-Based Sales Prediction of Big Mart Using Power BI

Full-stack business intelligence and machine learning analytics application focused exclusively on **Big Mart's 10 retail outlets, 1,559 unique products, 16 product categories, and 8,523 historical sales records**, built with **FastAPI**, **SQLAlchemy (SQLite)**, **scikit-learn / XGBoost**, **React (Vite)**, **Tailwind CSS**, **Recharts**, and **Power BI-ready exports**.

> **Project Scope Note:** This project compares **Big Mart outlets, store formats, outlet sizes, location tiers, and product categories** rather than separate retail companies because genuine comparable Reliance Retail data was unavailable. Unsuitable sample files (`Retail_sales_dataset_(1).xlsx`) and prior synthetic demonstration files are preserved separately in `archive/excluded_datasets/` and excluded from active analytics.

---

## 1. System Architecture

```text
retail mini project/
├── config.py                                      # Revised project title, paths & constants
├── requirements.txt                               # Exact pinned Python versions matching ML artifacts
├── README.md                                      # Project documentation
├── POWER_BI_INTEGRATION_GUIDE.md                  # Power BI Desktop import, Star Schema & DAX guide
├── dataset_analysis.txt                           # Initial dataset inspection report
│
├── archive/
│   ├── pre_scope_change_backup/                   # Checkpoint prior to scope pivot
│   └── excluded_datasets/                         # Archived synthetic/unsuitable files
│
├── data/
│   ├── raw/bigmart_dataset.csv                    # Unmodified raw Big Mart CSV (8,523 x 12)
│   ├── processed/                                 # Cleaned CSV, EDA summary, plots, ML feature importances & sample predictions
│   └── bigmart_outlet_upload_template.xlsx        # Big Mart CSV/Excel upload template
│
├── preprocessing/
│   ├── bigmart_preprocessing.py                   # Cleaning, validation, EDA & plots
│   ├── ml_transformers.py                         # Leak-free custom sklearn BaseEstimator/TransformerMixin
│   ├── template_generator.py                      # Generates bigmart_outlet_upload_template.xlsx
│   └── upload_mapper.py                           # Flexible CSV/Excel inspection, mapping & validation
│
├── database/
│   ├── models.py                                  # SQLAlchemy ORM schema (Retailer, Store, Product, ProductPrice, SalesRecord, DatasetUpload, MLModelEvaluation)
│   ├── session.py                                 # SQLite engine & non-destructive schema migration
│   ├── init_db.py                                 # Initial Big Mart SQLite loader
│   └── retail_sales.db                            # SQLite database (8,523 sales/prices, 1,559 SKUs, 10 outlets)
│
├── machine_learning/
│   ├── train_bigmart.py                           # 80/20 split + 5-fold CV training pipeline (zero leakage)
│   ├── prepare_model_artifacts.py                 # Companion LR/XGBoost artifacts & feature importances
│   └── models/
│       ├── best_bigmart_sales_model.joblib        # Saved Random Forest pipeline (Best Model)
│       ├── xgboost_model.joblib                   # Saved XGBoost pipeline
│       ├── linear_regression_model.joblib         # Saved Linear Regression pipeline
│       └── evaluation_results.json                # R², MAE, RMSE & CV metrics
│
├── backend/app/
│   ├── main.py                                    # FastAPI backend API + CORS + Swagger docs
│   ├── schemas.py                                 # Pydantic request/response models
│   └── services/
│       ├── comparison_engine.py                   # Big Mart outlet comparison, SKU MRP inspector & outlet MRP basket engine
│       └── analytics_service.py                   # Filtered SQLite analytics, ML insights, preview & Power BI exports
│
├── frontend/                                      # React 18 + Vite 5 + Tailwind CSS + Recharts + Lucide UI
│   ├── package.json
│   └── src/
│       ├── App.jsx                                # 9-page React Router configuration
│       ├── services/api.js                        # Centralized Axios client
│       ├── components/                            # Responsive sidebar Layout & KPI/status UI
│       └── pages/                                 # All 9 dashboard pages
│
└── tests/
    ├── test_phase2_suite.py                       # Preprocessing, DB, ML & upload regression tests
    └── test_phase3_comparison.py                  # Outlet comparison, MRP basket completeness & Power BI export tests
```

---

## 2. Dataset Description & Known Limitations

- **Source:** `data/raw/bigmart_dataset.csv` (`8,523` rows × `12` columns, `0` exact duplicate rows).
- **Coverage:** `1,559` unique `Item_Identifier` codes, `16` `Item_Type` categories, and `10` Big Mart outlets (`OUT010`, `OUT013`, `OUT017`, `OUT018`, `OUT019`, `OUT027`, `OUT035`, `OUT045`, `OUT046`, `OUT049`).
- **Missing / Disguised Values:** `1,463` missing `Item_Weight` in raw CSV (`4` SKUs have no recorded weight across any outlet), `2,410` missing `Outlet_Size` (`OUT010`, `OUT017`, `OUT045`), and `526` zero `Item_Visibility` entries.
- **Limitations Enforced Throughout the Application:**
  1. **No Verified Selling Price:** Only `Item_MRP` (mean `₹140.99`) is recorded; `Item_MRP` is never treated as a verified selling price or real-world discount/savings figure.
  2. **No Branded Product Names:** Products are represented strictly by anonymized `Item_Identifier` codes.
  3. **No Transaction Dates:** Monthly/yearly sales trends are omitted because no transaction timestamps exist (`Outlet_Establishment_Year` is store opening year only).
  4. **Gross Sales Only:** Recorded `Item_Outlet_Sales` (`₹1,85,91,125.41` total; `₹2,181.29` mean) does not represent operating costs, profit margins, or net business profitability.

---

## 3. Database Structure (`database/retail_sales.db`)

SQLite via SQLAlchemy ORM:
- `stores`: `10` Big Mart outlets (`store_code`, `store_type`, `store_size`, `location_type`, `establishment_year`).
- `products`: `1,559` unique SKUs (`sku_code`, `category`, `broad_category`, `fat_content`, `weight_value`).
- `product_prices`: `8,523` outlet-item pricing records (`mrp`, `is_selling_price_verified=False`, `price_basis='MRP_ONLY'`, `item_visibility`).
- `sales_records`: `8,523` recorded `Item_Outlet_Sales` entries (`total_sales`, `unit_mrp`, `source_dataset`).
- `ml_model_evaluations`: `3` evaluated regression model records (`Linear Regression`, `Random Forest`, `XGBoost`).
- `dataset_uploads`: Upload audit trail for validated CSV/Excel imports.

---

## 4. Machine Learning Methodology & Evaluation Results

- **Leak-Free Pipeline:** Train/test split (`80/20`, `6,818` train / `1,705` test, `random_state=42`) performed **before** preprocessing. Custom `BigMartFeaturePreprocessor` fits `Item_Weight` medians, positive `Item_Visibility` means, visibility ratios, and `Outlet_Size` modes strictly on `X_train` inside `sklearn.pipeline.Pipeline` (and inside each fold of 5-fold train CV).
- **Target:** `Item_Outlet_Sales` (continuous regression target; `R²` represents explained variance, not classification accuracy).

| Model | Test R² | Test MAE | Test RMSE | 5-Fold CV R² | 5-Fold CV RMSE | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Random Forest** | **0.6183** | **710.83** | **1018.61** | **0.5861** | **1104.46** | **Best Model** |
| XGBoost | 0.6029 | 727.22 | 1038.87 | 0.5799 | 1112.85 | Supported |
| Linear Regression | 0.5959 | 755.09 | 1048.02 | 0.5530 | 1148.26 | Supported |

---

## 5. Key FastAPI Endpoints (Port `8000`)

- `GET /health` & `GET /api/dashboard/summary` — Health check & Overview Dashboard KPIs/charts
- `GET /api/outlets/comparison` — Filterable comparison & ranking of Big Mart's 10 outlets
- `GET /api/analytics/sales` — Outlet, category, type, size, location tier, visibility, MRP, weight & fat content analytics
- `GET /api/mrp/products` & `POST /api/mrp/basket` — SKU MRP lookup & outlet basket completeness evaluator
- `GET /api/ml/models`, `GET /api/ml/options`, `POST /api/ml/predict` — Model metrics, feature importances & multi-model inference
- `GET /api/datasets/preview`, `GET /api/datasets/cleaned/download`, `GET /api/uploads/template`, `POST /api/uploads/inspect`, `POST /api/uploads/ingest`, `GET /api/uploads/quality`, `GET /api/uploads/history`
- `GET /api/reports/export` — CSV & Excel analytical exports + `powerbi_star_schema` workbook

---

## 6. Installation & Startup Commands (Any Windows Laptop)

Run all commands from the cloned/extracted **repository root folder** (`<repo-root>`).

### 1) Install Dependencies (Fresh Setup)
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt

cd frontend
npm.cmd install
Copy-Item .env.example .env -Force
cd ..
```

> **Environment & Production Build Notes:**
> - For local `npm.cmd run dev` / `npm.cmd run preview`, keep `VITE_API_BASE_URL=` empty in `frontend/.env` so Vite proxies `/api` and `/health` to `http://127.0.0.1:8000` seamlessly on both `http://localhost:5173` and `http://127.0.0.1:5173`.
> - For standalone cross-origin production builds, set `VITE_API_BASE_URL=https://your-backend-host` in `frontend/.env.production` before running `npm.cmd run build`.

### 2) Start Backend Server (Terminal 1, from `<repo-root>`)
```powershell
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3) Start Frontend Server (Terminal 2, from `<repo-root>\frontend`)
```powershell
npm.cmd run dev
```

- **Website URL:** `http://localhost:5173` (or `http://127.0.0.1:5173`)
- **Swagger API Docs:** `http://127.0.0.1:8000/docs`
- **Power BI Project:** Open `pbip_workspace/mini project.pbip` in Power BI Desktop and configure `ProjectRootPath` via **Transform Data → Edit Parameters** (see [POWER_BI_INTEGRATION_GUIDE.md](POWER_BI_INTEGRATION_GUIDE.md)).

---

## 7. Testing Commands

```powershell
python -m pytest tests/test_phase2_suite.py tests/test_phase3_comparison.py -v -o faulthandler_timeout=60
```

Frontend production build check (from `<repo-root>\frontend`):
```powershell
npm.cmd run build
```
