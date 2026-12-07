"""Bounded automated verification suite for Revised Big Mart Scope."""

import io

import openpyxl
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.main import (
    dataset_preview,
    download_cleaned_dataset,
    download_upload_template,
    export_report,
    get_ml_models,
    mrp_outlet_basket,
    mrp_products,
    outlet_comparison,
    predict_bigmart_sales,
    sales_analytics,
)
from backend.app.schemas import (
    OutletBasketItemRequest,
    OutletBasketRequest,
    SalesPredictionRequest,
)
from config import BIGMART_UPLOAD_TEMPLATE_XLSX
from database.session import Base, SessionLocal
from preprocessing.upload_mapper import ingest_mapped_dataset, inspect_uploaded_dataset


def test_bigmart_upload_template_clean():
    assert BIGMART_UPLOAD_TEMPLATE_XLSX.exists()
    wb = openpyxl.load_workbook(BIGMART_UPLOAD_TEMPLATE_XLSX, read_only=True)
    assert "BigMart_Outlet_Data" in wb.sheetnames
    assert "Field_Guide" in wb.sheetnames
    ws = wb["BigMart_Outlet_Data"]
    rows = list(ws.iter_rows(values_only=True))
    assert len(rows) == 1
    assert "Item_Identifier" in rows[0]
    assert "Item_Outlet_Sales" in rows[0]
    wb.close()
    assert download_upload_template().filename == "bigmart_outlet_upload_template.xlsx"


def test_comparative_outlet_analysis_and_filters():
    db = SessionLocal()
    try:
        full = outlet_comparison(outlet_type=None, location_type=None, outlet_size=None, db=db)
        assert full["status"] == "ready"
        assert full["outlet_count"] == 10
        assert full["highlights"]["highest_by_total_sales"]["outlet_code"] == "OUT027"
        assert "profitability" in full["profitability_note"].lower()

        filtered = outlet_comparison(outlet_type="Grocery Store", location_type=None, outlet_size=None, db=db)
        assert filtered["outlet_count"] == 2
        assert {o["outlet_code"] for o in filtered["outlets"]} == {"OUT010", "OUT019"}
    finally:
        db.close()


def test_sales_and_product_category_analytics():
    db = SessionLocal()
    try:
        sa = sales_analytics(category=None, outlet_type=None, location_type=None, outlet_size=None, broad_category=None, db=db)
        assert sa["status"] == "loaded"
        assert sa["time_series_available"] is False
        assert sa["summary"]["record_count"] == 8523
        assert sa["summary"]["unique_products"] == 1559
        assert len(sa["category_performance"]) == 16
        assert len(sa["outlet_type_performance"]) == 4
        assert len(sa["location_tier_performance"]) == 3
        assert len(sa["fat_content_analysis"]) == 3
        assert sa["visibility_analysis"]["zero_visibility_count"] == 526
        assert sa["weight_analysis"]["sku_non_null_count"] == 1555
        assert sa["weight_analysis"]["sku_missing_count"] == 4
        assert sa["weight_analysis"]["raw_missing_weight_count"] == 1463
        assert sa["weight_analysis"]["non_null_count"] == 8519

        fat_filtered = sales_analytics(category=None, outlet_type=None, location_type=None, outlet_size=None, broad_category=None, fat_content="Non-Edible", db=db)
        assert fat_filtered["summary"]["record_count"] == 1599

        cat_filtered = sales_analytics(category="Dairy", outlet_type=None, location_type=None, outlet_size=None, broad_category=None, db=db)
        assert cat_filtered["summary"]["record_count"] == 682
    finally:
        db.close()


def test_product_mrp_and_incomplete_outlet_basket_guardrails():
    db = SessionLocal()
    try:
        mrp_res = mrp_products(search="FDA15", category=None, limit=20, offset=0, db=db)
        assert mrp_res["total"] >= 1
        fda15 = next(i for i in mrp_res["items"] if i["sku_code"] == "FDA15")
        stocked_count = fda15["outlets_stocked_count"]

        basket_res = mrp_outlet_basket(
            payload=OutletBasketRequest(items=[OutletBasketItemRequest(sku_code="FDA15", quantity=2)]),
            db=db,
        )
        assert basket_res["complete_outlets_count"] == stocked_count
        assert basket_res["incomplete_outlets_count"] == 10 - stocked_count
        assert "not verified selling prices" in basket_res["disclaimer"].lower()

        for entry in basket_res["outlet_results"]:
            if not entry["is_complete_basket"]:
                assert entry["estimated_mrp_basket_total"] is None
                assert "Incomplete" in entry["comparison_status"]
    finally:
        db.close()


def test_three_ml_models_feature_importance_and_predictions():
    db = SessionLocal()
    try:
        ml_info = get_ml_models(db=db)
        assert set(ml_info["available_models_for_prediction"]) == {
            "Random Forest",
            "XGBoost",
            "Linear Regression",
        }
        assert len(ml_info["actual_vs_predicted"]) == 100
        for mname in ("Random Forest", "XGBoost", "Linear Regression"):
            assert len(ml_info["feature_importance"][mname]) == 15
            pred = predict_bigmart_sales(
                SalesPredictionRequest(model_name=mname, Item_MRP=249.81)
            )
            assert pred.model_used == mname
            assert pred.predicted_sales > 0
            assert "not a future time-series forecast" in pred.note.lower()
    finally:
        db.close()


def test_dataset_preview_upload_and_powerbi_exports():
    import json

    from backend.app.main import upload_data_quality

    prev = dataset_preview(limit=10, offset=0)
    assert prev["total"] == 8523
    assert len(prev["rows"]) == 10
    json.dumps(prev, allow_nan=False)
    assert download_cleaned_dataset().filename == "bigmart_cleaned.csv"

    db_q = SessionLocal()
    try:
        qual = upload_data_quality(db=db_q)
        json.dumps(qual, allow_nan=False)
        val = qual["bigmart_validation"]
        assert val["row_count"] == 8523
        assert val["column_count"] == 12
        assert val["missing_values_before_cleaning"]["Item_Weight"] == 1463
        assert val["missing_values_before_cleaning"]["Outlet_Size"] == 2410
        assert val["zero_visibility_count"] == 526
        assert qual["bigmart_summary"]["unique_products"] == 1559
    finally:
        db_q.close()

    # Test isolated upload mapping with Big Mart CSV
    eng = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    TestingSession = sessionmaker(bind=eng)
    Base.metadata.create_all(bind=eng)
    db_mem = TestingSession()
    try:
        csv_b = (
            "Item_Identifier,Item_Type,Item_MRP,Outlet_Identifier,Item_Outlet_Sales\n"
            "FDZ99,Dairy,120.5,OUT099,1850.25\n"
        ).encode("utf-8")
        insp = inspect_uploaded_dataset(csv_b, "extra_bigmart.csv")
        res = ingest_mapped_dataset(
            db=db_mem,
            file_bytes=csv_b,
            filename="extra_bigmart.csv",
            retailer_code="bigmart",
            column_mapping=insp["suggested_mapping"],
            allow_price_only=False,
        )
        assert res["inserted_rows"] == 1
        dup_res = ingest_mapped_dataset(
            db=db_mem,
            file_bytes=csv_b,
            filename="extra_bigmart.csv",
            retailer_code="bigmart",
            column_mapping=insp["suggested_mapping"],
            allow_price_only=False,
        )
        assert dup_res["inserted_rows"] == 0
        assert dup_res["skipped_duplicate_rows"] == 1
        assert dup_res["status"] == "skipped_duplicates"
    finally:
        db_mem.close()
        Base.metadata.drop_all(bind=eng)

    # Test all Power BI exports against real DB
    db = SessionLocal()
    try:
        for rtype, fmt in [
            ("cleaned_bigmart", "csv"),
            ("outlet_analytics", "xlsx"),
            ("category_summary", "csv"),
            ("outlet_comparison", "xlsx"),
            ("product_mrp_analysis", "csv"),
            ("location_tier_analysis", "csv"),
            ("ml_evaluation", "csv"),
            ("ml_actual_vs_predicted", "csv"),
            ("reliance_financials", "csv"),
            ("reliance_grocery_listings", "xlsx"),
        ]:
            resp = export_report(report_type=rtype, format=fmt, db=db)
            assert len(resp.body) > 50

        pbi = export_report(report_type="powerbi_star_schema", format="xlsx", db=db)
        wb = openpyxl.load_workbook(io.BytesIO(pbi.body), read_only=True)
        assert set(wb.sheetnames) == {
            "Dim_Outlets",
            "Dim_Products",
            "Fact_Sales",
            "Fact_ML_Evaluations",
            "Fact_ML_Predictions",
        }
        wb.close()
    finally:
        db.close()


def test_powerbi_pbix_readonly_reliance_verification_and_pbir_builder():
    from fastapi import HTTPException
    import pytest

    from backend.app.main import download_pbix_file, powerbi_reliance_data, powerbi_status
    from config import PBIP_DIR, PBIX_PATH
    from scripts.complete_pbir_comparative_page import build_comparative_page_visuals

    status = powerbi_status()
    assert status["pbix"]["exists"] is True
    assert status["pbix"]["format"] == "PBIP/PBIR"
    assert status["pbix"]["pbip_direct_automation_supported"] is True
    assert len(status["pbix"]["pages"]) == 3
    counts_by_page = {p["display_name"]: p["visual_count"] for p in status["pbix"]["pages"]}
    assert counts_by_page == {
        "BigMart Sales Analysis": 13,
        "Reliance Retail Analysis": 13,
        "Comparative Retail Analysis": 25,
    }

    rel = powerbi_reliance_data()
    assert rel["available"] is True
    assert rel["official_verification"]["verified_against_ril_reports"] is True
    assert rel["kpis"]["latest_gross_revenue_inr_crore"] == 371085
    assert rel["kpis"]["latest_ebitda_inr_crore"] == 27034
    assert rel["kpis"]["latest_stores"] == 20160
    assert rel["kpis"]["total_grocery_listings"] == 30

    if PBIX_PATH.exists() or (PBIP_DIR / "mini project.pbix").exists():
        assert download_pbix_file().filename == "mini_project.pbix"
    else:
        with pytest.raises(HTTPException) as exc_info:
            download_pbix_file()
        assert exc_info.value.status_code == 404
        assert "pbip_workspace" in exc_info.value.detail

    pbir_visuals = build_comparative_page_visuals()
    assert len(pbir_visuals) == 25
