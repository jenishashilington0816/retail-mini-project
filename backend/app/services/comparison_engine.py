"""
Comparative Outlet Analysis and Product MRP / Outlet Basket Engine for Big Mart.

Data integrity guarantees:
1. Operates exclusively on Big Mart records stored in SQLite (8,523 records, 1,559 SKUs, 10 outlets).
2. Never invents branded product names or treats Item_MRP as a verified selling price.
3. Labels incomplete outlet baskets honestly and never declares an incomplete-basket outlet lowest-cost.
4. Guards all ratio/average computations against division by zero.
"""

from collections import defaultdict
from typing import Any

from sqlalchemy.orm import Session

from database.models import Product, Retailer, SalesRecord, Store


def _safe_median(values: list[float]) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    n = len(s)
    mid = n // 2
    if n % 2 == 1:
        return round(float(s[mid]), 2)
    return round(float((s[mid - 1] + s[mid]) / 2.0), 2)


def _get_bigmart_retailer(db: Session) -> Retailer | None:
    return db.query(Retailer).filter(Retailer.code == "bigmart").first()


def run_outlet_comparison(
    db: Session,
    outlet_type: str | None = None,
    location_type: str | None = None,
    outlet_size: str | None = None,
) -> dict[str, Any]:
    """Compare Big Mart's 10 outlets by recorded sales, product coverage, MRP, size, type, tier, and opening year."""
    bm = _get_bigmart_retailer(db)
    if bm is None:
        return {
            "status": "empty",
            "message": "Big Mart retailer record not found in SQLite database.",
            "outlets": [],
            "filter_options": {},
            "highlights": {},
        }

    rows = (
        db.query(SalesRecord, Product, Store)
        .join(Product, SalesRecord.product_id == Product.id)
        .join(Store, SalesRecord.store_id == Store.id)
        .filter(SalesRecord.retailer_id == bm.id)
        .all()
    )

    if not rows:
        return {
            "status": "empty",
            "message": "No Big Mart sales records found.",
            "outlets": [],
            "filter_options": {},
            "highlights": {},
        }

    all_types = set()
    all_tiers = set()
    all_sizes = set()

    outlet_buckets: dict[str, dict[str, Any]] = {}
    for sr, p, s in rows:
        otype = s.store_type or "Unknown"
        ltier = s.location_type or "Unknown"
        osize = s.store_size if s.store_size else "Missing"
        all_types.add(otype)
        all_tiers.add(ltier)
        all_sizes.add(osize)

        if outlet_type and otype != outlet_type:
            continue
        if location_type and ltier != location_type:
            continue
        if outlet_size and osize != outlet_size:
            continue

        b = outlet_buckets.setdefault(
            s.store_code,
            {
                "outlet_code": s.store_code,
                "outlet_name": s.store_name or f"Big Mart {s.store_code}",
                "outlet_type": otype,
                "outlet_size": osize,
                "location_type": ltier,
                "establishment_year": s.establishment_year,
                "sales_list": [],
                "mrp_list": [],
                "skus": set(),
            },
        )
        b["sales_list"].append(float(sr.total_sales))
        if sr.unit_mrp is not None:
            b["mrp_list"].append(float(sr.unit_mrp))
        b["skus"].add(p.sku_code)

    outlets: list[dict[str, Any]] = []
    for code, b in outlet_buckets.items():
        n = len(b["sales_list"])
        total_s = round(sum(b["sales_list"]), 2)
        avg_s = round(total_s / n, 2) if n > 0 else 0.0
        mrps = b["mrp_list"]
        avg_mrp = round(sum(mrps) / len(mrps), 2) if mrps else 0.0
        outlets.append(
            {
                "outlet_code": code,
                "outlet_name": b["outlet_name"],
                "outlet_type": b["outlet_type"],
                "outlet_size": b["outlet_size"],
                "location_type": b["location_type"],
                "establishment_year": b["establishment_year"],
                "record_count": n,
                "unique_products": len(b["skus"]),
                "total_sales": total_s,
                "avg_sales_per_record": avg_s,
                "median_sales": _safe_median(b["sales_list"]),
                "avg_mrp": avg_mrp,
                "min_mrp": round(min(mrps), 2) if mrps else 0.0,
                "max_mrp": round(max(mrps), 2) if mrps else 0.0,
            }
        )

    outlets.sort(key=lambda o: o["total_sales"], reverse=True)
    for idx, o in enumerate(outlets, start=1):
        o["sales_rank"] = idx

    highlights = {}
    if outlets:
        highest_total = max(outlets, key=lambda o: o["total_sales"])
        lowest_total = min(outlets, key=lambda o: o["total_sales"])
        highest_avg = max(outlets, key=lambda o: o["avg_sales_per_record"])
        lowest_avg = min(outlets, key=lambda o: o["avg_sales_per_record"])
        highlights = {
            "highest_by_total_sales": {
                "outlet_code": highest_total["outlet_code"],
                "outlet_type": highest_total["outlet_type"],
                "value": highest_total["total_sales"],
            },
            "lowest_by_total_sales": {
                "outlet_code": lowest_total["outlet_code"],
                "outlet_type": lowest_total["outlet_type"],
                "value": lowest_total["total_sales"],
            },
            "highest_by_avg_sales": {
                "outlet_code": highest_avg["outlet_code"],
                "outlet_type": highest_avg["outlet_type"],
                "value": highest_avg["avg_sales_per_record"],
            },
            "lowest_by_avg_sales": {
                "outlet_code": lowest_avg["outlet_code"],
                "outlet_type": lowest_avg["outlet_type"],
                "value": lowest_avg["avg_sales_per_record"],
            },
        }

    return {
        "status": "ready" if outlets else "empty_filtered",
        "outlet_count": len(outlets),
        "profitability_note": (
            "Differences in recorded outlet sales reflect gross Item_Outlet_Sales in bigmart_dataset.csv "
            "and do not prove overall business profitability, margins, or operating costs."
        ),
        "filter_options": {
            "outlet_types": sorted(all_types),
            "location_types": sorted(all_tiers),
            "outlet_sizes": sorted(all_sizes),
        },
        "highlights": highlights,
        "outlets": outlets,
    }


def compare_product_mrp_across_outlets(
    db: Session,
    search: str | None = None,
    category: str | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    """
    Search Big Mart SKUs by Item_Identifier / Item_Type and inspect recorded Item_MRP
    and Item_Outlet_Sales across all carrying outlets.
    """
    bm = _get_bigmart_retailer(db)
    if bm is None:
        return {"total": 0, "categories": [], "items": [], "mrp_note": ""}

    rows = (
        db.query(SalesRecord, Product, Store)
        .join(Product, SalesRecord.product_id == Product.id)
        .join(Store, SalesRecord.store_id == Store.id)
        .filter(SalesRecord.retailer_id == bm.id)
        .all()
    )

    categories_set = set()
    sku_buckets: dict[str, dict[str, Any]] = {}
    q = search.strip().lower() if search else ""

    for sr, p, s in rows:
        cat = p.category or "Uncategorized"
        categories_set.add(cat)
        if category and cat != category:
            continue
        if q and q not in p.sku_code.lower() and q not in cat.lower():
            continue

        b = sku_buckets.setdefault(
            p.sku_code,
            {
                "sku_code": p.sku_code,
                "category": cat,
                "broad_category": p.broad_category,
                "fat_content": p.fat_content,
                "weight_value": p.weight_value,
                "outlet_records": [],
            },
        )
        b["outlet_records"].append(
            {
                "outlet_code": s.store_code,
                "outlet_type": s.store_type,
                "location_type": s.location_type,
                "outlet_size": s.store_size or "Missing",
                "mrp": round(float(sr.unit_mrp), 2) if sr.unit_mrp is not None else None,
                "total_sales": round(float(sr.total_sales), 2),
            }
        )

    all_items: list[dict[str, Any]] = []
    for sku, b in sorted(sku_buckets.items()):
        recs = sorted(b["outlet_records"], key=lambda r: r["outlet_code"])
        mrps = [r["mrp"] for r in recs if r["mrp"] is not None]
        sales = [r["total_sales"] for r in recs]
        n = len(recs)
        avg_mrp = round(sum(mrps) / len(mrps), 2) if mrps else 0.0
        min_mrp = round(min(mrps), 2) if mrps else 0.0
        max_mrp = round(max(mrps), 2) if mrps else 0.0
        total_sales = round(sum(sales), 2)
        avg_sales = round(total_sales / n, 2) if n > 0 else 0.0
        all_items.append(
            {
                "sku_code": sku,
                "category": b["category"],
                "broad_category": b["broad_category"],
                "fat_content": b["fat_content"],
                "weight_value": b["weight_value"],
                "outlets_stocked_count": n,
                "avg_mrp": avg_mrp,
                "min_mrp": min_mrp,
                "max_mrp": max_mrp,
                "mrp_spread": round(max_mrp - min_mrp, 2),
                "total_sales": total_sales,
                "avg_sales": avg_sales,
                "outlet_records": recs,
            }
        )

    total = len(all_items)
    sliced = all_items[offset : offset + limit]
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "categories": sorted(categories_set),
        "mrp_note": (
            "Item_MRP values represent recorded Maximum Retail Price, not verified selling prices."
        ),
        "items": sliced,
    }


def run_outlet_mrp_basket(db: Session, basket_items: list[dict[str, Any]]) -> dict[str, Any]:
    """
    Calculate MRP-based estimated basket costs across Big Mart's 10 outlets.
    Enforces strict completeness: outlets missing any requested Item_Identifier
    are marked incomplete and NEVER declared lowest-cost for the entire basket.
    """
    bm = _get_bigmart_retailer(db)
    if bm is None:
        return {"status": "empty", "message": "Big Mart data unavailable.", "outlet_results": []}

    # Consolidate duplicate SKU requests
    requested_qty: dict[str, float] = defaultdict(float)
    for item in basket_items:
        sku = str(item.get("sku_code", "")).strip().upper()
        qty = float(item.get("quantity", 1.0))
        if sku and qty > 0:
            requested_qty[sku] += qty

    if not requested_qty:
        return {
            "status": "invalid",
            "message": "Provide at least one valid Item_Identifier with quantity > 0.",
            "outlet_results": [],
        }

    stores = (
        db.query(Store)
        .filter(Store.retailer_id == bm.id)
        .order_by(Store.store_code)
        .all()
    )
    rows = (
        db.query(SalesRecord, Product, Store)
        .join(Product, SalesRecord.product_id == Product.id)
        .join(Store, SalesRecord.store_id == Store.id)
        .filter(SalesRecord.retailer_id == bm.id, Product.sku_code.in_(list(requested_qty.keys())))
        .all()
    )

    # Index SKU MRP per outlet
    outlet_sku_mrp: dict[str, dict[str, dict[str, Any]]] = defaultdict(dict)
    for sr, p, s in rows:
        if sr.unit_mrp is not None:
            outlet_sku_mrp[s.store_code][p.sku_code] = {
                "sku_code": p.sku_code,
                "category": p.category,
                "mrp": float(sr.unit_mrp),
            }

    total_requested_skus = len(requested_qty)
    outlet_results: list[dict[str, Any]] = []
    complete_outlets: list[dict[str, Any]] = []

    for store in stores:
        carried = outlet_sku_mrp.get(store.store_code, {})
        matched_lines = []
        missing_skus = []

        for sku, qty in requested_qty.items():
            rec = carried.get(sku)
            if rec is None:
                missing_skus.append(sku)
            else:
                line_mrp = round(rec["mrp"] * qty, 2)
                matched_lines.append(
                    {
                        "sku_code": sku,
                        "category": rec["category"],
                        "quantity": qty,
                        "unit_mrp": round(rec["mrp"], 2),
                        "line_mrp_total": line_mrp,
                    }
                )

        is_complete = len(missing_skus) == 0 and len(matched_lines) == total_requested_skus
        subtotal = round(sum(x["line_mrp_total"] for x in matched_lines), 2)
        entry = {
            "outlet_code": store.store_code,
            "outlet_type": store.store_type,
            "location_type": store.location_type,
            "outlet_size": store.store_size or "Missing",
            "is_complete_basket": is_complete,
            "comparison_status": (
                "Complete Basket (MRP Estimate)"
                if is_complete
                else f"Incomplete Basket (Missing {len(missing_skus)} of {total_requested_skus} SKUs)"
            ),
            "matched_items_count": len(matched_lines),
            "missing_items_count": len(missing_skus),
            "missing_skus": missing_skus,
            "estimated_mrp_basket_total": subtotal if is_complete else None,
            "matched_subset_mrp_total": subtotal,
            "matched_lines": matched_lines,
        }
        outlet_results.append(entry)
        if is_complete:
            complete_outlets.append(entry)

    lowest_complete = None
    highest_complete = None
    if complete_outlets:
        lowest_complete = min(complete_outlets, key=lambda o: o["estimated_mrp_basket_total"])
        highest_complete = max(complete_outlets, key=lambda o: o["estimated_mrp_basket_total"])

    if len(complete_outlets) == len(stores) and complete_outlets:
        overall_status = "complete"
        summary_msg = (
            f"All {len(stores)} outlets contain records for all {total_requested_skus} requested Item_Identifier(s). "
            f"Lowest MRP-based estimate: {lowest_complete['outlet_code']} (₹{lowest_complete['estimated_mrp_basket_total']:.2f})."
        )
    elif len(complete_outlets) > 0:
        overall_status = "partial_across_outlets"
        summary_msg = (
            f"{len(complete_outlets)} of {len(stores)} outlets have complete matching records for all {total_requested_skus} SKUs. "
            f"Outlets with missing products are marked incomplete and excluded from full-basket ranking."
        )
    else:
        overall_status = "incomplete"
        summary_msg = (
            f"Incomplete comparison: no single Big Mart outlet carries records for all {total_requested_skus} selected SKU(s) simultaneously. "
            "No outlet is declared lowest-cost for the entire basket."
        )

    # Sort complete outlets first (by MRP total asc), then incomplete outlets (by matched count desc)
    outlet_results.sort(
        key=lambda o: (
            0 if o["is_complete_basket"] else 1,
            o["estimated_mrp_basket_total"] if o["estimated_mrp_basket_total"] is not None else 1e12,
            -o["matched_items_count"],
            o["outlet_code"],
        )
    )

    return {
        "status": overall_status,
        "message": summary_msg,
        "requested_skus_count": total_requested_skus,
        "complete_outlets_count": len(complete_outlets),
        "incomplete_outlets_count": len(stores) - len(complete_outlets),
        "lowest_complete_mrp_outlet": {
            "outlet_code": lowest_complete["outlet_code"],
            "estimated_mrp_total": lowest_complete["estimated_mrp_basket_total"],
        }
        if lowest_complete
        else None,
        "highest_complete_mrp_outlet": {
            "outlet_code": highest_complete["outlet_code"],
            "estimated_mrp_total": highest_complete["estimated_mrp_basket_total"],
        }
        if highest_complete
        else None,
        "disclaimer": (
            "MRP-BASED ESTIMATE ONLY — NOT VERIFIED SELLING PRICES. Does not claim discounts, "
            "customer savings, live stock availability, or real-world store profitability."
        ),
        "outlet_results": outlet_results,
    }
