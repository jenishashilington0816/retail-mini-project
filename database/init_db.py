"""Initialize SQLite database tables and seed Big Mart + pending Reliance Retail records."""

import pandas as pd
from sqlalchemy.orm import Session

from config import BIGMART_CLEANED_CSV
from database.models import (
    Product,
    ProductPrice,
    Retailer,
    SalesRecord,
    Store,
)
from database.session import Base, SessionLocal, engine
from preprocessing.bigmart_preprocessing import clean_and_validate_bigmart


def init_database(reset: bool = False) -> dict:
    """Create all SQLAlchemy tables, seed Big Mart data, and keep Reliance Retail pending."""
    if reset:
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)

    if not BIGMART_CLEANED_CSV.exists():
        clean_and_validate_bigmart()

    df = pd.read_csv(BIGMART_CLEANED_CSV)

    db: Session = SessionLocal()
    try:
        bigmart = db.query(Retailer).filter(Retailer.code == "bigmart").first()
        if bigmart is None:
            bigmart = Retailer(
                code="bigmart",
                name="Big Mart",
                country="India",
                dataset_status="loaded",
                notes="Loaded from bigmart_dataset.csv (Item_MRP only; actual selling price unavailable).",
            )
            db.add(bigmart)
            db.flush()

        reliance = db.query(Retailer).filter(Retailer.code == "reliance_retail").first()
        if reliance is None:
            reliance = Retailer(
                code="reliance_retail",
                name="Reliance Retail",
                country="India",
                dataset_status="pending",
                notes=(
                    "Reliance Retail dataset pending. Retail_sales_dataset_(1).xlsx was "
                    "excluded because it does not represent Reliance Retail."
                ),
            )
            db.add(reliance)
            db.flush()

        existing_sales = (
            db.query(SalesRecord).filter(SalesRecord.retailer_id == bigmart.id).count()
        )
        if existing_sales == 0:
            # 1. Insert 10 unique outlets
            outlet_cols = [
                "Outlet_Identifier",
                "Outlet_Establishment_Year",
                "Outlet_Size",
                "Outlet_Location_Type",
                "Outlet_Type",
            ]
            stores_map: dict[str, Store] = {}
            for _, row in df[outlet_cols].drop_duplicates(subset=["Outlet_Identifier"]).iterrows():
                store = Store(
                    retailer_id=bigmart.id,
                    store_code=str(row["Outlet_Identifier"]),
                    store_name=f"Big Mart {row['Outlet_Identifier']}",
                    establishment_year=int(row["Outlet_Establishment_Year"]),
                    store_size=None if pd.isna(row["Outlet_Size"]) else str(row["Outlet_Size"]),
                    location_type=str(row["Outlet_Location_Type"]),
                    store_type=str(row["Outlet_Type"]),
                )
                db.add(store)
                stores_map[store.store_code] = store
            db.flush()

            # 2. Insert 1,559 unique products
            prod_cols = [
                "Item_Identifier",
                "Item_Type",
                "Item_Category_Broad",
                "Item_Fat_Content_Clean",
                "Item_Weight",
            ]
            # Aggregate deterministic non-null weight per SKU (verified 0 SKUs have conflicting weights)
            prod_df = (
                df[prod_cols]
                .sort_values("Item_Weight", na_position="last")
                .drop_duplicates(subset=["Item_Identifier"], keep="first")
            )
            products_map: dict[str, Product] = {}
            for _, row in prod_df.iterrows():
                wt = None if pd.isna(row["Item_Weight"]) else float(row["Item_Weight"])
                product = Product(
                    retailer_id=bigmart.id,
                    sku_code=str(row["Item_Identifier"]),
                    product_name=None,
                    normalized_name=None,
                    brand=None,
                    category=str(row["Item_Type"]),
                    broad_category=str(row["Item_Category_Broad"]),
                    fat_content=str(row["Item_Fat_Content_Clean"]),
                    weight_value=wt,
                    weight_unit="unspecified" if wt is not None else None,
                    package_size_value=None,
                    package_size_unit=None,
                )
                db.add(product)
                products_map[product.sku_code] = product
            db.flush()

            # 3. Bulk insert ProductPrice & SalesRecord rows
            price_objects = []
            sales_objects = []
            for _, row in df.iterrows():
                sku = str(row["Item_Identifier"])
                outlet_code = str(row["Outlet_Identifier"])
                mrp = float(row["Item_MRP"])
                vis = float(row["Item_Visibility"])
                total_sales = float(row["Item_Outlet_Sales"])

                prod = products_map[sku]
                store = stores_map[outlet_code]

                price_objects.append(
                    ProductPrice(
                        retailer_id=bigmart.id,
                        product_id=prod.id,
                        store_id=store.id,
                        mrp=mrp,
                        selling_price=None,
                        is_selling_price_verified=False,
                        price_basis="MRP_ONLY",
                        currency="INR",
                        item_visibility=vis,
                    )
                )
                sales_objects.append(
                    SalesRecord(
                        retailer_id=bigmart.id,
                        product_id=prod.id,
                        store_id=store.id,
                        quantity=None,
                        unit_mrp=mrp,
                        unit_selling_price=None,
                        is_selling_price_verified=False,
                        total_sales=total_sales,
                        source_dataset="bigmart_dataset.csv",
                    )
                )

            db.bulk_save_objects(price_objects)
            db.bulk_save_objects(sales_objects)
            bigmart.dataset_status = "loaded"

        db.commit()

        return {
            "retailers_count": db.query(Retailer).count(),
            "bigmart_stores": db.query(Store).filter(Store.retailer_id == bigmart.id).count(),
            "bigmart_products": db.query(Product).filter(Product.retailer_id == bigmart.id).count(),
            "bigmart_prices": db.query(ProductPrice).filter(ProductPrice.retailer_id == bigmart.id).count(),
            "bigmart_sales": db.query(SalesRecord).filter(SalesRecord.retailer_id == bigmart.id).count(),
            "reliance_status": reliance.dataset_status,
            "reliance_sales": db.query(SalesRecord).filter(SalesRecord.retailer_id == reliance.id).count(),
        }
    finally:
        db.close()


if __name__ == "__main__":
    import json
    result = init_database(reset=True)
    print(json.dumps(result, indent=2))
