"""Train and evaluate leak-free Big Mart sales prediction models."""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from xgboost import XGBRegressor

from config import (
    BEST_MODEL_PATH,
    BIGMART_RAW_CSV,
    ML_EVALUATION_JSON,
    MODELS_DIR,
)
from database.models import MLModelEvaluation
from database.session import Base, SessionLocal, engine
from preprocessing.ml_transformers import BigMartFeaturePreprocessor

FEATURE_COLUMNS = [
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
]
TARGET_COLUMN = "Item_Outlet_Sales"


def build_model_pipeline(estimator) -> Pipeline:
    """Create an end-to-end leak-free sklearn Pipeline."""
    feature_prep = BigMartFeaturePreprocessor()
    col_transformer = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), BigMartFeaturePreprocessor.NUMERIC_OUTPUT_COLS),
            (
                "cat",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                BigMartFeaturePreprocessor.CATEGORICAL_OUTPUT_COLS,
            ),
        ],
        remainder="drop",
    )
    return Pipeline(
        steps=[
            ("feature_prep", feature_prep),
            ("encoding_scaling", col_transformer),
            ("regressor", estimator),
        ]
    )


def train_and_evaluate_bigmart(
    raw_csv_path: Path = BIGMART_RAW_CSV,
    models_dir: Path = MODELS_DIR,
    eval_json_path: Path = ML_EVALUATION_JSON,
    best_model_path: Path = BEST_MODEL_PATH,
    persist_to_db: bool = True,
) -> dict:
    """
    Split Big Mart data into train/test first, run 5-fold CV inside X_train only,
    evaluate Linear Regression, Random Forest, and XGBoost on held-out X_test,
    and persist the best model pipeline.
    """
    df = pd.read_csv(raw_csv_path)
    X = df[FEATURE_COLUMNS].copy()
    y = df[TARGET_COLUMN].astype(float).copy()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42
    )

    candidates = {
        "Linear Regression": LinearRegression(),
        "Random Forest": RandomForestRegressor(
            n_estimators=200,
            max_depth=8,
            min_samples_leaf=5,
            random_state=42,
            n_jobs=-1,
        ),
        "XGBoost": XGBRegressor(
            n_estimators=220,
            max_depth=4,
            learning_rate=0.05,
            subsample=0.8,
            colsample_bytree=0.8,
            reg_alpha=0.1,
            reg_lambda=1.0,
            random_state=42,
            n_jobs=-1,
            objective="reg:squarederror",
        ),
    }

    cv = KFold(n_splits=5, shuffle=True, random_state=42)
    results = []
    fitted_pipelines = {}

    for model_name, estimator in candidates.items():
        pipeline = build_model_pipeline(estimator)

        cv_scores = cross_validate(
            pipeline,
            X_train,
            y_train,
            cv=cv,
            scoring=("r2", "neg_mean_absolute_error", "neg_root_mean_squared_error"),
            n_jobs=1,
        )

        pipeline.fit(X_train, y_train)
        y_pred = pipeline.predict(X_test)
        y_pred_clipped = np.clip(y_pred, 0.0, None)

        test_r2 = float(r2_score(y_test, y_pred_clipped))
        test_mae = float(mean_absolute_error(y_test, y_pred_clipped))
        test_rmse = float(np.sqrt(mean_squared_error(y_test, y_pred_clipped)))

        results.append(
            {
                "model_name": model_name,
                "target_column": TARGET_COLUMN,
                "r2_score": round(test_r2, 4),
                "mae": round(test_mae, 2),
                "rmse": round(test_rmse, 2),
                "cv_r2_mean": round(float(np.mean(cv_scores["test_r2"])), 4),
                "cv_mae_mean": round(float(-np.mean(cv_scores["test_neg_mean_absolute_error"])), 2),
                "cv_rmse_mean": round(float(-np.mean(cv_scores["test_neg_root_mean_squared_error"])), 2),
                "train_rows": int(len(X_train)),
                "test_rows": int(len(X_test)),
                "is_best_model": False,
            }
        )
        fitted_pipelines[model_name] = pipeline

    # Select best model by lowest held-out test RMSE
    best_entry = min(results, key=lambda r: r["rmse"])
    best_entry["is_best_model"] = True
    best_model_name = best_entry["model_name"]

    models_dir.mkdir(parents=True, exist_ok=True)
    joblib.dump(fitted_pipelines[best_model_name], best_model_path)

    payload = {
        "retailer_code": "bigmart",
        "target_column": TARGET_COLUMN,
        "split_strategy": "80/20 train-test split (random_state=42) + 5-fold CV on train split only",
        "leakage_prevention": (
            "All weight medians, positive visibility means, visibility ratios, outlet size modes, "
            "scaling, and one-hot encodings are fitted strictly inside sklearn Pipeline on X_train."
        ),
        "best_model": best_model_name,
        "best_model_path": str(best_model_path.as_posix()),
        "models": results,
    }

    with open(eval_json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)

    if persist_to_db:
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        try:
            db.query(MLModelEvaluation).filter(
                MLModelEvaluation.retailer_code == "bigmart"
            ).delete()
            for r in results:
                db.add(
                    MLModelEvaluation(
                        retailer_code="bigmart",
                        model_name=r["model_name"],
                        target_column=r["target_column"],
                        r2_score=r["r2_score"],
                        mae=r["mae"],
                        rmse=r["rmse"],
                        cv_r2_mean=r["cv_r2_mean"],
                        cv_rmse_mean=r["cv_rmse_mean"],
                        train_rows=r["train_rows"],
                        test_rows=r["test_rows"],
                        is_best_model=r["is_best_model"],
                        artifact_path=str(best_model_path.as_posix()) if r["is_best_model"] else None,
                    )
                )
            db.commit()
        finally:
            db.close()

    return payload


if __name__ == "__main__":
    output = train_and_evaluate_bigmart()
    print(json.dumps(output, indent=2))
