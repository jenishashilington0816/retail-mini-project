"""Flexible dataset upload inspection, column mapping, validation, and ingestion module."""

import io
import json
import math
import re
from typing import Any

import pandas as pd
from sqlalchemy.orm import Session

from database.models import (
    DatasetUpload,
    Product,
    ProductPrice,
    Retailer,
    SalesRecord,
    Store,
)

CANONICAL_SCHEMA = {
    "retailer_code": {"required": False, "aliases": ["retailer_code", "retailer", "store_chain", "chain"]},
    "sku_code": {"required": True, "aliases": ["sku", "sku_code", "item_code", "item_id", "item_identifier", "product_id", "stockcode", "barcode"]},
    "product_name": {"required": False, "aliases": ["product_name", "item_name", "name", "product", "title", "description", "sku_name"]},
    "brand": {"required": False, "aliases": ["brand", "brand_name", "manufacturer"]},
    "category": {"required": False, "aliases": ["category", "item_type", "department", "product_category"]},
    "package_size_text": {"required": False, "aliases": ["package_size", "pack_size", "size", "weight_pack", "net_weight", "quantity_unit", "unit_size"]},
    "package_size_value": {"required": False, "aliases": ["package_size_value", "pack_value", "net_qty", "weight", "item_weight"]},
    "package_size_unit": {"required": False, "aliases": ["package_size_unit", "package_unit", "pack_unit", "unit", "uom", "weight_unit"]},
    "mrp": {"required": False, "aliases": ["mrp", "item_mrp", "max_retail_price", "list_price"]},
    "selling_price": {"required": False, "aliases": ["selling_price", "sale_price", "actual_price", "sp", "offer_price", "discounted_price", "unit_selling_price"]},
    "quantity": {"required": False, "aliases": ["quantity", "qty", "units_sold", "volume"]},
    "total_sales": {"required": False, "aliases": ["total_sales", "sales", "revenue", "amount", "net_sales", "item_outlet_sales"]},
    "store_code": {"required": False, "aliases": ["store_code", "store_id", "outlet_identifier", "outlet_id", "branch_code"]},
    "store_name": {"required": False, "aliases": ["store_name", "outlet_name", "branch_name"]},
    "store_type": {"required": False, "aliases": ["store_type", "outlet_type", "format"]},
    "location_type": {"required": False, "aliases": ["location_type", "outlet_location_type", "tier"]},
    "store_size": {"required": False, "aliases": ["store_size", "outlet_size"]},
    "store_location": {"required": False, "aliases": ["store_location", "location", "branch_location", "store_address", "area"]},
    "city": {"required": False, "aliases": ["city", "town"]},
    "state": {"required": False, "aliases": ["state", "region"]},
    "observation_date": {"required": False, "aliases": ["observation_date", "price_date", "observed_on", "effective_date", "collected_date"]},
    "source_name": {"required": False, "aliases": ["source_name", "source", "price_source", "data_source", "vendor_source"]},
    "source_reference": {"required": False, "aliases": ["source_reference", "source_url", "reference", "receipt_id", "bill_no", "document_ref"]},
    "transaction_date": {"required": False, "aliases": ["transaction_date", "date", "order_date", "bill_date", "sales_date"]},
}

UNIT_CONVERSION_TO_CANONICAL = {
    "g": (1.0, "g"),
    "gm": (1.0, "g"),
    "gms": (1.0, "g"),
    "gram": (1.0, "g"),
    "grams": (1.0, "g"),
    "kg": (1000.0, "g"),
    "kgs": (1000.0, "g"),
    "kilogram": (1000.0, "g"),
    "ml": (1.0, "ml"),
    "l": (1000.0, "ml"),
    "ltr": (1000.0, "ml"),
    "litre": (1000.0, "ml"),
    "liter": (1000.0, "ml"),
    "litres": (1000.0, "ml"),
    "pcs": (1.0, "pcs"),
    "pc": (1.0, "pcs"),
    "pack": (1.0, "pcs"),
    "packs": (1.0, "pcs"),
    "unit": (1.0, "pcs"),
    "units": (1.0, "pcs"),
}


def normalize_text(text: str | None) -> str | None:
    if not text or pd.isna(text):
        return None
    cleaned = re.sub(r"[^a-z0-9\s]", " ", str(text).lower())
    return re.sub(r"\s+", " ", cleaned).strip() or None


def normalize_product_name(name: str | None) -> str | None:
    return normalize_text(name)


def parse_package_size(size_val: Any = None, unit_val: Any = None) -> tuple[float | None, str | None]:
    """
    Parse package size into canonical numeric value + canonical unit (g, ml, pcs)
    so comparisons never mix incompatible units or different package sizes.
    """
    if size_val is None or pd.isna(size_val):
        return None, None

    if isinstance(size_val, (int, float)) and not pd.isna(size_val):
        numeric = float(size_val)
        unit_str = str(unit_val).strip().lower() if unit_val and not pd.isna(unit_val) else ""
        if unit_str in UNIT_CONVERSION_TO_CANONICAL:
            mult, canon_unit = UNIT_CONVERSION_TO_CANONICAL[unit_str]
            return round(numeric * mult, 4), canon_unit
        return numeric, (unit_str or None)

    text = str(size_val).strip().lower()
    if not text:
        return None, None

    m = re.match(r"^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?$", text)
    if not m:
        return None, None

    numeric = float(m.group(1))
    raw_unit = (m.group(2) or (str(unit_val).strip().lower() if unit_val and not pd.isna(unit_val) else "")).lower()
    if raw_unit in UNIT_CONVERSION_TO_CANONICAL:
        mult, canon_unit = UNIT_CONVERSION_TO_CANONICAL[raw_unit]
        return round(numeric * mult, 4), canon_unit
    return numeric, (raw_unit or None)


def read_dataframe_from_bytes(
    file_bytes: bytes,
    filename: str,
    sheet_name: str | None = None,
) -> tuple[pd.DataFrame, list[str], str | None, str]:
    lower_name = filename.lower()
    if lower_name.endswith(".csv"):
        df = pd.read_csv(io.BytesIO(file_bytes))
        return df, [], None, "csv"
    if lower_name.endswith(".xlsx") or lower_name.endswith(".xls"):
        excel = pd.ExcelFile(io.BytesIO(file_bytes))
        sheets = list(excel.sheet_names)
        selected_sheet = sheet_name if sheet_name in sheets else sheets[0]
        df = pd.read_excel(excel, sheet_name=selected_sheet)
        return df, sheets, selected_sheet, "xlsx"
    raise ValueError("Unsupported file format. Upload a .csv or .xlsx dataset.")


def suggest_column_mapping(columns: list[str]) -> dict[str, str | None]:
    """Suggest canonical field -> source column mapping from header names."""
    normalized_cols = {
        re.sub(r"[^a-z0-9]+", "_", str(c).strip().lower()).strip("_"): str(c)
        for c in columns
    }
    suggested: dict[str, str | None] = {}
    for canonical_field, spec in CANONICAL_SCHEMA.items():
        matched = None
        for alias in spec["aliases"]:
            if alias in normalized_cols:
                matched = normalized_cols[alias]
                break
        suggested[canonical_field] = matched
    return suggested


def dataframe_to_clean_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    """Convert a DataFrame to JSON-safe Python dicts (replacing NaN/Inf/NA with None)."""
    clean_obj = df.astype(object).where(pd.notna(df), None)
    records = clean_obj.to_dict(orient="records")
    for row in records:
        for key, val in row.items():
            if isinstance(val, float) and not math.isfinite(val):
                row[key] = None
    return records


def inspect_uploaded_dataset(
    file_bytes: bytes,
    filename: str,
    sheet_name: str | None = None,
) -> dict[str, Any]:
    df, sheets, selected_sheet, file_format = read_dataframe_from_bytes(
        file_bytes=file_bytes,
        filename=filename,
        sheet_name=sheet_name,
    )
    columns = [str(c) for c in df.columns]
    suggested = suggest_column_mapping(columns)
    sample_rows = dataframe_to_clean_records(df.head(5))
    return {
        "filename": filename,
        "file_format": file_format,
        "available_sheets": sheets,
        "selected_sheet": selected_sheet,
        "row_count": int(len(df)),
        "columns": columns,
        "suggested_mapping": suggested,
        "required_fields": [k for k, v in CANONICAL_SCHEMA.items() if v["required"]],
        "sample_rows": sample_rows,
    }


def _to_float(val: Any) -> float | None:
    if val is None or pd.isna(val) or str(val).strip() == "":
        return None
    return float(val)


INVALID_SOURCE_PLACEHOLDERS = {
    "",
    "none",
    "null",
    "na",
    "n/a",
    "unknown",
    "unverified",
    "manual",
    "guess",
    "synthetic",
    "demo",
    "test",
}


def has_valid_source_info(source_name: str | None, source_reference: str | None = None) -> bool:
    """
    Uploaded selling prices are treated as source-verified ONLY when meaningful
    source attribution (source_name or source_reference) is provided.
    """
    for candidate in (source_name, source_reference):
        if candidate is None:
            continue
        cleaned = str(candidate).strip().lower()
        if len(cleaned) >= 3 and cleaned not in INVALID_SOURCE_PLACEHOLDERS:
            return True
    return False


def ingest_mapped_dataset(
    db: Session,
    file_bytes: bytes,
    filename: str,
    retailer_code: str,
    column_mapping: dict[str, str | None],
    sheet_name: str | None = None,
    retailer_name: str | None = None,
    allow_price_only: bool = True,
    default_source_name: str | None = None,
    default_source_reference: str | None = None,
) -> dict[str, Any]:
    """
    Validate and ingest an uploaded CSV or Excel dataset (sales or product-price list)
    using explicit column mapping. Never invents missing selling prices, never copies
    MRP into selling_price, and blocks rows explicitly tagged is_synthetic_demo=True.
    """
    df, _, selected_sheet, file_format = read_dataframe_from_bytes(
        file_bytes=file_bytes,
        filename=filename,
        sheet_name=sheet_name,
    )

    sku_col = column_mapping.get("sku_code")
    if not sku_col or sku_col not in df.columns:
        raise ValueError("A valid 'sku_code' column mapping is required.")

    for canonical_field, src_col in column_mapping.items():
        if src_col and src_col not in df.columns:
            raise ValueError(
                f"Mapped source column '{src_col}' for '{canonical_field}' was not found in dataset."
            )

    retailer_col = column_mapping.get("retailer_code")
    if "is_synthetic_demo" in df.columns and df["is_synthetic_demo"].fillna(False).astype(bool).any():
        raise ValueError(
            "Synthetic demonstration datasets cannot be ingested into real retailer database tables."
        )

    retailer_cache: dict[str, Retailer] = {}
    stores_cache: dict[int, dict[str, Store]] = {}
    products_cache: dict[int, dict[str, Product]] = {}
    sales_sig_cache: dict[int, set[tuple[Any, ...]]] = {}
    price_sig_cache: dict[int, set[tuple[Any, ...]]] = {}

    def get_or_create_retailer(r_code: str) -> Retailer:
        r_code_norm = r_code.strip().lower()
        if r_code_norm in retailer_cache:
            return retailer_cache[r_code_norm]
        ret = db.query(Retailer).filter(Retailer.code == r_code_norm).first()
        if ret is None:
            ret = Retailer(
                code=r_code_norm,
                name=retailer_name if (r_code_norm == retailer_code and retailer_name) else r_code_norm.replace("_", " ").title(),
                country="India",
                dataset_status="loaded",
            )
            db.add(ret)
            db.flush()
        retailer_cache[r_code_norm] = ret
        stores_cache[ret.id] = {
            s.store_code: s for s in db.query(Store).filter(Store.retailer_id == ret.id).all()
        }
        products_cache[ret.id] = {
            p.sku_code: p for p in db.query(Product).filter(Product.retailer_id == ret.id).all()
        }
        sales_sig_cache[ret.id] = {
            (
                sr.product_id,
                sr.store_id,
                round(float(sr.total_sales), 2),
                round(float(sr.unit_mrp), 4) if sr.unit_mrp is not None else None,
                sr.transaction_date.date().isoformat() if sr.transaction_date else None,
            )
            for sr in db.query(
                SalesRecord.product_id,
                SalesRecord.store_id,
                SalesRecord.total_sales,
                SalesRecord.unit_mrp,
                SalesRecord.transaction_date,
            ).filter(SalesRecord.retailer_id == ret.id)
        }
        price_sig_cache[ret.id] = {
            (
                pr.product_id,
                pr.store_id,
                round(float(pr.mrp), 4) if pr.mrp is not None else None,
                round(float(pr.selling_price), 4) if pr.selling_price is not None else None,
                pr.observation_date.date().isoformat() if pr.observation_date else None,
            )
            for pr in db.query(
                ProductPrice.product_id,
                ProductPrice.store_id,
                ProductPrice.mrp,
                ProductPrice.selling_price,
                ProductPrice.observation_date,
            ).filter(ProductPrice.retailer_id == ret.id)
        }
        return ret

    inserted_rows = 0
    inserted_price_rows = 0
    source_verified_price_rows = 0
    unverified_price_rows = 0
    inserted_sales_rows = 0
    skipped_duplicate_rows = 0
    duplicate_samples: list[str] = []
    rejected_rows = 0
    rejection_reasons: list[str] = []
    touched_retailers: set[str] = set()

    for idx, row in df.iterrows():
        raw_sku = row.get(sku_col)
        if raw_sku is None or pd.isna(raw_sku) or str(raw_sku).strip() == "":
            rejected_rows += 1
            rejection_reasons.append(f"Row {idx}: missing sku_code")
            continue
        sku_code = str(raw_sku).strip()

        row_retailer_raw = row.get(retailer_col) if retailer_col else None
        row_retailer_code = (
            str(row_retailer_raw).strip().lower()
            if row_retailer_raw is not None and not pd.isna(row_retailer_raw) and str(row_retailer_raw).strip()
            else retailer_code
        )
        retailer = get_or_create_retailer(row_retailer_code)
        existing_stores = stores_cache[retailer.id]
        existing_products = products_cache[retailer.id]

        def get_val(field: str):
            col = column_mapping.get(field)
            if not col:
                return None
            v = row.get(col)
            return None if pd.isna(v) else v

        try:
            mrp = _to_float(get_val("mrp"))
            selling_price = _to_float(get_val("selling_price"))
            quantity = _to_float(get_val("quantity"))
            total_sales = _to_float(get_val("total_sales"))

            if mrp is not None and mrp < 0:
                raise ValueError("negative mrp")
            if selling_price is not None and selling_price < 0:
                raise ValueError("negative selling_price")
            if quantity is not None and quantity < 0:
                raise ValueError("negative quantity")
            if total_sales is not None and total_sales < 0:
                raise ValueError("negative total_sales")

            if total_sales is None and quantity is not None and selling_price is not None:
                total_sales = round(quantity * selling_price, 4)

            if total_sales is None and mrp is None and selling_price is None:
                raise ValueError("row must provide either total_sales or at least mrp/selling_price")
            if total_sales is None and not allow_price_only:
                raise ValueError("missing total_sales (and cannot compute without quantity & selling_price)")
        except Exception as exc:
            rejected_rows += 1
            if len(rejection_reasons) < 20:
                rejection_reasons.append(f"Row {idx}: {exc}")
            continue

        store_code_raw = get_val("store_code")
        store_code = str(store_code_raw).strip() if store_code_raw is not None else "CHAIN_DEFAULT"
        city_val = str(get_val("city")).strip() if get_val("city") else None
        state_val = str(get_val("state")).strip() if get_val("state") else None
        store_loc_raw = get_val("store_location")
        store_location = (
            str(store_loc_raw).strip()
            if store_loc_raw
            else (", ".join([x for x in (city_val, state_val) if x]) or None)
        )

        store = existing_stores.get(store_code)
        if store is None:
            store = Store(
                retailer_id=retailer.id,
                store_code=store_code,
                store_name=str(get_val("store_name")).strip() if get_val("store_name") else None,
                store_type=str(get_val("store_type")).strip() if get_val("store_type") else None,
                location_type=str(get_val("location_type")).strip() if get_val("location_type") else None,
                store_size=str(get_val("store_size")).strip() if get_val("store_size") else None,
                store_location=store_location,
                city=city_val,
                state=state_val,
            )
            db.add(store)
            db.flush()
            existing_stores[store_code] = store
        elif not getattr(store, "store_location", None) and store_location:
            store.store_location = store_location

        product_name_raw = get_val("product_name")
        product_name = str(product_name_raw).strip() if product_name_raw else None
        brand_raw = get_val("brand")
        brand = str(brand_raw).strip() if brand_raw else None
        category_raw = get_val("category")
        category = str(category_raw).strip() if category_raw else None

        size_source = get_val("package_size_text")
        if size_source is None:
            size_source = get_val("package_size_value")
        pkg_val, pkg_unit = parse_package_size(size_source, get_val("package_size_unit"))

        product = existing_products.get(sku_code)
        if product is None:
            product = Product(
                retailer_id=retailer.id,
                sku_code=sku_code,
                product_name=product_name,
                normalized_name=normalize_product_name(product_name),
                brand=brand,
                category=category,
                package_size_value=pkg_val,
                package_size_unit=pkg_unit,
            )
            db.add(product)
            db.flush()
            existing_products[sku_code] = product
        else:
            if not product.product_name and product_name:
                product.product_name = product_name
                product.normalized_name = normalize_product_name(product_name)
            if not product.brand and brand:
                product.brand = brand
            if not product.category and category:
                product.category = category
            if product.package_size_value is None and pkg_val is not None:
                product.package_size_value = pkg_val
                product.package_size_unit = pkg_unit

        # Strict selling price policy:
        # 1) Never infer selling_price from MRP.
        # 2) Never mark uploaded selling_price as independently verified without valid source metadata.
        row_source_name = str(get_val("source_name")).strip() if get_val("source_name") else (default_source_name.strip() if default_source_name else None)
        row_source_ref = str(get_val("source_reference")).strip() if get_val("source_reference") else (default_source_reference.strip() if default_source_reference else None)

        obs_date_raw = get_val("observation_date") or get_val("transaction_date")
        obs_date = pd.to_datetime(obs_date_raw, errors="coerce") if obs_date_raw is not None else None
        obs_date_py = obs_date.to_pydatetime() if obs_date is not None and not pd.isna(obs_date) else None
        obs_date_key = obs_date_py.date().isoformat() if obs_date_py is not None else None

        tx_date_raw = get_val("transaction_date")
        tx_date = pd.to_datetime(tx_date_raw, errors="coerce") if tx_date_raw is not None else None
        tx_date_py = tx_date.to_pydatetime() if tx_date is not None and not pd.isna(tx_date) else None
        tx_date_key = tx_date_py.date().isoformat() if tx_date_py is not None else None

        sales_sig = (
            (
                product.id,
                store.id,
                round(float(total_sales), 2),
                round(float(mrp), 4) if mrp is not None else None,
                tx_date_key,
            )
            if total_sales is not None
            else None
        )
        price_sig = (
            (
                product.id,
                store.id,
                round(float(mrp), 4) if mrp is not None else None,
                round(float(selling_price), 4) if selling_price is not None else None,
                obs_date_key,
            )
            if (mrp is not None or selling_price is not None)
            else None
        )

        is_dup_sales = sales_sig is not None and sales_sig in sales_sig_cache[retailer.id]
        is_dup_price = price_sig is not None and price_sig in price_sig_cache[retailer.id]
        if (sales_sig is not None and is_dup_sales) or (sales_sig is None and price_sig is not None and is_dup_price):
            skipped_duplicate_rows += 1
            if len(duplicate_samples) < 10:
                duplicate_samples.append(f"Row {idx}: duplicate {sku_code} @ {store_code} already exists")
            continue

        source_provided = has_valid_source_info(row_source_name, row_source_ref)
        has_verified_sp = selling_price is not None and source_provided

        if mrp is not None and has_verified_sp:
            price_basis = "MRP_AND_SELLING_PRICE"
            verification_status = "SOURCE_VERIFIED"
        elif has_verified_sp:
            price_basis = "VERIFIED_SELLING_PRICE"
            verification_status = "SOURCE_VERIFIED"
        elif selling_price is not None:
            price_basis = "UNVERIFIED_UPLOADED_PRICE"
            verification_status = "UNVERIFIED_MISSING_SOURCE"
        elif mrp is not None:
            price_basis = "MRP_ONLY"
            verification_status = "MRP_ONLY"
        else:
            price_basis = "NONE"
            verification_status = "NONE"

        if (mrp is not None or selling_price is not None) and not is_dup_price:
            db.add(
                ProductPrice(
                    retailer_id=retailer.id,
                    product_id=product.id,
                    store_id=store.id,
                    mrp=mrp,
                    selling_price=selling_price,
                    is_selling_price_verified=has_verified_sp,
                    price_verification_status=verification_status,
                    price_basis=price_basis,
                    currency="INR",
                    source_name=row_source_name,
                    source_reference=row_source_ref,
                    store_location=store_location,
                    observation_date=obs_date_py,
                    effective_date=obs_date_py,
                )
            )
            price_sig_cache[retailer.id].add(price_sig)
            inserted_price_rows += 1
            if selling_price is not None:
                if has_verified_sp:
                    source_verified_price_rows += 1
                else:
                    unverified_price_rows += 1

        if total_sales is not None:
            db.add(
                SalesRecord(
                    retailer_id=retailer.id,
                    product_id=product.id,
                    store_id=store.id,
                    quantity=quantity,
                    unit_mrp=mrp,
                    unit_selling_price=selling_price,
                    is_selling_price_verified=has_verified_sp,
                    total_sales=total_sales,
                    transaction_date=tx_date_py,
                    source_dataset=filename,
                )
            )
            sales_sig_cache[retailer.id].add(sales_sig)
            inserted_sales_rows += 1

        inserted_rows += 1
        touched_retailers.add(retailer.code)

    for r_code in touched_retailers:
        retailer_cache[r_code].dataset_status = "loaded"

    upload_status = (
        "ingested"
        if inserted_rows > 0
        else ("skipped_duplicates" if skipped_duplicate_rows > 0 else "failed")
    )

    validation_summary = {
        "rejection_count": rejected_rows,
        "sample_rejection_reasons": rejection_reasons,
        "skipped_duplicate_rows": skipped_duplicate_rows,
        "sample_duplicate_rows": duplicate_samples,
        "inserted_price_rows": inserted_price_rows,
        "source_verified_price_rows": source_verified_price_rows,
        "unverified_price_rows_missing_source": unverified_price_rows,
        "inserted_sales_rows": inserted_sales_rows,
        "retailers_touched": sorted(touched_retailers),
        "verified_selling_price_mapped": bool(column_mapping.get("selling_price")),
        "source_warning": (
            f"{unverified_price_rows} uploaded selling price row(s) lacked valid source attribution and were stored as UNVERIFIED_MISSING_SOURCE."
            if unverified_price_rows > 0
            else None
        ),
    }
    upload_log = DatasetUpload(
        retailer_code=",".join(sorted(touched_retailers)) if touched_retailers else retailer_code,
        filename=filename,
        file_format=file_format,
        sheet_name=selected_sheet,
        status=upload_status,
        total_rows=int(len(df)),
        inserted_rows=inserted_rows,
        rejected_rows=rejected_rows,
        column_mapping_json=json.dumps(column_mapping),
        validation_summary_json=json.dumps(validation_summary),
    )
    db.add(upload_log)
    db.commit()

    return {
        "upload_id": upload_log.id,
        "retailer_code": upload_log.retailer_code,
        "filename": filename,
        "status": upload_log.status,
        "total_rows": upload_log.total_rows,
        "inserted_rows": inserted_rows,
        "skipped_duplicate_rows": skipped_duplicate_rows,
        "inserted_price_rows": inserted_price_rows,
        "inserted_sales_rows": inserted_sales_rows,
        "rejected_rows": rejected_rows,
        "validation_summary": validation_summary,
    }
