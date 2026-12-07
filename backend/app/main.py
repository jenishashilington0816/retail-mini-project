"""FastAPI backend for Big Mart Comparative Retail Outlet Sales Analysis & ML Sales Prediction."""

import json
from typing import Optional

import joblib
import pandas as pd
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.schemas import (
    OutletBasketRequest,
    SalesPredictionRequest,
    SalesPredictionResponse,
)
from backend.app.services.analytics_service import (
    build_export_report,
    get_cleaned_dataset_preview,
    get_data_quality_summary,
    get_ml_actual_vs_predicted,
    get_ml_feature_importance,
    get_sales_analytics,
)
from backend.app.services.comparison_engine import (
    compare_product_mrp_across_outlets,
    run_outlet_comparison,
    run_outlet_mrp_basket,
)
from backend.app.services.powerbi_service import (
    get_pbix_metadata,
    get_reliance_retail_overview,
)
from config import (
    BEST_MODEL_PATH,
    BIGMART_CLEANED_CSV,
    BIGMART_EDA_JSON,
    BIGMART_RAW_CSV,
    BIGMART_UPLOAD_TEMPLATE_XLSX,
    LINEAR_MODEL_PATH,
    ML_EVALUATION_JSON,
    PBIP_DIR,
    PBIX_PATH,
    PROJECT_OBJECTIVE,
    PROJECT_TITLE,
    XGBOOST_MODEL_PATH,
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
from database.session import Base, engine, ensure_schema_columns, get_db
from preprocessing.upload_mapper import ingest_mapped_dataset, inspect_uploaded_dataset

Base.metadata.create_all(bind=engine)
ensure_schema_columns(engine)

MODEL_ARTIFACTS = {
    "Random Forest": BEST_MODEL_PATH,
    "XGBoost": XGBOOST_MODEL_PATH,
    "Linear Regression": LINEAR_MODEL_PATH,
}

app = FastAPI(
    title=PROJECT_TITLE,
    description=PROJECT_OBJECTIVE,
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Ensure unexpected server errors return structured JSON inside CORS middleware."""
    return JSONResponse(
        status_code=500,
        content={"detail": f"Internal server error on {request.url.path}: {exc}"},
    )


@app.get("/")
def root(db: Session = Depends(get_db)):
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    return {
        "project_title": PROJECT_TITLE,
        "objective": PROJECT_OBJECTIVE,
        "primary_dataset": "bigmart_dataset.csv",
        "dataset_status": bm.dataset_status if bm else "pending",
        "endpoints": [
            "/health",
            "/api/dashboard/summary",
            "/api/outlets/comparison",
            "/api/analytics/sales",
            "/api/mrp/products",
            "/api/mrp/basket",
            "/api/products",
            "/api/stores",
            "/api/prices",
            "/api/sales",
            "/api/ml/models",
            "/api/ml/options",
            "/api/ml/predict",
            "/api/datasets/preview",
            "/api/datasets/cleaned/download",
            "/api/uploads/template",
            "/api/uploads/inspect",
            "/api/uploads/ingest",
            "/api/uploads/history",
            "/api/uploads/quality",
            "/api/reports/export",
            "/api/powerbi/status",
            "/api/powerbi/reliance",
            "/api/powerbi/pbix/download",
        ],
    }


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    sales_count = (
        db.query(SalesRecord).filter(SalesRecord.retailer_id == bm.id).count() if bm else 0
    )
    return {
        "status": "ok",
        "database_connected": True,
        "primary_dataset": "bigmart_dataset.csv",
        "sales_records": sales_count,
    }


@app.get("/api/dashboard/summary")
def dashboard_summary(db: Session = Depends(get_db)):
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    if not bm:
        raise HTTPException(status_code=404, detail="Big Mart retailer record not found.")

    bm_sales_count = db.query(SalesRecord).filter(SalesRecord.retailer_id == bm.id).count()
    bm_total_sales = (
        db.query(func.sum(SalesRecord.total_sales))
        .filter(SalesRecord.retailer_id == bm.id)
        .scalar()
        or 0.0
    )
    bm_avg_sales = (
        db.query(func.avg(SalesRecord.total_sales))
        .filter(SalesRecord.retailer_id == bm.id)
        .scalar()
        or 0.0
    )
    bm_avg_mrp = (
        db.query(func.avg(SalesRecord.unit_mrp))
        .filter(SalesRecord.retailer_id == bm.id)
        .scalar()
        or 0.0
    )

    total_products = db.query(Product).filter(Product.retailer_id == bm.id).count()
    total_outlets = db.query(Store).filter(Store.retailer_id == bm.id).count()
    total_categories = (
        db.query(Product.category)
        .filter(Product.retailer_id == bm.id, Product.category.isnot(None))
        .distinct()
        .count()
    )

    outlet_comp = run_outlet_comparison(db=db)
    highest_outlet = outlet_comp.get("highlights", {}).get("highest_by_total_sales")
    analytics = get_sales_analytics(db=db)

    ml_rows = db.query(MLModelEvaluation).filter(MLModelEvaluation.retailer_code == "bigmart").all()
    best_ml = next((m for m in ml_rows if m.is_best_model), None)

    return {
        "project_title": PROJECT_TITLE,
        "dataset_source": "bigmart_dataset.csv",
        "overview_kpis": {
            "total_outlet_sales": round(float(bm_total_sales), 2),
            "total_unique_products": total_products,
            "total_retail_outlets": total_outlets,
            "total_product_categories": total_categories,
            "average_recorded_sales": round(float(bm_avg_sales), 2),
            "average_product_mrp": round(float(bm_avg_mrp), 2),
            "highest_performing_outlet": highest_outlet,
            "best_ml_model": best_ml.model_name if best_ml else None,
            "best_ml_r2": best_ml.r2_score if best_ml else None,
            "total_records": bm_sales_count,
        },
        "charts": {
            "outlet_sales": outlet_comp.get("outlets", []),
            "category_sales": analytics.get("category_performance", []),
            "outlet_type_performance": analytics.get("outlet_type_performance", []),
        },
        "ml_summary": [
            {
                "model_name": m.model_name,
                "r2_score": m.r2_score,
                "mae": m.mae,
                "rmse": m.rmse,
                "is_best_model": m.is_best_model,
            }
            for m in ml_rows
        ],
    }


@app.get("/api/outlets/comparison")
def outlet_comparison(
    outlet_type: Optional[str] = Query(default=None),
    location_type: Optional[str] = Query(default=None),
    outlet_size: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    return run_outlet_comparison(
        db=db,
        outlet_type=outlet_type or None,
        location_type=location_type or None,
        outlet_size=outlet_size or None,
    )


@app.get("/api/analytics/sales")
def sales_analytics(
    category: Optional[str] = Query(default=None),
    outlet_type: Optional[str] = Query(default=None),
    location_type: Optional[str] = Query(default=None),
    outlet_size: Optional[str] = Query(default=None),
    broad_category: Optional[str] = Query(default=None),
    fat_content: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return get_sales_analytics(
        db=db,
        category=category or None,
        outlet_type=outlet_type or None,
        location_type=location_type or None,
        outlet_size=outlet_size or None,
        broad_category=broad_category or None,
        fat_content=fat_content or None,
    )


@app.get("/api/mrp/products")
def mrp_products(
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    limit: int = Query(default=60, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    return compare_product_mrp_across_outlets(
        db=db,
        search=search or None,
        category=category or None,
        limit=limit,
        offset=offset,
    )


@app.post("/api/mrp/basket")
def mrp_outlet_basket(
    payload: OutletBasketRequest,
    db: Session = Depends(get_db),
):
    return run_outlet_mrp_basket(
        db=db,
        basket_items=[item.model_dump() for item in payload.items],
    )


@app.get("/api/products")
def list_products(
    category: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    bm_id = bm.id if bm else -1
    q = db.query(Product).filter(Product.retailer_id == bm_id)
    if category:
        q = q.filter(Product.category == category)
    if search:
        pattern = f"%{search.strip()}%"
        q = q.filter(Product.sku_code.ilike(pattern))

    total = q.count()
    items = q.order_by(Product.sku_code).offset(offset).limit(limit).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": p.id,
                "sku_code": p.sku_code,
                "category": p.category,
                "broad_category": p.broad_category,
                "fat_content": p.fat_content,
                "weight_value": p.weight_value,
            }
            for p in items
        ],
    }


@app.get("/api/stores")
def list_stores(
    store_type: Optional[str] = Query(default=None),
    location_type: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    bm_id = bm.id if bm else -1
    q = db.query(Store).filter(Store.retailer_id == bm_id)
    if store_type:
        q = q.filter(Store.store_type == store_type)
    if location_type:
        q = q.filter(Store.location_type == location_type)

    rows = q.order_by(Store.store_code).all()
    return {
        "total": len(rows),
        "items": [
            {
                "id": s.id,
                "store_code": s.store_code,
                "store_name": s.store_name,
                "establishment_year": s.establishment_year,
                "store_size": s.store_size or "Missing",
                "location_type": s.location_type,
                "store_type": s.store_type,
            }
            for s in rows
        ],
    }


@app.get("/api/prices")
def list_prices(
    sku_code: Optional[str] = Query(default=None),
    store_code: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    bm_id = bm.id if bm else -1
    q = (
        db.query(ProductPrice, Product.sku_code, Store.store_code)
        .join(Product, ProductPrice.product_id == Product.id)
        .join(Store, ProductPrice.store_id == Store.id)
        .filter(ProductPrice.retailer_id == bm_id)
    )
    if sku_code:
        q = q.filter(Product.sku_code == sku_code)
    if store_code:
        q = q.filter(Store.store_code == store_code)

    total = q.count()
    rows = q.offset(offset).limit(limit).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "policy_note": "Big Mart provides Item_MRP only; MRP is not treated as a verified selling price.",
        "items": [
            {
                "id": pr.id,
                "sku_code": sku,
                "store_code": scode,
                "mrp": pr.mrp,
                "is_selling_price_verified": pr.is_selling_price_verified,
                "price_basis": pr.price_basis,
                "currency": pr.currency,
                "item_visibility": pr.item_visibility,
            }
            for pr, sku, scode in rows
        ],
    }


@app.get("/api/sales")
def list_sales(
    store_code: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    bm_id = bm.id if bm else -1
    q = (
        db.query(SalesRecord, Product.sku_code, Product.category, Store.store_code)
        .join(Product, SalesRecord.product_id == Product.id)
        .join(Store, SalesRecord.store_id == Store.id)
        .filter(SalesRecord.retailer_id == bm_id)
    )
    if store_code:
        q = q.filter(Store.store_code == store_code)
    if category:
        q = q.filter(Product.category == category)

    total = q.count()
    rows = q.offset(offset).limit(limit).all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": sr.id,
                "sku_code": sku,
                "category": cat,
                "store_code": scode,
                "unit_mrp": sr.unit_mrp,
                "total_sales": sr.total_sales,
                "source_dataset": sr.source_dataset,
            }
            for sr, sku, cat, scode in rows
        ],
    }


@app.get("/api/ml/models")
def get_ml_models(db: Session = Depends(get_db)):
    rows = db.query(MLModelEvaluation).filter(MLModelEvaluation.retailer_code == "bigmart").all()
    file_eval = {}
    if ML_EVALUATION_JSON.exists():
        with open(ML_EVALUATION_JSON, "r", encoding="utf-8") as f:
            file_eval = json.load(f)
    return {
        "retailer_code": "bigmart",
        "target_column": "Item_Outlet_Sales",
        "split_strategy": file_eval.get("split_strategy"),
        "leakage_prevention": file_eval.get("leakage_prevention"),
        "best_model": file_eval.get("best_model"),
        "available_models_for_prediction": [
            name for name, path in MODEL_ARTIFACTS.items() if path.exists()
        ],
        "models": [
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
            for r in rows
        ],
        "actual_vs_predicted": get_ml_actual_vs_predicted(sample_size=100),
        "feature_importance": get_ml_feature_importance(),
    }


@app.get("/api/ml/options")
def get_ml_form_options(db: Session = Depends(get_db)):
    bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
    if not bm:
        return {"item_types": [], "fat_contents": ["Low Fat", "Regular"], "outlets": [], "sample_skus": []}
    stores = db.query(Store).filter(Store.retailer_id == bm.id).order_by(Store.store_code).all()
    cats = (
        db.query(Product.category)
        .filter(Product.retailer_id == bm.id, Product.category.isnot(None))
        .distinct()
        .order_by(Product.category)
        .all()
    )
    sample_prods = (
        db.query(Product.sku_code, Product.category, Product.weight_value, Product.fat_content)
        .filter(Product.retailer_id == bm.id)
        .order_by(Product.sku_code)
        .limit(40)
        .all()
    )
    return {
        "item_types": [c[0] for c in cats],
        "fat_contents": ["Low Fat", "Regular"],
        "outlets": [
            {
                "Outlet_Identifier": s.store_code,
                "Outlet_Establishment_Year": s.establishment_year,
                "Outlet_Size": s.store_size,
                "Outlet_Location_Type": s.location_type,
                "Outlet_Type": s.store_type,
            }
            for s in stores
        ],
        "sample_skus": [
            {
                "Item_Identifier": sku,
                "Item_Type": cat,
                "Item_Weight": wt,
                "Item_Fat_Content": fc,
            }
            for sku, cat, wt, fc in sample_prods
        ],
    }


@app.post("/api/ml/predict", response_model=SalesPredictionResponse)
def predict_bigmart_sales(payload: SalesPredictionRequest):
    model_path = MODEL_ARTIFACTS.get(payload.model_name)
    if model_path is None or not model_path.exists():
        raise HTTPException(
            status_code=503,
            detail=f"Model artifact for '{payload.model_name}' not found.",
        )

    model = joblib.load(model_path)
    if hasattr(model, "named_steps") and "regressor" in model.named_steps:
        reg = model.named_steps["regressor"]
        if hasattr(reg, "n_jobs"):
            reg.n_jobs = 1

    input_dict = payload.model_dump(exclude={"model_name"})
    input_df = pd.DataFrame([input_dict])
    pred_val = float(model.predict(input_df)[0])
    pred_val = max(0.0, round(pred_val, 2))

    return SalesPredictionResponse(
        model_used=payload.model_name,
        target_column="Item_Outlet_Sales",
        predicted_sales=pred_val,
        note=(
            "Estimated historical-pattern item outlet sales only, NOT a future time-series forecast. "
            "Uses Item_MRP as a regression input feature; Item_MRP is not treated as a verified selling price."
        ),
    )


@app.get("/api/datasets/preview")
def dataset_preview(
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    return get_cleaned_dataset_preview(limit=limit, offset=offset)


@app.get("/api/datasets/cleaned/download")
def download_cleaned_dataset():
    target = BIGMART_CLEANED_CSV if BIGMART_CLEANED_CSV.exists() else BIGMART_RAW_CSV
    if not target.exists():
        raise HTTPException(status_code=404, detail="Cleaned Big Mart dataset not found.")
    return FileResponse(
        path=str(target),
        media_type="text/csv",
        filename="bigmart_cleaned.csv",
    )


@app.get("/api/uploads/template")
def download_upload_template():
    if not BIGMART_UPLOAD_TEMPLATE_XLSX.exists():
        raise HTTPException(status_code=404, detail="Upload template not found.")
    return FileResponse(
        path=str(BIGMART_UPLOAD_TEMPLATE_XLSX),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename="bigmart_outlet_upload_template.xlsx",
    )


@app.post("/api/uploads/inspect")
async def upload_inspect(
    file: UploadFile = File(...),
    sheet_name: Optional[str] = Form(default=None),
):
    file_bytes = await file.read()
    try:
        return inspect_uploaded_dataset(
            file_bytes=file_bytes,
            filename=file.filename or "dataset.csv",
            sheet_name=sheet_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/uploads/ingest")
async def upload_ingest(
    file: UploadFile = File(...),
    column_mapping_json: Optional[str] = Form(default=None),
    sheet_name: Optional[str] = Form(default=None),
    source_name: Optional[str] = Form(default=None),
    db: Session = Depends(get_db),
):
    """Validate and import additional Big Mart CSV or Excel outlet records."""
    file_bytes = await file.read()
    filename = file.filename or "dataset.csv"
    try:
        if column_mapping_json:
            mapping = json.loads(column_mapping_json)
            if not isinstance(mapping, dict):
                raise ValueError("column_mapping_json must be a JSON object.")
        else:
            inspection = inspect_uploaded_dataset(
                file_bytes=file_bytes,
                filename=filename,
                sheet_name=sheet_name,
            )
            mapping = inspection["suggested_mapping"]
        return ingest_mapped_dataset(
            db=db,
            file_bytes=file_bytes,
            filename=filename,
            retailer_code="bigmart",
            column_mapping=mapping,
            sheet_name=sheet_name,
            retailer_name="Big Mart",
            allow_price_only=False,
            default_source_name=source_name,
        )
    except (json.JSONDecodeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/uploads/history")
def upload_history(db: Session = Depends(get_db)):
    logs = db.query(DatasetUpload).order_by(DatasetUpload.id.desc()).all()
    return {
        "total": len(logs),
        "items": [
            {
                "id": u.id,
                "retailer_code": u.retailer_code,
                "filename": u.filename,
                "file_format": u.file_format,
                "sheet_name": u.sheet_name,
                "status": u.status,
                "total_rows": u.total_rows,
                "inserted_rows": u.inserted_rows,
                "rejected_rows": u.rejected_rows,
                "validation_summary": json.loads(u.validation_summary_json) if u.validation_summary_json else {},
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
            for u in logs
        ],
    }


@app.get("/api/uploads/quality")
def upload_data_quality(db: Session = Depends(get_db)):
    return get_data_quality_summary(db=db)


@app.get("/api/reports/export")
def export_report(
    report_type: str = Query(...),
    format: str = Query(default="csv"),
    db: Session = Depends(get_db),
):
    try:
        data, media_type, ext = build_export_report(
            db=db, report_type=report_type, file_format=format
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    filename = f"{report_type}.{ext}"
    return Response(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/powerbi/status")
def powerbi_status():
    return {
        "pbix": get_pbix_metadata(),
        "reliance_overview": get_reliance_retail_overview(),
    }


@app.get("/api/powerbi/reliance")
def powerbi_reliance_data():
    return get_reliance_retail_overview()


@app.get("/api/powerbi/pbix/download")
def download_pbix_file():
    """Download a current PBIX package only if exported cleanly from Power BI Desktop (never serve outdated backups)."""
    pbip_exported_pbix = PBIP_DIR / "mini project.pbix"
    target = PBIX_PATH if PBIX_PATH.exists() else (pbip_exported_pbix if pbip_exported_pbix.exists() else None)
    if target is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "Current mini project.pbix package has not been exported from pbip_workspace/mini project.pbip yet. "
                "Open pbip_workspace/mini project.pbip in Power BI Desktop and use File -> Save as -> .pbix to generate a current PBIX file "
                "(outdated pre-PBIP backups in archive/ are intentionally not served as current)."
            ),
        )
    return FileResponse(
        path=str(target),
        media_type="application/octet-stream",
        filename="mini_project.pbix",
    )
