"""Leak-free scikit-learn preprocessing transformer for Big Mart ML pipeline."""

import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin

from preprocessing.bigmart_preprocessing import (
    BROAD_CATEGORY_MAP,
    FAT_CONTENT_MAP,
    REFERENCE_YEAR,
)


class BigMartFeaturePreprocessor(BaseEstimator, TransformerMixin):
    """
    Fits all imputation statistics strictly on X_train to prevent data leakage.
    Handles missing Item_Weight, missing Outlet_Size, zero Item_Visibility,
    fat-content normalization, broad item category extraction, and Outlet_Age.
    """

    NUMERIC_OUTPUT_COLS = [
        "Item_Weight",
        "Item_Visibility",
        "Item_Visibility_MeanRatio",
        "Item_MRP",
        "Outlet_Age",
        "Weight_Was_Missing",
        "Visibility_Was_Zero",
        "Outlet_Size_Was_Missing",
    ]
    CATEGORICAL_OUTPUT_COLS = [
        "Item_Fat_Content_Clean",
        "Item_Type",
        "Item_Category_Broad",
        "Outlet_Identifier",
        "Outlet_Size",
        "Outlet_Location_Type",
        "Outlet_Type",
    ]

    def fit(self, X: pd.DataFrame, y=None):
        df = self._normalize_input_df(X)

        # 1. Item_Weight medians learned solely from X_train
        self.global_weight_median_ = float(df["Item_Weight"].median())
        if np.isnan(self.global_weight_median_):
            self.global_weight_median_ = 12.6
        self.item_weight_medians_ = (
            df.groupby("Item_Identifier")["Item_Weight"].median().dropna().to_dict()
        )

        # 2. Positive Item_Visibility means learned solely from X_train
        pos_vis = df[df["Item_Visibility"] > 0]
        self.global_visibility_mean_ = float(pos_vis["Item_Visibility"].mean())
        if np.isnan(self.global_visibility_mean_) or self.global_visibility_mean_ <= 0:
            self.global_visibility_mean_ = 0.066
        self.item_visibility_means_ = (
            pos_vis.groupby("Item_Identifier")["Item_Visibility"].mean().dropna().to_dict()
        )

        # 3. Outlet_Size modes by Outlet_Type learned solely from X_train
        non_null_sizes = df.dropna(subset=["Outlet_Size"])
        if len(non_null_sizes) > 0:
            self.global_outlet_size_mode_ = str(non_null_sizes["Outlet_Size"].mode().iloc[0])
            self.outlet_size_by_type_ = {}
            for otype, grp in non_null_sizes.groupby("Outlet_Type"):
                modes = grp["Outlet_Size"].mode()
                if len(modes) > 0:
                    self.outlet_size_by_type_[otype] = str(modes.iloc[0])
        else:
            self.global_outlet_size_mode_ = "Medium"
            self.outlet_size_by_type_ = {}

        return self

    def transform(self, X: pd.DataFrame) -> pd.DataFrame:
        df = self._normalize_input_df(X)

        # Missingness indicator features
        df["Weight_Was_Missing"] = df["Item_Weight"].isna().astype(int)
        df["Visibility_Was_Zero"] = (df["Item_Visibility"].isna() | (df["Item_Visibility"] == 0)).astype(int)
        df["Outlet_Size_Was_Missing"] = df["Outlet_Size"].isna().astype(int)

        # Impute Item_Weight strictly using X_train lookup
        mapped_weights = df["Item_Identifier"].map(self.item_weight_medians_)
        df["Item_Weight"] = (
            df["Item_Weight"].fillna(mapped_weights).fillna(self.global_weight_median_).astype(float)
        )

        # Impute zero/missing Item_Visibility strictly using X_train positive means
        mapped_vis = df["Item_Identifier"].map(self.item_visibility_means_).fillna(
            self.global_visibility_mean_
        )
        zero_or_na_vis = df["Item_Visibility"].isna() | (df["Item_Visibility"] <= 0)
        df.loc[zero_or_na_vis, "Item_Visibility"] = mapped_vis.loc[zero_or_na_vis]
        df["Item_Visibility"] = df["Item_Visibility"].astype(float)
        df["Item_Visibility_MeanRatio"] = (df["Item_Visibility"] / mapped_vis).astype(float)

        # Impute Outlet_Size strictly using X_train Outlet_Type modes
        mapped_size = df["Outlet_Type"].map(self.outlet_size_by_type_).fillna(
            self.global_outlet_size_mode_
        )
        df["Outlet_Size"] = df["Outlet_Size"].fillna(mapped_size).astype(str)

        # Deterministic feature standardization
        df["Item_Category_Broad"] = (
            df["Item_Identifier"].astype(str).str[:2].map(BROAD_CATEGORY_MAP).fillna("Other")
        )
        df["Item_Fat_Content_Clean"] = (
            df["Item_Fat_Content"].astype(str).str.strip().map(FAT_CONTENT_MAP).fillna("Low Fat")
        )
        df.loc[df["Item_Category_Broad"] == "Non-Consumable", "Item_Fat_Content_Clean"] = "Non-Edible"
        df["Outlet_Age"] = REFERENCE_YEAR - df["Outlet_Establishment_Year"].astype(int)
        df["Item_MRP"] = df["Item_MRP"].astype(float)

        return df[self.NUMERIC_OUTPUT_COLS + self.CATEGORICAL_OUTPUT_COLS]

    @staticmethod
    def _normalize_input_df(X: pd.DataFrame) -> pd.DataFrame:
        df = X.copy() if isinstance(X, pd.DataFrame) else pd.DataFrame(X)
        for col in ["Item_Identifier", "Item_Fat_Content", "Item_Type", "Outlet_Identifier", "Outlet_Location_Type", "Outlet_Type"]:
            if col in df.columns:
                df[col] = df[col].where(df[col].notna(), "Unknown").astype(str).str.strip()
        if "Outlet_Size" in df.columns:
            df["Outlet_Size"] = df["Outlet_Size"].replace({"": np.nan, "None": np.nan, "nan": np.nan})
        return df
