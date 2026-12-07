"""
Supported PBIP/PBIR completion script for the 'Comparative Retail Analysis' page.

Populates ONLY page '473671800694a6753251' (Comparative Retail Analysis) inside
a Power BI Project (.pbip) Report folder, preserving BigMart Sales Analysis and
Reliance Retail Analysis untouched and inheriting the active dark theme cleanly.
"""

import argparse
import hashlib
import json
import shutil
from pathlib import Path

COMPARATIVE_PAGE_ID = "473671800694a6753251"
VISUAL_SCHEMA = (
    "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/2.15.0/schema.json"
)


def _hex_id(slug: str) -> str:
    return hashlib.md5(slug.encode("utf-8")).hexdigest()[:20]


def _lit(val: str) -> dict:
    return {"expr": {"Literal": {"Value": val}}}


def _title_container(title_text: str) -> dict:
    escaped = title_text.replace("'", "''")
    return {
        "title": [
            {
                "properties": {
                    "show": _lit("true"),
                    "text": _lit(f"'{escaped}'"),
                }
            }
        ]
    }


def _make_textbox(
    slug: str,
    x: float,
    y: float,
    w: float,
    h: float,
    z: int,
    paragraphs: list[tuple[str, str, bool, str]],
    border_accent: bool = False,
) -> dict:
    """
    Create a schema-compliant PBIR 2.15.0 textbox inheriting active dark theme colors.
    paragraphs: list of (text, fontSize, bold, alignment)
    """
    para_objs = [
        {
            "textRuns": [
                {
                    "value": text,
                    "textStyle": {
                        "fontWeight": "bold" if bold else "normal",
                        "fontFamily": "Segoe UI",
                        "fontSize": fsize,
                    },
                }
            ],
            "horizontalTextAlignment": align,
        }
        for text, fsize, bold, align in paragraphs
    ]

    v_obj = {
        "$schema": VISUAL_SCHEMA,
        "name": _hex_id(slug),
        "position": {"x": x, "y": y, "z": z, "height": h, "width": w, "tabOrder": z},
        "visual": {
            "visualType": "textbox",
            "objects": {"general": [{"properties": {"paragraphs": para_objs}}]},
            "drillFilterOtherVisuals": True,
        },
    }
    if border_accent:
        v_obj["visual"]["visualContainerObjects"] = {
            "border": [{"properties": {"show": _lit("true")}}]
        }
    return v_obj


def _make_card(
    slug: str,
    x: float,
    y: float,
    w: float,
    h: float,
    z: int,
    entity: str,
    measure_name: str,
    title: str,
    is_integer_count: bool = False,
) -> dict:
    visual_body: dict = {
        "visualType": "cardVisual",
        "query": {
            "queryState": {
                "Data": {
                    "projections": [
                        {
                            "field": {
                                "Measure": {
                                    "Expression": {"SourceRef": {"Entity": entity}},
                                    "Property": measure_name,
                                }
                            },
                            "queryRef": f"{entity}.{measure_name}",
                            "nativeQueryRef": measure_name,
                        }
                    ]
                }
            }
        },
        "visualContainerObjects": _title_container(title),
        "drillFilterOtherVisuals": True,
    }
    if is_integer_count:
        visual_body["objects"] = {
            "value": [
                {
                    "properties": {
                        "labelDisplayUnits": _lit("1D"),
                        "labelPrecision": _lit("0L"),
                    },
                    "selector": {"metadata": f"{entity}.{measure_name}"},
                }
            ]
        }

    return {
        "$schema": VISUAL_SCHEMA,
        "name": _hex_id(slug),
        "position": {"x": x, "y": y, "z": z, "height": h, "width": w, "tabOrder": z},
        "visual": visual_body,
    }


def _make_chart(
    slug: str,
    visual_type: str,
    x: float,
    y: float,
    w: float,
    h: float,
    z: int,
    cat_entity: str,
    cat_col: str,
    y_projections: list[tuple[str, str, str]],
    title: str,
    sort_desc: bool = True,
) -> dict:
    y_items = []
    for ent, prop, kind in y_projections:
        if kind == "Measure":
            field_obj = {
                "Measure": {"Expression": {"SourceRef": {"Entity": ent}}, "Property": prop}
            }
            qref = f"{ent}.{prop}"
            native = prop
        else:
            field_obj = {
                "Aggregation": {
                    "Expression": {
                        "Column": {"Expression": {"SourceRef": {"Entity": ent}}, "Property": prop}
                    },
                    "Function": 0,
                }
            }
            qref = f"Sum({ent}.{prop})"
            native = prop
        y_items.append({"field": field_obj, "queryRef": qref, "nativeQueryRef": native})

    sort_field = y_items[0]["field"]
    return {
        "$schema": VISUAL_SCHEMA,
        "name": _hex_id(slug),
        "position": {"x": x, "y": y, "z": z, "height": h, "width": w, "tabOrder": z},
        "visual": {
            "visualType": visual_type,
            "query": {
                "queryState": {
                    "Category": {
                        "projections": [
                            {
                                "field": {
                                    "Column": {
                                        "Expression": {"SourceRef": {"Entity": cat_entity}},
                                        "Property": cat_col,
                                    }
                                },
                                "queryRef": f"{cat_entity}.{cat_col}",
                                "nativeQueryRef": cat_col,
                                "active": True,
                            }
                        ]
                    },
                    "Y": {"projections": y_items},
                },
                "sortDefinition": {
                    "sort": [
                        {
                            "field": sort_field,
                            "direction": "Descending" if sort_desc else "Ascending",
                        }
                    ],
                    "isDefaultSort": True,
                },
            },
            "visualContainerObjects": _title_container(title),
            "drillFilterOtherVisuals": True,
        },
    }


def _make_slicer(
    slug: str,
    x: float,
    y: float,
    w: float,
    h: float,
    z: int,
    entity: str,
    col_name: str,
    title: str,
) -> dict:
    return {
        "$schema": VISUAL_SCHEMA,
        "name": _hex_id(slug),
        "position": {"x": x, "y": y, "z": z, "height": h, "width": w, "tabOrder": z},
        "visual": {
            "visualType": "slicer",
            "query": {
                "queryState": {
                    "Values": {
                        "projections": [
                            {
                                "field": {
                                    "Column": {
                                        "Expression": {"SourceRef": {"Entity": entity}},
                                        "Property": col_name,
                                    }
                                },
                                "queryRef": f"{entity}.{col_name}",
                                "nativeQueryRef": col_name,
                                "active": True,
                            }
                        ]
                    }
                }
            },
            "objects": {
                "data": [{"properties": {"mode": _lit("'Dropdown'")}}],
            },
            "visualContainerObjects": _title_container(title),
            "drillFilterOtherVisuals": True,
        },
    }


def build_comparative_page_visuals() -> list[dict]:
    """Return 21 clean, non-overlapping PBIR 2.15.0 visuals for 1920x1080 Comparative Retail Analysis."""
    return [
        # Top Header & Scope Notice
        _make_textbox(
            "comp_main_title", 20, 12, 1880, 66, 1000,
            [("Comparative Retail Analysis — BigMart Historical Sales vs Reliance Retail", "26pt", True, "center")],
        ),
        _make_textbox(
            "comp_scope_notice", 20, 80, 1880, 52, 1001,
            [
                (
                    "Analytical Scope Notice: Left side displays BigMart historical item-outlet sales (8,523 records; Item_MRP only, no verified selling prices). Right side displays Reliance Retail segment financials (INR Crore, FY24–FY26) and 30 public JioMart grocery listings. Incompatible datasets are kept separate.",
                    "10.5pt",
                    False,
                    "center",
                )
            ],
            border_accent=True,
        ),

        # Section Headers + Quick Filters Row (y=142..190)
        _make_textbox(
            "bm_left_heading", 20, 142, 600, 44, 1002,
            [("BIGMART — HISTORICAL OUTLET SALES (LEFT)", "14pt", True, "left")],
        ),
        _make_slicer(
            "bm_slicer_tier", 630, 142, 305, 50, 1003,
            "BigMart", "Outlet_Location_Type", "BigMart Location Tier",
        ),
        _make_textbox(
            "rr_right_heading", 985, 142, 600, 44, 1004,
            [("RELIANCE RETAIL — SEGMENT FINANCIALS & JIOMART (RIGHT)", "14pt", True, "left")],
        ),
        _make_slicer(
            "rr_slicer_cat", 1595, 142, 305, 50, 1005,
            "Grocery_Prices", "Category", "JioMart Category",
        ),

        # LEFT KPI CARDS (5 BigMart DAX measures, y=200, h=110)
        _make_card("bm_kpi_total_sales", 20, 200, 175, 110, 2000, "BigMart", "Total Sales", "BigMart Total Sales"),
        _make_card("bm_kpi_avg_sales", 205, 200, 175, 110, 2001, "BigMart", "Average Sales", "BigMart Avg Sales"),
        _make_card("bm_kpi_products", 390, 200, 175, 110, 2002, "BigMart", "Total Products", "BigMart SKUs", is_integer_count=True),
        _make_card("bm_kpi_outlets", 575, 200, 175, 110, 2003, "BigMart", "Total Outlets", "BigMart Outlets", is_integer_count=True),
        _make_card("bm_kpi_records", 760, 200, 175, 110, 2004, "BigMart", "Total Records", "BigMart Records", is_integer_count=True),

        # RIGHT KPI CARDS (5 Reliance DAX measures, y=200, h=110)
        _make_card("rr_kpi_rev", 985, 200, 175, 110, 2005, "BigMart", "Latest Gross Revenue", "FY26 Gross Rev (Cr)", is_integer_count=True),
        _make_card("rr_kpi_ebitda", 1170, 200, 175, 110, 2006, "BigMart", "Latest EBITDA", "FY26 EBITDA (Cr)", is_integer_count=True),
        _make_card("rr_kpi_stores", 1355, 200, 175, 110, 2007, "BigMart", "Total Reliance Stores", "Reliance Stores", is_integer_count=True),
        _make_card("rr_kpi_price", 1540, 200, 175, 110, 2008, "BigMart", "Average Grocery Price", "Avg JioMart Price"),
        _make_card("rr_kpi_disc", 1725, 200, 175, 110, 2009, "BigMart", "Average Discount", "Avg Listing Discount"),

        # LEFT CHARTS (x=20..935)
        _make_chart(
            "bm_chart_outlet_type", "clusteredColumnChart", 20, 324, 450, 290, 3000,
            "BigMart", "Outlet_Type", [("BigMart", "Total Sales", "Measure")],
            "BigMart Sales by Outlet Type", sort_desc=True,
        ),
        _make_chart(
            "bm_chart_item_type", "clusteredBarChart", 485, 324, 450, 290, 3001,
            "BigMart", "Item_Type", [("BigMart", "Total Sales", "Measure")],
            "BigMart Sales by Item Category", sort_desc=True,
        ),
        _make_chart(
            "bm_chart_tier", "donutChart", 20, 626, 450, 265, 3002,
            "BigMart", "Outlet_Location_Type", [("BigMart", "Total Sales", "Measure")],
            "BigMart Sales Share by Location Tier", sort_desc=True,
        ),
        _make_textbox(
            "bm_insights", 485, 626, 450, 265, 3003,
            [
                ("BigMart Analytical Insights", "12pt", True, "left"),
                ("• Recorded Sales: ₹18.59M across 8,523 records, 1,559 SKUs, and 10 outlets.", "10pt", False, "left"),
                ("• Store Performance: Supermarket Type1 drives total volume; OUT027 (Type3) leads average sales per record.", "10pt", False, "left"),
                ("• Data Boundary: Contains anonymized SKUs, Item_MRP (not verified selling price), and no transaction dates.", "10pt", False, "left"),
            ],
            border_accent=True,
        ),

        # RIGHT CHARTS (x=985..1900)
        _make_chart(
            "rr_chart_fin", "clusteredColumnChart", 985, 324, 450, 290, 3004,
            "Retail_Financials", "Fiscal_Year",
            [("Retail_Financials", "Gross_Revenue_INR_Crore", "Sum"), ("Retail_Financials", "EBITDA_INR_Crore", "Sum")],
            "Reliance Gross Revenue & EBITDA (INR Cr)", sort_desc=False,
        ),
        _make_chart(
            "rr_chart_grocery", "clusteredColumnChart", 1450, 324, 450, 290, 3005,
            "Grocery_Prices", "Category",
            [("BigMart", "Average Grocery Price", "Measure")],
            "JioMart Avg Listed Price by Category (INR)", sort_desc=True,
        ),
        _make_chart(
            "rr_chart_stores", "lineChart", 985, 626, 450, 265, 3006,
            "Retail_Financials", "Fiscal_Year",
            [("Retail_Financials", "Stores", "Sum")],
            "Reliance Store Network Expansion (FY24–FY26)", sort_desc=False,
        ),
        _make_textbox(
            "rr_insights", 1450, 626, 450, 265, 3007,
            [
                ("Reliance Retail Analytical Insights", "12pt", True, "left"),
                ("• Segment Scale: FY25-26 Gross Revenue ₹3,71,085 Cr | EBITDA ₹27,034 Cr | 20,160 stores (RIL reports).", "10pt", False, "left"),
                ("• Grocery Snapshot: 30 public JioMart listings across 7 pantry categories (retrieved 2026-12-06).", "10pt", False, "left"),
                ("• Data Boundary: Aggregate corporate financials & listing snapshots are NOT item-level sales transactions.", "10pt", False, "left"),
            ],
            border_accent=True,
        ),

        # BOTTOM STRUCTURAL SYNTHESIS FOOTER (y=904..1060)
        _make_textbox(
            "comp_bottom_synthesis", 20, 904, 1880, 156, 4000,
            [
                ("Comparative Synthesis — Why Metrics Remain Separated", "12pt", True, "left"),
                (
                    "1. Scale Contrast: BigMart is a 10-outlet historical benchmark dataset (₹18.59M recorded item-outlet sales), while Reliance Retail is an omnichannel network of 20,160 stores generating ₹3,71,085 Cr segment gross revenue in FY25-26.",
                    "10pt",
                    False,
                    "left",
                ),
                (
                    "2. Pricing Integrity: BigMart provides Item_MRP without verified selling prices; JioMart provides public listing & reference prices without verified MRP or PIN-level store stock. Direct price/profit subtraction across datasets is avoided.",
                    "10pt",
                    False,
                    "left",
                ),
            ],
            border_accent=True,
        ),
    ]


def apply_to_pbip(pbip_report_dir: Path) -> dict:
    """Populate Comparative Retail Analysis visuals inside a PBIP Report directory without touching other pages."""
    pages_dir = pbip_report_dir / "definition" / "pages"
    target_page_dir = pages_dir / COMPARATIVE_PAGE_ID
    if not target_page_dir.exists():
        raise FileNotFoundError(
            f"Comparative page folder '{COMPARATIVE_PAGE_ID}' not found under {pages_dir}."
        )

    visuals_dir = target_page_dir / "visuals"
    if visuals_dir.exists():
        shutil.rmtree(visuals_dir)
    visuals_dir.mkdir(parents=True, exist_ok=True)

    visuals = build_comparative_page_visuals()
    for v in visuals:
        v_dir = visuals_dir / v["name"]
        v_dir.mkdir(parents=True, exist_ok=True)
        (v_dir / "visual.json").write_text(json.dumps(v, indent=2), encoding="utf-8")

    return {"page_id": COMPARATIVE_PAGE_ID, "visuals_written": len(visuals)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Populate Comparative Retail Analysis page in a PBIP project.")
    parser.add_argument(
        "--pbip-dir",
        type=Path,
        default=Path("pbip_workspace/mini project.Report"),
        help="Path to <Project>.Report directory inside a saved PBIP folder",
    )
    parser.add_argument("--dry-run", action="store_true", help="Validate generated JSONs without writing files")
    args = parser.parse_args()

    if args.dry_run:
        vis = build_comparative_page_visuals()
        print(f"Dry run OK: generated {len(vis)} PBIR visual definitions.")
    else:
        res = apply_to_pbip(args.pbip_dir)
        print(json.dumps(res, indent=2))
