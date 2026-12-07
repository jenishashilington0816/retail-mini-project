# Microsoft Power BI Integration Guide

**Project:** Comparative Retail Outlet Sales Analysis and Machine Learning-Based Sales Prediction of Big Mart Using Power BI

> **Power BI Project (PBIP) Notice:** The active Power BI report is maintained in supported **PBIP / PBIR** format at [mini project.pbip](pbip_workspace/mini%20project.pbip) (3 pages: `13`, `13`, and `25` visuals). A pre-PBIP legacy `.pbix` archive is preserved at `archive/powerbi_backup/mini project.pbix.bak` (not served as a current build). To generate a single-file `.pbix` package containing the completed Comparative page, open `pbip_workspace/mini project.pbip` in Power BI Desktop and choose **File → Save as → `mini project.pbix`**.

---

## 0. Portable Setup & Power Query Parameter (`ProjectRootPath`)

The active `pbip_workspace` contains:
- **Page 1:** `BigMart Sales Analysis` (`13` visuals)
- **Page 2:** `Reliance Retail Analysis` (`13` visuals)
- **Page 3:** `Comparative Retail Analysis` (`25` dark-themed visuals: BigMart Left / Reliance Right)
- **Existing Measures (`BigMart` entity):** `Total Sales`, `Average Sales`, `Total Products`, `Total Outlets`, `Total Records`, `Latest Gross Revenue`, `Latest EBITDA`, `Total Reliance Stores`, `Total Grocery Listings`, `Average Grocery Price`, `Average Discount`.

### Opening & Refreshing on Another Laptop
1. Open [mini project.pbip](pbip_workspace/mini%20project.pbip) in **Power BI Desktop** (cached model visuals load immediately).
2. Before clicking **Refresh**, configure the repository folder parameter so Power Query reads directly from `data/raw/` inside your local folder:
   - In Power BI Desktop: **Home → Transform data → Edit parameters**.
   - Set **`ProjectRootPath`** to your local repository path (e.g., `D:\Projects\retail mini project` or `C:\Users\<username>\Documents\retail mini project`).
   - Click **OK → Apply changes**. Both `BigMart` (`data\raw\bigmart_dataset.csv`) and Reliance tables (`data\raw\reliance_retail_dataset.xlsx`) update dynamically.
3. Optional PBIR regeneration (from the project root):
   ```powershell
   python scripts/complete_pbir_comparative_page.py --pbip-dir "pbip_workspace\mini project.Report"
   ```
4. To export a single-file `.pbix` for sharing or download on `/reports`, click **File → Save as → `.pbix`** in Power BI Desktop and save `mini project.pbix` in the project root (or `pbip_workspace/`).

### Option B: Minimum Manual Layout Steps in Power BI Desktop
1. Select **Comparative Retail Analysis** (`1920×1080`), set **Canvas background** color to `#0B1120` (0% transparency).
2. Set card visual backgrounds to `#1E293B` with `#334155` rounded borders (`8 px`).
3. **Left Side (`x = 20..935`) — BigMart Historical Sales:**
   - Top row 5 KPI cards: `Total Sales`, `Average Sales`, `Total Products`, `Total Outlets`, `Total Records`.
   - Charts: Clustered Column (`Outlet_Type` vs `Total Sales`), Clustered Bar (`Item_Type` vs `Total Sales`), Donut (`Outlet_Location_Type` vs `Total Sales`).
   - Insight Textbox explaining: `8,523` historical records, `Item_MRP` only (no verified selling price), no transaction dates.
4. **Right Side (`x = 985..1900`) — Reliance Retail Financials & JioMart Listings:**
   - Top row 5 KPI cards: `Latest Gross Revenue`, `Latest EBITDA`, `Total Reliance Stores`, `Average Grocery Price`, `Average Discount`.
   - Charts: Clustered Column (`Retail_Financials[Fiscal_Year]` vs `Gross_Revenue_INR_Crore` & `EBITDA_INR_Crore`), Clustered Column (`Grocery_Prices[Category]` vs `Average Grocery Price`), Line Chart (`Fiscal_Year` vs `Stores`).
   - Insight Textbox explaining: RIL verified FY24–26 segment totals (`₹3,71,085 Cr` FY25-26 Gross Revenue, `20,160` stores) & public JioMart listing snapshot (`30` SKUs retrieved `2026-12-06`; `Reference_Price_INR` is not verified MRP).
5. **Bottom Banner:** Explicitly warn that BigMart item-outlet sales, Reliance corporate segment revenue (`INR Crore`), and public JioMart grocery listing prices are non-comparable on a single numeric axis.

### Option C: Optional Live Embed in the React Website
1. Open `pbip_workspace/mini project.pbip` in Power BI Desktop and publish it to **Power BI Service** (`app.powerbi.com`).
2. Copy the HTTPS Embed URL (`File → Embed report`).
3. Open `http://localhost:5173/reports` (or `http://127.0.0.1:5173/reports`) → paste the URL into **Optional Power BI Service Embed** → click **Load Embed**. (Without a published HTTPS URL, the Reports page uses the built-in React Companion Dashboard instead.)

---

## 1. Exporting Power BI-Ready Datasets

Open **Reports and Power BI Integration** (`http://localhost:5173/reports`) or call the FastAPI backend (`/api/reports/export?report_type=...&format=csv|xlsx`):

| Export Report Type | Formats | Contents |
| :--- | :---: | :--- |
| `powerbi_star_schema` | `.xlsx` | Multi-sheet Star Schema (`Dim_Outlets`, `Dim_Products`, `Fact_Sales`, `Fact_ML_Evaluations`, `Fact_ML_Predictions`) |
| `cleaned_bigmart` | CSV / XLSX | Standardized 8,523-row Big Mart dataset preserving honest `NULL`s and `Selling_Price = NULL` |
| `outlet_analytics` / `outlet_comparison` | CSV / XLSX | Ranked metrics across all 10 Big Mart outlets |
| `category_summary` | CSV / XLSX | 16 `Item_Type` categories with unique SKUs, avg MRP, total & mean sales |
| `product_mrp_analysis` | CSV / XLSX | 1,559 unique `Item_Identifier`s with MRP range & outlet coverage |
| `location_tier_analysis` | CSV / XLSX | Tier 1, Tier 2, and Tier 3 aggregate store & sales metrics |
| `ml_evaluation` | CSV / XLSX | Regression R², MAE, RMSE, and 5-fold CV metrics across 3 models |
| `ml_actual_vs_predicted` | CSV / XLSX | 100 held-out test records comparing actual vs Random Forest predicted sales |

---

## 2. Importing Datasets into Power BI Desktop

1. Launch **Microsoft Power BI Desktop**.
2. Click **Get Data → Excel workbook** (for `powerbi_star_schema.xlsx`) or **Text/CSV** (for individual `.csv` tables).
3. Browse to your exported file and click **Open**.
4. In the **Navigator** dialog, select:
   - `Dim_Outlets`
   - `Dim_Products`
   - `Fact_Sales`
   - `Fact_ML_Evaluations`
   - `Fact_ML_Predictions`
5. Click **Transform Data** to open **Power Query Editor**:
   - Set numeric decimal types on `item_mrp`, `item_outlet_sales`, `item_visibility`, `weight_value`, `r2_score`, `mae`, `rmse`, `actual_sales`, `predicted_sales`.
   - Set whole integer type on `store_id`, `product_id`, `sales_id`, `establishment_year`.
   - Set True/False boolean type on `is_selling_price_verified` and `is_best_model`.
   - Verify `"Missing"` text label is retained cleanly in `Dim_Outlets[outlet_size]` for `OUT010`, `OUT017`, `OUT045`.
6. Click **Close & Apply**.

---

## 3. Establishing Table Relationships (Star Schema)

Open **Model view** in Power BI Desktop and confirm or create these single-direction (`One-to-Many`, `1:*`) relationships:

```text
Dim_Outlets[store_id]    (1) ────────► (*) Fact_Sales[store_id]
Dim_Products[product_id] (1) ────────► (*) Fact_Sales[product_id]
```

- Keep `Fact_ML_Evaluations` and `Fact_ML_Predictions` standalone (or link `Fact_ML_Predictions[Outlet_Identifier]` → `Dim_Outlets[outlet_code]` with `Many-to-One`, `*:1` if cross-filtering predictions by outlet).
- Keep cross-filter direction **Single** (`Dimension → Fact`) to prevent ambiguous filter paths.

---

## 4. Creating Essential DAX Measures

Right-click `Fact_Sales` → **New Measure** and add:

```dax
Total Outlet Sales =
SUM(Fact_Sales[item_outlet_sales])

Average Sales Per Record =
AVERAGE(Fact_Sales[item_outlet_sales])

Total Unique SKUs =
DISTINCTCOUNT(Fact_Sales[product_id])

Total Outlets =
DISTINCTCOUNT(Dim_Outlets[outlet_code])

Average Product MRP (Not Selling Price) =
AVERAGE(Fact_Sales[item_mrp])

Mean Item Visibility =
AVERAGE(Fact_Sales[item_visibility])

Highest Outlet Sales =
MAXX(
    ALLSELECTED(Dim_Outlets[outlet_code]),
    [Total Outlet Sales]
)

Best ML Model R2 =
CALCULATE(
    MAX(Fact_ML_Evaluations[r2_score]),
    Fact_ML_Evaluations[is_best_model] = TRUE()
)
```

---

## 5. Recommended Power BI Dashboard Pages & Visuals

### Page 1: Executive KPI & Outlet Comparison Dashboard
- **KPI Cards:** `Total Outlet Sales` (`₹18.59M`), `Total Unique SKUs` (`1,559`), `Total Outlets` (`10`), `Average Sales Per Record` (`₹2,181.29`), `Average Product MRP (Not Selling Price)` (`₹140.99`).
- **Visuals:**
  - Clustered Bar Chart: `Dim_Outlets[outlet_code]` vs `[Total Outlet Sales]` (highlight `OUT027` Supermarket Type3).
  - Clustered Column Chart: `Dim_Outlets[outlet_type]` vs `[Average Sales Per Record]`.
  - Matrix Table: `outlet_code`, `outlet_type`, `location_type`, `outlet_size`, `establishment_year`, `[Total Unique SKUs]`, `[Total Outlet Sales]`, `[Average Sales Per Record]`.

### Page 2: Category & Product Analysis Dashboard
- **Visuals:**
  - Horizontal Bar Chart: `Dim_Products[category]` vs `[Total Outlet Sales]` & `[Average Product MRP (Not Selling Price)]`.
  - Donut / Column Chart: `Dim_Products[fat_content]` (`Low Fat`, `Regular`, `Non-Edible`) vs `[Total Outlet Sales]`.
  - Scatter Chart: `Fact_Sales[item_mrp]` (X-axis) vs `Fact_Sales[item_outlet_sales]` (Y-axis) colored by `Dim_Outlets[outlet_type]`.
  - Top-N Filter Table: Top 10 `Dim_Products[sku_code]` (`Item_Identifier`) by `[Total Outlet Sales]`.

### Page 3: ML Model Evaluation & Predictions Dashboard
- **Visuals:**
  - Card: `Best ML Model R2` (`0.6183` — `Random Forest`).
  - Clustered Column Chart: `Fact_ML_Evaluations[model_name]` vs `r2_score`, `mae`, and `rmse`.
  - Scatter Chart: `Fact_ML_Predictions[actual_sales]` (X-axis) vs `Fact_ML_Predictions[predicted_sales]` (Y-axis).

---

## 6. Slicers, Interactive Filters & Data Refresh

- **Recommended Slicers:** Add persistent slicers at the top/left of each report page for:
  - `Dim_Outlets[outlet_type]`
  - `Dim_Outlets[location_type]` (`Tier 1`, `Tier 2`, `Tier 3`)
  - `Dim_Outlets[outlet_size]`
  - `Dim_Products[category]` and `Dim_Products[broad_category]`
- **Refreshing Data:** After uploading new Big Mart CSV/Excel records through the web platform's **Dataset Management** page, re-download `powerbi_star_schema.xlsx` to overwrite the local file path used by Power BI Desktop and click **Home → Refresh** in Power BI Desktop.
