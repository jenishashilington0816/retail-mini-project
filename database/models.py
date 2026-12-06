"""SQLAlchemy ORM models supporting both Big Mart and Reliance Retail."""

from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from database.session import Base


def utc_now():
    return datetime.now(timezone.utc)


class Retailer(Base):
    __tablename__ = "retailers"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    country = Column(String(80), default="India")
    dataset_status = Column(String(50), default="pending", nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    stores = relationship("Store", back_populates="retailer", cascade="all, delete-orphan")
    products = relationship("Product", back_populates="retailer", cascade="all, delete-orphan")
    prices = relationship("ProductPrice", back_populates="retailer", cascade="all, delete-orphan")
    sales = relationship("SalesRecord", back_populates="retailer", cascade="all, delete-orphan")


class Store(Base):
    __tablename__ = "stores"
    __table_args__ = (
        UniqueConstraint("retailer_id", "store_code", name="uq_store_retailer_code"),
    )

    id = Column(Integer, primary_key=True, index=True)
    retailer_id = Column(Integer, ForeignKey("retailers.id"), nullable=False, index=True)
    store_code = Column(String(64), nullable=False, index=True)
    store_name = Column(String(150), nullable=True)
    establishment_year = Column(Integer, nullable=True)
    store_size = Column(String(40), nullable=True)
    location_type = Column(String(40), nullable=True)
    store_type = Column(String(80), nullable=True)
    store_location = Column(String(150), nullable=True)
    city = Column(String(80), nullable=True)
    state = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    retailer = relationship("Retailer", back_populates="stores")
    prices = relationship("ProductPrice", back_populates="store")
    sales = relationship("SalesRecord", back_populates="store")


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("retailer_id", "sku_code", name="uq_product_retailer_sku"),
    )

    id = Column(Integer, primary_key=True, index=True)
    retailer_id = Column(Integer, ForeignKey("retailers.id"), nullable=False, index=True)
    sku_code = Column(String(80), nullable=False, index=True)
    product_name = Column(String(255), nullable=True, index=True)
    normalized_name = Column(String(255), nullable=True, index=True)
    brand = Column(String(120), nullable=True, index=True)
    category = Column(String(120), nullable=True, index=True)
    broad_category = Column(String(80), nullable=True)
    fat_content = Column(String(40), nullable=True)
    weight_value = Column(Float, nullable=True)
    weight_unit = Column(String(30), nullable=True)
    package_size_value = Column(Float, nullable=True)
    package_size_unit = Column(String(30), nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    retailer = relationship("Retailer", back_populates="products")
    prices = relationship("ProductPrice", back_populates="product")
    sales = relationship("SalesRecord", back_populates="product")


class ProductPrice(Base):
    __tablename__ = "product_prices"

    id = Column(Integer, primary_key=True, index=True)
    retailer_id = Column(Integer, ForeignKey("retailers.id"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False, index=True)
    store_id = Column(Integer, ForeignKey("stores.id"), nullable=True, index=True)
    mrp = Column(Float, nullable=True)
    selling_price = Column(Float, nullable=True)
    is_selling_price_verified = Column(Boolean, default=False, nullable=False)
    price_verification_status = Column(String(60), default="MRP_ONLY", nullable=False)
    price_basis = Column(String(40), default="MRP_ONLY", nullable=False)
    currency = Column(String(10), default="INR", nullable=False)
    item_visibility = Column(Float, nullable=True)
    source_name = Column(String(150), nullable=True)
    source_reference = Column(String(255), nullable=True)
    store_location = Column(String(150), nullable=True)
    observation_date = Column(DateTime, nullable=True)
    effective_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    retailer = relationship("Retailer", back_populates="prices")
    product = relationship("Product", back_populates="prices")
    store = relationship("Store", back_populates="prices")


class SalesRecord(Base):
    __tablename__ = "sales_records"

    id = Column(Integer, primary_key=True, index=True)
    retailer_id = Column(Integer, ForeignKey("retailers.id"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False, index=True)
    store_id = Column(Integer, ForeignKey("stores.id"), nullable=True, index=True)
    quantity = Column(Float, nullable=True)
    unit_mrp = Column(Float, nullable=True)
    unit_selling_price = Column(Float, nullable=True)
    is_selling_price_verified = Column(Boolean, default=False, nullable=False)
    total_sales = Column(Float, nullable=False)
    transaction_date = Column(DateTime, nullable=True)
    source_dataset = Column(String(150), nullable=False)
    created_at = Column(DateTime, default=utc_now, nullable=False)

    retailer = relationship("Retailer", back_populates="sales")
    product = relationship("Product", back_populates="sales")
    store = relationship("Store", back_populates="sales")


class DatasetUpload(Base):
    __tablename__ = "dataset_uploads"

    id = Column(Integer, primary_key=True, index=True)
    retailer_code = Column(String(50), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    file_format = Column(String(20), nullable=False)
    sheet_name = Column(String(120), nullable=True)
    status = Column(String(30), nullable=False)
    total_rows = Column(Integer, default=0, nullable=False)
    inserted_rows = Column(Integer, default=0, nullable=False)
    rejected_rows = Column(Integer, default=0, nullable=False)
    column_mapping_json = Column(Text, nullable=True)
    validation_summary_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, nullable=False)


class MLModelEvaluation(Base):
    __tablename__ = "ml_model_evaluations"

    id = Column(Integer, primary_key=True, index=True)
    retailer_code = Column(String(50), nullable=False, index=True)
    model_name = Column(String(80), nullable=False)
    target_column = Column(String(80), nullable=False)
    r2_score = Column(Float, nullable=False)
    mae = Column(Float, nullable=False)
    rmse = Column(Float, nullable=False)
    cv_r2_mean = Column(Float, nullable=True)
    cv_rmse_mean = Column(Float, nullable=True)
    train_rows = Column(Integer, nullable=False)
    test_rows = Column(Integer, nullable=False)
    is_best_model = Column(Boolean, default=False, nullable=False)
    artifact_path = Column(String(255), nullable=True)
    trained_at = Column(DateTime, default=utc_now, nullable=False)
