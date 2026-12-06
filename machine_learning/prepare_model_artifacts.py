"""
Prepare companion Linear Regression & XGBoost artifacts (without retraining Random Forest)
and extract real feature importances/coefficients for Page 6.
"""

import json
import joblib
import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.model_selection import train_test_split
from xgboost import XGBRegressor

from config import (
    BEST_MODEL_PATH,
    BIGMART_RAW_CSV,
    LINEAR_MODEL_PATH,
    ML_FEATURE_IMPORTANCE_JSON,
    MODELS_DIR,
    XGBOOST_MODEL_PATH,
)
from machine_learning.train_bigmart import FEATURE_COLUMNS, TARGET_COLUMN, build_model_pipeline


def _extract_top_importances(pipeline, top_n: int = 15) -> list[dict]:
    col_tf = pipeline.named_steps["encoding_scaling"]
    reg = pipeline.named_steps["regressor"]
    raw_names = col_tf.get_feature_names_out()
    clean_names = [
        str(n).replace("num__", "").replace("cat__", "") for n in raw_names
    ]

    if hasattr(reg, "feature_importances_"):
        vals = reg.feature_importances_
        metric_type = "importance"
    elif hasattr(reg, "coef_"):
        coefs = np.abs(reg.coef_)
        total = float(np.sum(coefs)) or 1.0
        vals = coefs / total
        metric_type = "normalized_abs_coef"
    else:
        return []

    pairs = [
        {"feature": name, "importance": round(float(val), 5), "metric_type": metric_type}
        for name, val in zip(clean_names, vals)
    ]
    pairs.sort(key=lambda x: x["importance"], reverse=True)
    return pairs[:top_n]


def prepare_artifacts() -> dict:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    rf_pipeline = joblib.load(BEST_MODEL_PATH)

    df = pd.read_csv(BIGMART_RAW_CSV)
    X = df[FEATURE_COLUMNS].copy()
    y = df[TARGET_COLUMN].astype(float).copy()
    X_train, _, y_train, _ = train_test_split(X, y, test_size=0.20, random_state=42)

    if not LINEAR_MODEL_PATH.exists():
        lr_pipeline = build_model_pipeline(LinearRegression())
        lr_pipeline.fit(X_train, y_train)
        joblib.dump(lr_pipeline, LINEAR_MODEL_PATH)
    else:
        lr_pipeline = joblib.load(LINEAR_MODEL_PATH)

    if not XGBOOST_MODEL_PATH.exists():
        xgb_pipeline = build_model_pipeline(
            XGBRegressor(
                n_estimators=220,
                max_depth=4,
                learning_rate=0.05,
                subsample=0.8,
                colsample_bytree=0.8,
                reg_alpha=0.1,
                reg_lambda=1.0,
                random_state=42,
                n_jobs=1,
                objective="reg:squarederror",
            )
        )
        xgb_pipeline.fit(X_train, y_train)
        joblib.dump(xgb_pipeline, XGBOOST_MODEL_PATH)
    else:
        xgb_pipeline = joblib.load(XGBOOST_MODEL_PATH)

    importances = {
        "Random Forest": _extract_top_importances(rf_pipeline, top_n=15),
        "XGBoost": _extract_top_importances(xgb_pipeline, top_n=15),
        "Linear Regression": _extract_top_importances(lr_pipeline, top_n=15),
    }

    ML_FEATURE_IMPORTANCE_JSON.parent.mkdir(parents=True, exist_ok=True)
    with open(ML_FEATURE_IMPORTANCE_JSON, "w", encoding="utf-8") as f:
        json.dump(importances, f, indent=2)

    return {k: len(v) for k, v in importances.items()}


if __name__ == "__main__":
    print(json.dumps(prepare_artifacts(), indent=2))
