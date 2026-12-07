"""Automated test suite for Phase 2: preprocessing, DB, ML, comparison engine, upload mapper, and FastAPI."""

import asyncio
import hashlib
import io
import json
import sys

import openpyxl
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.main import app
from backend.app.services.comparison_engine import run_outlet_comparison
from config import (
    BEST_MODEL_PATH,
    BIGMART_CLEANED_CSV,
    BIGMART_EDA_JSON,
    BIGMART_RAW_CSV,
    EDA_PLOTS_DIR,
    ML_EVALUATION_JSON,
    PROJECT_TITLE,
)
from database.models import (
    MLModelEvaluation,
    Product,
    ProductPrice,
    Retailer,
    SalesRecord,
    Store,
)
from database.session import Base, SessionLocal
from preprocessing.ml_transformers import BigMartFeaturePreprocessor
from preprocessing.upload_mapper import ingest_mapped_dataset, inspect_uploaded_dataset, parse_package_size


@pytest.fixture()
def isolated_db():
    """Isolated temporary SQLite database session so tests never mutate production retail_sales.db."""
    eng = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=eng)
    Base.metadata.create_all(bind=eng)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=eng)


def test_raw_bigmart_dataset_preserved():
    assert BIGMART_RAW_CSV.exists(), "data/raw/bigmart_dataset.csv must exist"
    sha = hashlib.sha256(BIGMART_RAW_CSV.read_bytes()).hexdigest().upper()
    assert sha == "6F1B47D794FF393663517A075C3648BAF413D0F1D687878B21C806D293EC2E41"


def test_cleaned_dataset_and_eda_outputs():
    assert BIGMART_CLEANED_CSV.exists()
    assert BIGMART_EDA_JSON.exists()
    df = pd.read_csv(BIGMART_CLEANED_CSV)
    assert len(df) == 8523
    assert df["Is_Selling_Price_Verified"].eq(False).all()
    assert df["Selling_Price"].isna().all()
    assert set(df["Item_Fat_Content_Clean"].unique()) == {"Low Fat", "Regular", "Non-Edible"}

    with open(BIGMART_EDA_JSON, "r", encoding="utf-8") as f:
        eda = json.load(f)
    assert eda["validation"]["schema_valid"] is True
    assert eda["summary_metrics"]["verified_selling_prices_available"] is False
    for plot_name in [
        "sales_distribution.png",
        "sales_by_outlet_type.png",
        "sales_by_item_type.png",
        "mrp_vs_sales_scatter.png",
    ]:
        assert (EDA_PLOTS_DIR / plot_name).exists()


def test_ml_transformer_has_zero_data_leakage():
    train_df = pd.DataFrame(
        [
            {
                "Item_Identifier": "FDA15",
                "Item_Weight": 10.0,
                "Item_Fat_Content": "LF",
                "Item_Visibility": 0.05,
                "Item_Type": "Dairy",
                "Item_MRP": 100.0,
                "Outlet_Identifier": "OUT049",
                "Outlet_Establishment_Year": 1999,
                "Outlet_Size": "Medium",
                "Outlet_Location_Type": "Tier 1",
                "Outlet_Type": "Supermarket Type1",
            },
            {
                "Item_Identifier": "NCD19",
                "Item_Weight": 20.0,
                "Item_Fat_Content": "Low Fat",
                "Item_Visibility": 0.10,
                "Item_Type": "Household",
                "Item_MRP": 150.0,
                "Outlet_Identifier": "OUT017",
                "Outlet_Establishment_Year": 2007,
                "Outlet_Size": None,
                "Outlet_Location_Type": "Tier 2",
                "Outlet_Type": "Supermarket Type1",
            },
        ]
    )
    test_a = pd.DataFrame(
        [
            {
                "Item_Identifier": "FDA15",
                "Item_Weight": None,
                "Item_Fat_Content": "Low Fat",
                "Item_Visibility": 0.0,
                "Item_Type": "Dairy",
                "Item_MRP": 100.0,
                "Outlet_Identifier": "OUT017",
                "Outlet_Establishment_Year": 2007,
                "Outlet_Size": None,
                "Outlet_Location_Type": "Tier 2",
                "Outlet_Type": "Supermarket Type1",
            }
        ]
    )
    prep = BigMartFeaturePreprocessor().fit(train_df)
    out = prep.transform(test_a)
    # Imputed from train_df ONLY: FDA15 weight=10.0, visibility=0.05, outlet_size="Medium"
    assert float(out.loc[0, "Item_Weight"]) == 10.0
    assert float(out.loc[0, "Item_Visibility"]) == 0.05
    assert out.loc[0, "Outlet_Size"] == "Medium"
    assert int(out.loc[0, "Weight_Was_Missing"]) == 1
    assert int(out.loc[0, "Visibility_Was_Zero"]) == 1


def test_sqlite_database_seeded_without_fake_reliance_data():
    db = SessionLocal()
    try:
        bm = db.query(Retailer).filter(Retailer.code == "bigmart").first()
        rr = db.query(Retailer).filter(Retailer.code == "reliance_retail").first()
        assert bm is not None and bm.dataset_status == "loaded"
        assert rr is not None and rr.dataset_status == "pending"

        assert db.query(Store).filter(Store.retailer_id == bm.id).count() == 10
        assert db.query(Product).filter(Product.retailer_id == bm.id).count() == 1559
        assert db.query(ProductPrice).filter(ProductPrice.retailer_id == bm.id).count() == 8523
        assert db.query(SalesRecord).filter(SalesRecord.retailer_id == bm.id).count() == 8523

        # Reliance Retail must have 0 records (Retail_sales_dataset_(1).xlsx excluded)
        assert db.query(SalesRecord).filter(SalesRecord.retailer_id == rr.id).count() == 0

        # Big Mart prices must NEVER treat MRP as verified selling price
        verified_bm_prices = (
            db.query(ProductPrice)
            .filter(
                ProductPrice.retailer_id == bm.id,
                ProductPrice.is_selling_price_verified.is_(True),
            )
            .count()
        )
        assert verified_bm_prices == 0
    finally:
        db.close()


def test_ml_evaluation_and_artifact():
    assert ML_EVALUATION_JSON.exists()
    assert BEST_MODEL_PATH.exists()

    with open(ML_EVALUATION_JSON, "r", encoding="utf-8") as f:
        ev = json.load(f)

    names = {m["model_name"] for m in ev["models"]}
    assert names == {"Linear Regression", "Random Forest", "XGBoost"}
    for m in ev["models"]:
        assert "r2_score" in m and "mae" in m and "rmse" in m
        assert 0.0 < m["r2_score"] < 1.0
        assert m["mae"] > 0 and m["rmse"] > 0

    db = SessionLocal()
    try:
        assert db.query(MLModelEvaluation).filter(MLModelEvaluation.retailer_code == "bigmart").count() == 3
    finally:
        db.close()


def test_package_size_parser_and_outlet_comparison():
    assert parse_package_size("1 kg") == (1000.0, "g")
    assert parse_package_size("500gm") == (500.0, "g")
    assert parse_package_size(1.5, "L") == (1500.0, "ml")

    db = SessionLocal()
    try:
        res = run_outlet_comparison(db)
        assert res["status"] == "ready"
        assert res["outlet_count"] == 10
        assert res["highlights"]["highest_by_total_sales"]["outlet_code"] == "OUT027"
    finally:
        db.close()


def test_flexible_upload_mapper_csv_and_xlsx(isolated_db):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "RelianceProducts"
    ws.append(["SKU_ID", "Title", "BrandName", "Cat", "Pack", "MRP_Val", "SalePrice", "Qty", "Branch"])
    ws.append(["RR-101", "Tata Salt", "Tata", "Staples", "1 kg", 28, 25, 10, "REL-MUM-01"])
    buf = io.BytesIO()
    wb.save(buf)
    xlsx_bytes = buf.getvalue()

    inspection = inspect_uploaded_dataset(xlsx_bytes, "reliance_sample.xlsx")
    assert inspection["file_format"] == "xlsx"
    assert inspection["available_sheets"] == ["RelianceProducts"]
    assert inspection["row_count"] == 1

    mapping = {
        "sku_code": "SKU_ID",
        "product_name": "Title",
        "brand": "BrandName",
        "category": "Cat",
        "package_size_text": "Pack",
        "mrp": "MRP_Val",
        "selling_price": "SalePrice",
        "quantity": "Qty",
        "store_code": "Branch",
    }
    ingested = ingest_mapped_dataset(
        db=isolated_db,
        file_bytes=xlsx_bytes,
        filename="reliance_sample.xlsx",
        retailer_code="reliance_retail",
        column_mapping=mapping,
        sheet_name="RelianceProducts",
        retailer_name="Reliance Retail",
        default_source_name="Reliance Smart Official Receipt",
        default_source_reference="REC-2026-001",
    )
    assert ingested["status"] == "ingested"
    assert ingested["inserted_rows"] == 1
    prod = isolated_db.query(Product).filter(Product.sku_code == "RR-101").first()
    assert prod.package_size_value == 1000.0
    assert prod.package_size_unit == "g"
    sale = isolated_db.query(SalesRecord).first()
    assert sale.total_sales == 250.0
    assert sale.is_selling_price_verified is True


def _make_reliable_test_client(fastapi_app) -> TestClient:
    """
    Build a FastAPI TestClient that avoids Windows socket._fallback_socketpair()
    indefinite accept() hangs in ProactorEventLoop._make_self_pipe() by waking
    the IOCP loop directly via _overlapped.PostQueuedCompletionStatus.
    """
    if sys.platform == "win32":
        import _overlapped

        class _DummyPipe:
            def fileno(self) -> int:
                return -1

            def close(self) -> None:
                return None

        class _IOCPWakeupProactorEventLoop(asyncio.ProactorEventLoop):
            def _make_self_pipe(self) -> None:
                self._ssock = _DummyPipe()
                self._csock = _DummyPipe()
                self._wake_ov = _overlapped.Overlapped(0)

            def _loop_self_reading(self, f=None) -> None:
                return None

            def _close_self_pipe(self) -> None:
                self._wake_ov = None

            def _write_to_self(self) -> None:
                proactor = getattr(self, "_proactor", None)
                wake_ov = getattr(self, "_wake_ov", None)
                if (
                    proactor is not None
                    and getattr(proactor, "_iocp", None) is not None
                    and wake_ov is not None
                ):
                    try:
                        _overlapped.PostQueuedCompletionStatus(
                            proactor._iocp, 0, 0, wake_ov.address
                        )
                    except OSError:
                        pass

        return TestClient(
            fastapi_app,
            backend="asyncio",
            backend_options={"loop_factory": _IOCPWakeupProactorEventLoop},
        )
    return TestClient(fastapi_app)


def test_fastapi_endpoints():
    with _make_reliable_test_client(app) as client:
        r_root = client.get("/")
        assert r_root.status_code == 200
        assert r_root.json()["project_title"] == PROJECT_TITLE
        assert r_root.json()["primary_dataset"] == "bigmart_dataset.csv"

        assert client.get("/health").status_code == 200

        r_dash = client.get("/api/dashboard/summary")
        assert r_dash.status_code == 200
        assert r_dash.json()["overview_kpis"]["total_retail_outlets"] == 10
        assert r_dash.json()["overview_kpis"]["total_unique_products"] == 1559

        r_prod = client.get("/api/products?limit=5")
        assert r_prod.status_code == 200
        assert r_prod.json()["total"] == 1559

        r_stores = client.get("/api/stores")
        assert r_stores.status_code == 200
        assert r_stores.json()["total"] == 10

        r_prices = client.get("/api/prices?limit=5")
        assert r_prices.status_code == 200
        for item in r_prices.json()["items"]:
            assert item["is_selling_price_verified"] is False
            assert item["price_basis"] == "MRP_ONLY"

        r_sales = client.get("/api/sales?limit=5")
        assert r_sales.status_code == 200
        assert r_sales.json()["total"] == 8523

        r_comp = client.get("/api/outlets/comparison")
        assert r_comp.status_code == 200
        assert r_comp.json()["outlet_count"] == 10

        r_models = client.get("/api/ml/models")
        assert r_models.status_code == 200
        assert len(r_models.json()["models"]) == 3

        r_pred = client.post(
            "/api/ml/predict",
            json={
                "model_name": "Random Forest",
                "Item_Identifier": "FDA15",
                "Item_Weight": None,
                "Item_Fat_Content": "Low Fat",
                "Item_Visibility": 0.016,
                "Item_Type": "Dairy",
                "Item_MRP": 249.81,
                "Outlet_Identifier": "OUT049",
                "Outlet_Establishment_Year": 1999,
                "Outlet_Size": "Medium",
                "Outlet_Location_Type": "Tier 1",
                "Outlet_Type": "Supermarket Type1",
            },
        )
        assert r_pred.status_code == 200
        assert r_pred.json()["predicted_sales"] > 0

        sample_csv = b"Item_Identifier,Item_MRP,Outlet_Identifier,Item_Outlet_Sales\nFDA15,249.81,OUT049,3735.14\n"
        r_insp = client.post(
            "/api/uploads/inspect",
            files={"file": ("sample.csv", sample_csv, "text/csv")},
        )
        assert r_insp.status_code == 200
        assert r_insp.json()["suggested_mapping"]["sku_code"] == "Item_Identifier"
        assert r_insp.json()["suggested_mapping"]["total_sales"] == "Item_Outlet_Sales"
