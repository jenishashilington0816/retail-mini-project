"""Real SQLite Big Mart analytics, ML insights, dataset preview, and Power BI-ready exports."""

import io
import json
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sqlalchemy.orm import Session

from backend.app.services.comparison_engine import (
    compare_product_mrp_across_outlets,
    run_outlet_comparison,
)
from config import (
    ACTUAL_VS_PRED_JSON,
    BEST_MODEL_PATH,
    BIGMART_CLEANED_CSV,
    BIGMART_EDA_JSON,
    BIGMART_RAW_CSV,
    ML_EVALUATION_JSON,
    ML_FEATURE_IMPORTANCE_JSON,
)
from database.models import (
    DatasetUpload,
    MLModelEvaluation,
    Product,
    ProductPrice,
    Retailer,
    SalesRecord,
    Store,
)


def _safe_median(values: list[float]) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    n = len(s)
    mid = n // 2
    if n % 2 == 1:
        return round(float(s[mid]), 2)
    return round(float((s[mid - 1] + s[mid]) / 2.0), 2)


def _safe_corr(series_a: pd.Series, series_b: pd.Series) -> float | None:
    valid = pd.DataFrame({"a": series_a, "b": series_b}).dropna()
    if len(valid) < 3 or valid["a"].std() == 0 or valid["b"].std() == 0:
        return None
    val = valid["a"].corr(valid["b"])
    return None if pd.isna(val) else round(float(val), 4)


def get_sales_analytics(
    db: Session,
    category: str | None = None,
    outlet_type: str | None = None,
    location_type: str | None = None,
    outlet_size: str | None = None,
    broad_category: str | None = None,
) -> dict[str, Any]:
    """Compute comprehensive filtered Big Mart analytics directly from SQLite."""
    retailer = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    if retailer is None:
        return {"status": "empty", "message": "Big Mart data not found.", "filter_options": {}}

    base_rows = (
        db.query(SalesRecord, Product, Store, ProductPrice.item_visibility)
        .join(Product, SalesRecord.product_id == Product.id)
        .join(Store, SalesRecord.store_id == Store.id)
        .outerjoin(
            ProductPrice,
            (ProductPrice.product_id == Product.id) & (ProductPrice.store_id == Store.id),
        )
        .filter(SalesRecord.retailer_id == retailer.id)
        .all()
    )

    if not base_rows:
        return {"status": "empty", "message": "No Big Mart sales records available.", "filter_options": {}}

    records = []
    for sr, p, s, vis in base_rows:
        records.append(
            {
                "sku_code": p.sku_code,
                "category": p.category or "Uncategorized",
                "broad_category": p.broad_category or "Other",
                "fat_content": p.fat_content or "Unknown",
                "weight_value": float(p.weight_value) if p.weight_value is not None else np.nan,
                "visibility": float(vis) if vis is not None else np.nan,
                "store_code": s.store_code,
                "outlet_type": s.store_type or "Unknown",
                "location_type": s.location_type or "Unknown",
                "outlet_size": s.store_size if s.store_size else "Missing",
                "establishment_year": s.establishment_year,
                "mrp": float(sr.unit_mrp) if sr.unit_mrp is not None else np.nan,
                "total_sales": float(sr.total_sales),
            }
        )

    df_all = pd.DataFrame(records)
    filter_options = {
        "categories": sorted(df_all["category"].dropna().unique().tolist()),
        "outlet_types": sorted(df_all["outlet_type"].dropna().unique().tolist()),
        "location_types": sorted(df_all["location_type"].dropna().unique().tolist()),
        "outlet_sizes": sorted(df_all["outlet_size"].dropna().unique().tolist()),
        "broad_categories": sorted(df_all["broad_category"].dropna().unique().tolist()),
    }

    df = df_all.copy()
    if category:
        df = df[df["category"] == category]
    if outlet_type:
        df = df[df["outlet_type"] == outlet_type]
    if location_type:
        df = df[df["location_type"] == location_type]
    if outlet_size:
        df = df[df["outlet_size"] == outlet_size]
    if broad_category:
        df = df[df["broad_category"] == broad_category]

    if df.empty:
        return {
            "retailer_code": "bigmart",
            "status": "empty_filtered",
            "message": "No records match the selected filters.",
            "time_series_available": False,
            "time_series_note": (
                "Monthly and yearly sales trends are omitted because bigmart_dataset.csv contains no transaction dates. "
                "Outlet_Establishment_Year represents store opening year, not a sales date."
            ),
            "filter_options": filter_options,
            "summary": {
                "record_count": 0,
                "unique_products": 0,
                "unique_outlets": 0,
                "unique_categories": 0,
                "total_sales": 0.0,
                "average_sales": 0.0,
                "median_sales": 0.0,
                "min_sales": 0.0,
                "max_sales": 0.0,
                "mean_mrp": None,
            },
            "category_performance": [],
            "outlet_performance": [],
            "outlet_type_performance": [],
            "outlet_size_performance": [],
            "location_tier_performance": [],
            "fat_content_analysis": [],
            "weight_analysis": {},
            "visibility_analysis": {},
            "top_products": [],
            "lowest_products": [],
            "sales_distribution": [],
            "mrp_analysis": [],
            "mrp_scatter_sample": [],
        }

    sales_vals = df["total_sales"].tolist()
    mrp_non_null = df["mrp"].dropna()
    summary = {
        "record_count": int(len(df)),
        "unique_products": int(df["sku_code"].nunique()),
        "unique_outlets": int(df["store_code"].nunique()),
        "unique_categories": int(df["category"].nunique()),
        "total_sales": round(float(df["total_sales"].sum()), 2),
        "average_sales": round(float(df["total_sales"].mean()), 2),
        "median_sales": _safe_median(sales_vals),
        "min_sales": round(float(df["total_sales"].min()), 2),
        "max_sales": round(float(df["total_sales"].max()), 2),
        "mean_mrp": round(float(mrp_non_null.mean()), 2) if len(mrp_non_null) else None,
        "mrp_vs_sales_corr": _safe_corr(df["mrp"], df["total_sales"]),
        "verified_selling_price_available": False,
    }

    cat_perf = (
        df.groupby("category", as_index=False)
        .agg(
            record_count=("total_sales", "count"),
            unique_products=("sku_code", "nunique"),
            total_sales=("total_sales", "sum"),
            avg_sales=("total_sales", "mean"),
            avg_mrp=("mrp", "mean"),
        )
        .sort_values("total_sales", ascending=False)
        .round(2)
        .to_dict(orient="records")
    )

    outlet_perf = (
        df.groupby(["store_code", "outlet_type", "location_type", "outlet_size", "establishment_year"], as_index=False)
        .agg(
            record_count=("total_sales", "count"),
            unique_products=("sku_code", "nunique"),
            total_sales=("total_sales", "sum"),
            avg_sales=("total_sales", "mean"),
            avg_mrp=("mrp", "mean"),
        )
        .sort_values("total_sales", ascending=False)
        .round(2)
        .to_dict(orient="records")
    )

    outlet_type_perf = (
        df.groupby("outlet_type", as_index=False)
        .agg(
            outlet_count=("store_code", "nunique"),
            record_count=("total_sales", "count"),
            total_sales=("total_sales", "sum"),
            avg_sales=("total_sales", "mean"),
            median_sales=("total_sales", "median"),
            avg_mrp=("mrp", "mean"),
        )
        .sort_values("total_sales", ascending=False)
        .round(2)
        .to_dict(orient="records")
    )

    outlet_size_perf = (
        df.groupby("outlet_size", as_index=False)
        .agg(
            outlet_count=("store_code", "nunique"),
            record_count=("total_sales", "count"),
            total_sales=("total_sales", "sum"),
            avg_sales=("total_sales", "mean"),
            avg_mrp=("mrp", "mean"),
        )
        .sort_values("total_sales", ascending=False)
        .round(2)
        .to_dict(orient="records")
    )

    location_tier_perf = (
        df.groupby("location_type", as_index=False)
        .agg(
            outlet_count=("store_code", "nunique"),
            record_count=("total_sales", "count"),
            total_sales=("total_sales", "sum"),
            avg_sales=("total_sales", "mean"),
            avg_mrp=("mrp", "mean"),
        )
        .sort_values("location_type")
        .round(2)
        .to_dict(orient="records")
    )

    fat_content_analysis = (
        df.groupby("fat_content", as_index=False)
        .agg(
            record_count=("total_sales", "count"),
            unique_products=("sku_code", "nunique"),
            total_sales=("total_sales", "sum"),
            avg_sales=("total_sales", "mean"),
            avg_mrp=("mrp", "mean"),
        )
        .sort_values("total_sales", ascending=False)
        .round(2)
        .to_dict(orient="records")
    )

    # Weight analysis
    wt_valid = df.dropna(subset=["weight_value"])
    weight_bins = []
    if not wt_valid.empty:
        w_counts, w_edges = np.histogram(wt_valid["weight_value"].values, bins=6)
        weight_bins = [
            {
                "range_label": f"{w_edges[i]:.1f}-{w_edges[i + 1]:.1f}",
                "count": int(w_counts[i]),
            }
            for i in range(len(w_counts))
        ]
    weight_analysis = {
        "non_null_count": int(len(wt_valid)),
        "missing_count": int(df["weight_value"].isna().sum()),
        "mean_weight": round(float(wt_valid["weight_value"].mean()), 2) if not wt_valid.empty else None,
        "min_weight": round(float(wt_valid["weight_value"].min()), 2) if not wt_valid.empty else None,
        "max_weight": round(float(wt_valid["weight_value"].max()), 2) if not wt_valid.empty else None,
        "weight_vs_sales_corr": _safe_corr(df["weight_value"], df["total_sales"]),
        "weight_bins": weight_bins,
    }

    # Visibility analysis
    vis_valid = df.dropna(subset=["visibility"])
    step_v = max(1, len(vis_valid) // 150)
    vis_scatter = (
        vis_valid.iloc[::step_v][["sku_code", "outlet_type", "visibility", "total_sales"]]
        .head(150)
        .round(4)
        .to_dict(orient="records")
        if not vis_valid.empty
        else []
    )
    visibility_analysis = {
        "zero_visibility_count": int((vis_valid["visibility"] == 0).sum()) if not vis_valid.empty else 0,
        "positive_visibility_count": int((vis_valid["visibility"] > 0).sum()) if not vis_valid.empty else 0,
        "mean_visibility": round(float(vis_valid["visibility"].mean()), 4) if not vis_valid.empty else None,
        "max_visibility": round(float(vis_valid["visibility"].max()), 4) if not vis_valid.empty else None,
        "visibility_vs_sales_corr": _safe_corr(df["visibility"], df["total_sales"]),
        "visibility_scatter_sample": vis_scatter,
    }

    prod_grp = (
        df.groupby(["sku_code", "category"], as_index=False)
        .agg(
            outlet_count=("store_code", "count"),
            total_sales=("total_sales", "sum"),
            avg_sales=("total_sales", "mean"),
            avg_mrp=("mrp", "mean"),
        )
        .round(2)
    )
    top_products = prod_grp.sort_values("total_sales", ascending=False).head(10).to_dict(orient="records")
    lowest_products = prod_grp.sort_values("total_sales", ascending=True).head(10).to_dict(orient="records")

    counts, edges = np.histogram(df["total_sales"].values, bins=10)
    sales_dist = [
        {
            "range_label": f"{int(round(edges[i]))}-{int(round(edges[i + 1]))}",
            "min_val": round(float(edges[i]), 2),
            "max_val": round(float(edges[i + 1]), 2),
            "count": int(counts[i]),
        }
        for i in range(len(counts))
    ]

    mrp_analysis = []
    mrp_scatter_sample = []
    df_mrp = df.dropna(subset=["mrp"]).copy()
    if not df_mrp.empty:
        bins = [0, 70, 140, 200, 100000]
        labels = ["Low (< 70)", "Medium (70 - 140)", "High (140 - 200)", "Premium (> 200)"]
        df_mrp["mrp_tier"] = pd.cut(df_mrp["mrp"], bins=bins, labels=labels, include_lowest=True)
        mrp_analysis = (
            df_mrp.groupby("mrp_tier", observed=False, as_index=False)
            .agg(
                record_count=("total_sales", "count"),
                avg_mrp=("mrp", "mean"),
                avg_sales=("total_sales", "mean"),
                total_sales=("total_sales", "sum"),
            )
            .round(2)
            .to_dict(orient="records")
        )
        step = max(1, len(df_mrp) // 150)
        mrp_scatter_sample = (
            df_mrp.iloc[::step][["sku_code", "category", "outlet_type", "mrp", "total_sales"]]
            .head(150)
            .round(2)
            .to_dict(orient="records")
        )

    return {
        "retailer_code": "bigmart",
        "status": "loaded",
        "time_series_available": False,
        "time_series_note": (
            "Monthly and yearly sales trends are omitted because bigmart_dataset.csv contains no transaction dates. "
            "Outlet_Establishment_Year represents store opening year, not a sales date."
        ),
        "filter_options": filter_options,
        "summary": summary,
        "category_performance": cat_perf,
        "outlet_performance": outlet_perf,
        "outlet_type_performance": outlet_type_perf,
        "outlet_size_performance": outlet_size_perf,
        "location_tier_performance": location_tier_perf,
        "fat_content_analysis": fat_content_analysis,
        "weight_analysis": weight_analysis,
        "visibility_analysis": visibility_analysis,
        "top_products": top_products,
        "lowest_products": lowest_products,
        "sales_distribution": sales_dist,
        "mrp_analysis": mrp_analysis,
        "mrp_scatter_sample": mrp_scatter_sample,
    }


def get_ml_actual_vs_predicted(sample_size: int = 100) -> list[dict[str, Any]]:
    """Return held-out test set actual vs predicted values using saved Random Forest model."""
    if ACTUAL_VS_PRED_JSON.exists():
        with open(ACTUAL_VS_PRED_JSON, "r", encoding="utf-8") as f:
            return json.load(f)

    if not BEST_MODEL_PATH.exists() or not BIGMART_RAW_CSV.exists():
        return []

    df = pd.read_csv(BIGMART_RAW_CSV)
    feature_cols = [
        "Item_Identifier",
        "Item_Weight",
        "Item_Fat_Content",
        "Item_Visibility",
        "Item_Type",
        "Item_MRP",
        "Outlet_Identifier",
        "Outlet_Establishment_Year",
        "Outlet_Size",
        "Outlet_Location_Type",
        "Outlet_Type",
    ]
    X = df[feature_cols].copy()
    y = df["Item_Outlet_Sales"].astype(float).copy()
    _, X_test, _, y_test = train_test_split(X, y, test_size=0.20, random_state=42)

    model = joblib.load(BEST_MODEL_PATH)
    if hasattr(model, "named_steps") and "regressor" in model.named_steps:
        reg = model.named_steps["regressor"]
        if hasattr(reg, "n_jobs"):
            reg.n_jobs = 1

    preds = np.clip(model.predict(X_test), 0.0, None)
    df_out = X_test[["Item_Identifier", "Item_Type", "Item_MRP", "Outlet_Identifier", "Outlet_Type"]].copy()
    df_out["actual_sales"] = np.round(y_test.values, 2)
    df_out["predicted_sales"] = np.round(preds, 2)
    df_out["residual"] = np.round(df_out["actual_sales"] - df_out["predicted_sales"], 2)

    step = max(1, len(df_out) // sample_size)
    sampled = df_out.iloc[::step].head(sample_size).to_dict(orient="records")

    ACTUAL_VS_PRED_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(ACTUAL_VS_PRED_JSON, "w", encoding="utf-8") as f:
        json.dump(sampled, f, indent=2)
    return sampled


def get_ml_feature_importance() -> dict[str, list[dict[str, Any]]]:
    if ML_FEATURE_IMPORTANCE_JSON.exists():
        with open(ML_FEATURE_IMPORTANCE_JSON, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def get_data_quality_summary(db: Session) -> dict[str, Any]:
    """Return Big Mart raw validation, missing value counts, preprocessing summary, and DB counts."""
    eda = {}
    if BIGMART_EDA_JSON.exists():
        with open(BIGMART_EDA_JSON, "r", encoding="utf-8") as f:
            eda = json.load(f)

    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    uploads_count = db.query(DatasetUpload).count()
    return {
        "primary_dataset": {
            "filename": "bigmart_dataset.csv",
            "source": "Big Mart Historical Outlet-Item Sales Dataset",
            "status": bm.dataset_status if bm else "pending",
            "original_preserved": BIGMART_RAW_CSV.exists(),
            "cleaned_available": BIGMART_CLEANED_CSV.exists(),
            "preprocessing_steps": [
                "Standardized Item_Fat_Content labels (LF/low fat -> Low Fat; reg -> Regular; NC* SKUs -> Non-Edible).",
                "Extracted broad item categories from Item_Identifier prefix (FD=Food, DR=Drinks, NC=Non-Consumable).",
                "Computed deterministic Outlet_Age relative to 2013 reference year.",
                "Preserved missing Item_Weight (1,463) and Outlet_Size (2,410) honestly in cleaned CSV/DB; fitted ML imputation strictly on X_train.",
                "Marked all Item_MRP records as MRP_ONLY (is_selling_price_verified = False); never treated MRP as selling price.",
            ],
        },
        "uploads_logged": uploads_count,
        "bigmart_validation": eda.get("validation", {}),
        "bigmart_summary": eda.get("summary_metrics", {}),
    }


def get_cleaned_dataset_preview(limit: int = 25, offset: int = 0) -> dict[str, Any]:
    """Return a paginated preview of bigmart_cleaned.csv without loading all rows into JSON."""
    source_path = BIGMART_CLEANED_CSV if BIGMART_CLEANED_CSV.exists() else BIGMART_RAW_CSV
    if not source_path.exists():
        return {"total": 0, "columns": [], "rows": []}
    df = pd.read_csv(source_path)
    total = int(len(df))
    slice_df = df.iloc[offset : offset + limit]
    rows = slice_df.where(slice_df.notna(), None).to_dict(orient="records")
    return {
        "source_file": source_path.name,
        "total": total,
        "limit": limit,
        "offset": offset,
        "columns": list(df.columns),
        "rows": rows,
    }


def _dataframe_to_export_bytes(df: pd.DataFrame, file_format: str, sheet_name: str = "Report") -> tuple[bytes, str, str]:
    fmt = file_format.lower().strip()
    if fmt == "csv":
        data = df.to_csv(index=False).encode("utf-8")
        return data, "text/csv", "csv"
    if fmt == "xlsx":
        buf = io.BytesIO()
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            df.to_excel(writer, index=False, sheet_name=sheet_name[:31])
        return buf.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"
    raise ValueError("Unsupported export format. Use 'csv' or 'xlsx'.")


def build_export_report(
    db: Session,
    report_type: str,
    file_format: str = "csv",
) -> tuple[bytes, str, str]:
    """Generate Power BI-ready tabular CSV or Excel exports for Big Mart scope."""
    rtype = report_type.lower().strip()

    if rtype == "cleaned_bigmart":
        source_path = BIGMART_CLEANED_CSV if BIGMART_CLEANED_CSV.exists() else BIGMART_RAW_CSV
        df = pd.read_csv(source_path)
        return _dataframe_to_export_bytes(df, file_format, "BigMart_Cleaned")

    if rtype in ("outlet_analytics", "outlet_comparison"):
        comp = run_outlet_comparison(db=db)
        df = pd.DataFrame(comp.get("outlets", []))
        return _dataframe_to_export_bytes(df, file_format, "Outlet_Comparison")

    if rtype in ("sales_analytics", "category_summary"):
        analytics = get_sales_analytics(db=db)
        df = pd.DataFrame(analytics.get("category_performance", []))
        return _dataframe_to_export_bytes(df, file_format, "Category_Summary")

    if rtype == "product_mrp_analysis":
        mrp_data = compare_product_mrp_across_outlets(db=db, limit=5000, offset=0)
        rows = [
            {k: v for k, v in item.items() if k != "outlet_records"}
            for item in mrp_data.get("items", [])
        ]
        df = pd.DataFrame(rows)
        return _dataframe_to_export_bytes(df, file_format, "Product_MRP_Analysis")

    if rtype == "location_tier_analysis":
        analytics = get_sales_analytics(db=db)
        df = pd.DataFrame(analytics.get("location_tier_performance", []))
        return _dataframe_to_export_bytes(df, file_format, "Location_Tier_Summary")

    if rtype == "ml_evaluation":
        eval_rows = db.query(MLModelEvaluation).filter(MLModelEvaluation.retailer_code == "bigmart").all()
        df = pd.DataFrame(
            [
                {
                    "model_name": r.model_name,
                    "target_column": r.target_column,
                    "r2_score": r.r2_score,
                    "mae": r.mae,
                    "rmse": r.rmse,
                    "cv_r2_mean": r.cv_r2_mean,
                    "cv_rmse_mean": r.cv_rmse_mean,
                    "train_rows": r.train_rows,
                    "test_rows": r.test_rows,
                    "is_best_model": r.is_best_model,
                }
                for r in eval_rows
            ]
        )
        if df.empty and ML_EVALUATION_JSON.exists():
            with open(ML_EVALUATION_JSON, "r", encoding="utf-8") as f:
                df = pd.DataFrame(json.load(f).get("models", []))
        return _dataframe_to_export_bytes(df, file_format, "ML_Evaluation")

    if rtype == "ml_actual_vs_predicted":
        df = pd.DataFrame(get_ml_actual_vs_predicted(sample_size=100))
        return _dataframe_to_export_bytes(df, file_format, "Actual_vs_Predicted")

    if rtype == "powerbi_star_schema":
        if file_format.lower().strip() != "xlsx":
            raise ValueError("powerbi_star_schema requires format='xlsx' for multi-sheet Star Schema export.")
        return _build_powerbi_star_schema_workbook(db)

    raise ValueError(
        "Unsupported report_type. Choose from: cleaned_bigmart, outlet_analytics, category_summary, "
        "outlet_comparison, product_mrp_analysis, location_tier_analysis, ml_evaluation, "
        "ml_actual_vs_predicted, powerbi_star_schema."
    )


def _build_powerbi_star_schema_workbook(db: Session) -> tuple[bytes, str, str]:
    """Build a Power BI-ready Big Mart Star Schema workbook from real SQLite & ML records."""
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    bm_id = bm.id if bm else -1

    stores_df = pd.DataFrame(
        [
            {
                "store_id": s.id,
                "outlet_code": s.store_code,
                "outlet_name": s.store_name,
                "outlet_type": s.store_type,
                "location_type": s.location_type,
                "outlet_size": s.store_size or "Missing",
                "establishment_year": s.establishment_year,
            }
            for s in db.query(Store).filter(Store.retailer_id == bm_id).all()
        ]
    )
    products_df = pd.DataFrame(
        [
            {
                "product_id": p.id,
                "sku_code": p.sku_code,
                "category": p.category,
                "broad_category": p.broad_category,
                "fat_content": p.fat_content,
                "weight_value": p.weight_value,
            }
            for p in db.query(Product).filter(Product.retailer_id == bm_id).all()
        ]
    )
    sales_rows = (
        db.query(SalesRecord, ProductPrice.item_visibility)
        .outerjoin(
            ProductPrice,
            (ProductPrice.product_id == SalesRecord.product_id)
            & (ProductPrice.store_id == SalesRecord.store_id),
        )
        .filter(SalesRecord.retailer_id == bm_id)
        .all()
    )
    sales_df = pd.DataFrame(
        [
            {
                "sales_id": sr.id,
                "product_id": sr.product_id,
                "store_id": sr.store_id,
                "item_mrp": sr.unit_mrp,
                "is_selling_price_verified": sr.is_selling_price_verified,
                "item_visibility": vis,
                "item_outlet_sales": sr.total_sales,
                "source_dataset": sr.source_dataset,
            }
            for sr, vis in sales_rows
        ]
    )
    ml_df = pd.DataFrame(
        [
            {
                "eval_id": m.id,
                "model_name": m.model_name,
                "target_column": m.target_column,
                "r2_score": m.r2_score,
                "mae": m.mae,
                "rmse": m.rmse,
                "cv_r2_mean": m.cv_r2_mean,
                "cv_rmse_mean": m.cv_rmse_mean,
                "train_rows": m.train_rows,
                "test_rows": m.test_rows,
                "is_best_model": m.is_best_model,
            }
            for m in db.query(MLModelEvaluation).filter(MLModelEvaluation.retailer_code == "bigmart").all()
        ]
    )
    avp_df = pd.DataFrame(get_ml_actual_vs_predicted(sample_size=100))

    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        stores_df.to_excel(writer, index=False, sheet_name="Dim_Outlets")
        products_df.to_excel(writer, index=False, sheet_name="Dim_Products")
        sales_df.to_excel(writer, index=False, sheet_name="Fact_Sales")
        ml_df.to_excel(writer, index=False, sheet_name="Fact_ML_Evaluations")
        avp_df.to_excel(writer, index=False, sheet_name="Fact_ML_Predictions")
    return (
        buf.getvalue(),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "xlsx",
    )
