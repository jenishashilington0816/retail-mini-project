"""Shared configuration and project metadata constants."""

from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
RAW_DATA_DIR = DATA_DIR / "raw"
PROCESSED_DATA_DIR = DATA_DIR / "processed"
ARCHIVE_DIR = BASE_DIR / "archive"
EDA_PLOTS_DIR = PROCESSED_DATA_DIR / "eda_plots"
DATABASE_DIR = BASE_DIR / "database"
DATABASE_PATH = DATABASE_DIR / "retail_sales.db"
DATABASE_URL = f"sqlite:///{DATABASE_PATH.as_posix()}"
ML_DIR = BASE_DIR / "machine_learning"
MODELS_DIR = ML_DIR / "models"

BIGMART_RAW_CSV = RAW_DATA_DIR / "bigmart_dataset.csv"
RELIANCE_RAW_XLSX = RAW_DATA_DIR / "reliance_retail_dataset.xlsx"
PBIX_PATH = BASE_DIR / "mini project.pbix"
PBIX_BACKUP_PATH = ARCHIVE_DIR / "powerbi_backup" / "mini project.pbix.bak"
PBIP_DIR = BASE_DIR / "pbip_workspace"
PBIP_FILE = PBIP_DIR / "mini project.pbip"
PBIP_REPORT_DIR = PBIP_DIR / "mini project.Report"
BIGMART_CLEANED_CSV = PROCESSED_DATA_DIR / "bigmart_cleaned.csv"
BIGMART_EDA_JSON = PROCESSED_DATA_DIR / "bigmart_eda_summary.json"
ML_EVALUATION_JSON = MODELS_DIR / "evaluation_results.json"
ML_FEATURE_IMPORTANCE_JSON = PROCESSED_DATA_DIR / "ml_feature_importance.json"
ACTUAL_VS_PRED_JSON = PROCESSED_DATA_DIR / "ml_actual_vs_predicted.json"
BEST_MODEL_PATH = MODELS_DIR / "best_bigmart_sales_model.joblib"
LINEAR_MODEL_PATH = MODELS_DIR / "linear_regression_model.joblib"
XGBOOST_MODEL_PATH = MODELS_DIR / "xgboost_model.joblib"
BIGMART_UPLOAD_TEMPLATE_XLSX = DATA_DIR / "bigmart_outlet_upload_template.xlsx"

PROJECT_TITLE = (
    "Comparative Retail Outlet Sales Analysis and Machine Learning-Based Sales "
    "Prediction of Big Mart Using Power BI"
)
PROJECT_OBJECTIVE = (
    "Analyze and compare historical sales, product categories, outlet formats, sizes, "
    "location tiers, and Item_MRP distributions across Big Mart's 10 retail outlets, "
    "and predict item-outlet sales using validated leak-free machine learning models "
    "with Power BI-ready analytical exports."
)
