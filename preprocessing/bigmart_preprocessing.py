"""Big Mart dataset cleaning, validation, and exploratory data analysis (EDA)."""

import json
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from config import (
    BIGMART_CLEANED_CSV,
    BIGMART_EDA_JSON,
    BIGMART_RAW_CSV,
    EDA_PLOTS_DIR,
)

EXPECTED_COLUMNS = [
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
    "Item_Outlet_Sales",
]

FAT_CONTENT_MAP = {
    "Low Fat": "Low Fat",
    "LF": "Low Fat",
    "low fat": "Low Fat",
    "Regular": "Regular",
    "reg": "Regular",
}

BROAD_CATEGORY_MAP = {
    "FD": "Food",
    "DR": "Drinks",
    "NC": "Non-Consumable",
}

REFERENCE_YEAR = 2013


def clean_and_validate_bigmart(
    raw_csv_path: Path = BIGMART_RAW_CSV,
    cleaned_csv_path: Path = BIGMART_CLEANED_CSV,
    eda_json_path: Path = BIGMART_EDA_JSON,
    eda_plots_dir: Path = EDA_PLOTS_DIR,
    generate_plots: bool = True,
) -> dict:
    """
    Validate raw Big Mart CSV (read-only), apply deterministic standardization without
    inventing missing values or selling prices, and compute EDA outputs.
    """
    raw_csv_path = Path(raw_csv_path)
    cleaned_csv_path = Path(cleaned_csv_path)
    eda_json_path = Path(eda_json_path)
    eda_plots_dir = Path(eda_plots_dir)

    df = pd.read_csv(raw_csv_path)

    missing_cols = [c for c in EXPECTED_COLUMNS if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Missing expected Big Mart columns: {missing_cols}")

    validation_checks = {
        "row_count": int(len(df)),
        "column_count": int(len(df.columns)),
        "exact_duplicate_rows": int(df.duplicated().sum()),
        "duplicate_item_outlet_pairs": int(
            df.duplicated(subset=["Item_Identifier", "Outlet_Identifier"]).sum()
        ),
        "negative_mrp_count": int((df["Item_MRP"] < 0).sum()),
        "negative_sales_count": int((df["Item_Outlet_Sales"] < 0).sum()),
        "negative_visibility_count": int((df["Item_Visibility"] < 0).sum()),
        "zero_visibility_count": int((df["Item_Visibility"] == 0).sum()),
        "missing_values_before_cleaning": {
            col: int(cnt) for col, cnt in df.isnull().sum().items() if cnt > 0
        },
        "schema_valid": True,
    }

    cleaned = df.copy()
    cleaned["Item_Identifier"] = cleaned["Item_Identifier"].astype(str).str.strip()
    cleaned["Outlet_Identifier"] = cleaned["Outlet_Identifier"].astype(str).str.strip()
    cleaned["Item_Type"] = cleaned["Item_Type"].astype(str).str.strip()

    cleaned["Item_Category_Broad"] = (
        cleaned["Item_Identifier"].str[:2].map(BROAD_CATEGORY_MAP).fillna("Other")
    )
    cleaned["Item_Fat_Content_Clean"] = (
        cleaned["Item_Fat_Content"].astype(str).str.strip().map(FAT_CONTENT_MAP).fillna("Other")
    )
    non_consumable_mask = cleaned["Item_Category_Broad"] == "Non-Consumable"
    cleaned.loc[non_consumable_mask, "Item_Fat_Content_Clean"] = "Non-Edible"

    cleaned["Outlet_Age"] = REFERENCE_YEAR - cleaned["Outlet_Establishment_Year"].astype(int)

    # Preserve missing values honestly without inventing weights, outlet sizes, or selling prices
    cleaned["Is_Weight_Missing"] = cleaned["Item_Weight"].isna()
    cleaned["Is_Outlet_Size_Missing"] = cleaned["Outlet_Size"].isna()
    cleaned["Is_Visibility_Zero"] = cleaned["Item_Visibility"] == 0.0
    cleaned["Selling_Price"] = np.nan
    cleaned["Is_Selling_Price_Verified"] = False

    cleaned_csv_path.parent.mkdir(parents=True, exist_ok=True)
    cleaned.to_csv(cleaned_csv_path, index=False)

    # Exploratory Data Analysis summary
    sales_by_outlet_type = (
        cleaned.groupby("Outlet_Type")["Item_Outlet_Sales"]
        .agg(["count", "mean", "median", "sum"])
        .round(2)
        .reset_index()
        .to_dict(orient="records")
    )
    sales_by_item_type = (
        cleaned.groupby("Item_Type")["Item_Outlet_Sales"]
        .agg(["count", "mean", "median", "sum"])
        .round(2)
        .sort_values("mean", ascending=False)
        .reset_index()
        .to_dict(orient="records")
    )
    sales_by_location = (
        cleaned.groupby("Outlet_Location_Type")["Item_Outlet_Sales"]
        .agg(["count", "mean", "median", "sum"])
        .round(2)
        .reset_index()
        .to_dict(orient="records")
    )
    sales_by_broad_cat = (
        cleaned.groupby("Item_Category_Broad")["Item_Outlet_Sales"]
        .agg(["count", "mean", "median", "sum"])
        .round(2)
        .reset_index()
        .to_dict(orient="records")
    )

    numeric_cols = [
        "Item_Weight",
        "Item_Visibility",
        "Item_MRP",
        "Outlet_Establishment_Year",
        "Outlet_Age",
        "Item_Outlet_Sales",
    ]
    corr_with_sales = {
        col: round(float(cleaned[col].corr(cleaned["Item_Outlet_Sales"])), 4)
        for col in numeric_cols
        if col != "Item_Outlet_Sales"
    }

    eda_summary = {
        "dataset_name": "bigmart_dataset.csv",
        "validation": validation_checks,
        "summary_metrics": {
            "total_records": int(len(cleaned)),
            "unique_products": int(cleaned["Item_Identifier"].nunique()),
            "unique_outlets": int(cleaned["Outlet_Identifier"].nunique()),
            "unique_categories": int(cleaned["Item_Type"].nunique()),
            "total_sales_revenue": round(float(cleaned["Item_Outlet_Sales"].sum()), 2),
            "mean_sales": round(float(cleaned["Item_Outlet_Sales"].mean()), 2),
            "median_sales": round(float(cleaned["Item_Outlet_Sales"].median()), 2),
            "std_sales": round(float(cleaned["Item_Outlet_Sales"].std()), 2),
            "min_sales": round(float(cleaned["Item_Outlet_Sales"].min()), 2),
            "max_sales": round(float(cleaned["Item_Outlet_Sales"].max()), 2),
            "mean_mrp": round(float(cleaned["Item_MRP"].mean()), 2),
            "min_mrp": round(float(cleaned["Item_MRP"].min()), 2),
            "max_mrp": round(float(cleaned["Item_MRP"].max()), 2),
            "verified_selling_prices_available": False,
        },
        "correlations_with_sales": corr_with_sales,
        "sales_by_outlet_type": sales_by_outlet_type,
        "sales_by_item_type": sales_by_item_type,
        "sales_by_location_type": sales_by_location,
        "sales_by_broad_category": sales_by_broad_cat,
        "fat_content_distribution_clean": {
            k: int(v) for k, v in cleaned["Item_Fat_Content_Clean"].value_counts().items()
        },
        "plots_generated": [],
    }

    if generate_plots:
        plot_paths = _generate_eda_plots(cleaned, eda_plots_dir)
        eda_summary["plots_generated"] = [str(p.as_posix()) for p in plot_paths]

    eda_json_path.parent.mkdir(parents=True, exist_ok=True)
    with open(eda_json_path, "w", encoding="utf-8") as f:
        json.dump(eda_summary, f, indent=2)

    return eda_summary


def _generate_eda_plots(df: pd.DataFrame, plots_dir: Path) -> list[Path]:
    plots_dir.mkdir(parents=True, exist_ok=True)
    generated: list[Path] = []

    # 1. Sales Distribution
    fig, ax = plt.subplots(figsize=(8, 4.5))
    ax.hist(df["Item_Outlet_Sales"], bins=40, color="#2563eb", edgecolor="white", alpha=0.85)
    ax.set_title("Big Mart: Item Outlet Sales Distribution")
    ax.set_xlabel("Item Outlet Sales")
    ax.set_ylabel("Frequency")
    fig.tight_layout()
    p1 = plots_dir / "sales_distribution.png"
    fig.savefig(p1, dpi=120)
    plt.close(fig)
    generated.append(p1)

    # 2. Mean Sales by Outlet Type
    fig, ax = plt.subplots(figsize=(8, 4.5))
    outlet_means = df.groupby("Outlet_Type")["Item_Outlet_Sales"].mean().sort_values()
    outlet_means.plot(kind="barh", ax=ax, color="#0f766e")
    ax.set_title("Big Mart: Mean Sales by Outlet Type")
    ax.set_xlabel("Mean Item Outlet Sales")
    fig.tight_layout()
    p2 = plots_dir / "sales_by_outlet_type.png"
    fig.savefig(p2, dpi=120)
    plt.close(fig)
    generated.append(p2)

    # 3. Mean Sales by Item Type
    fig, ax = plt.subplots(figsize=(9, 5.5))
    item_means = df.groupby("Item_Type")["Item_Outlet_Sales"].mean().sort_values()
    item_means.plot(kind="barh", ax=ax, color="#7c3aed")
    ax.set_title("Big Mart: Mean Sales by Item Type")
    ax.set_xlabel("Mean Item Outlet Sales")
    fig.tight_layout()
    p3 = plots_dir / "sales_by_item_type.png"
    fig.savefig(p3, dpi=120)
    plt.close(fig)
    generated.append(p3)

    # 4. Item MRP vs Item Outlet Sales
    fig, ax = plt.subplots(figsize=(8, 4.5))
    ax.scatter(df["Item_MRP"], df["Item_Outlet_Sales"], alpha=0.25, s=12, color="#d97706")
    ax.set_title("Big Mart: Item MRP vs Item Outlet Sales")
    ax.set_xlabel("Item MRP (Not Verified Selling Price)")
    ax.set_ylabel("Item Outlet Sales")
    fig.tight_layout()
    p4 = plots_dir / "mrp_vs_sales_scatter.png"
    fig.savefig(p4, dpi=120)
    plt.close(fig)
    generated.append(p4)

    return generated


if __name__ == "__main__":
    summary = clean_and_validate_bigmart()
    print(json.dumps(summary["summary_metrics"], indent=2))
