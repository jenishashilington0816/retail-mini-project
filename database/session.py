"""SQLAlchemy engine, session management, and non-destructive SQLite schema migration."""

from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

from config import DATABASE_URL

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

_MIGRATION_COLUMNS = {
    "stores": {
        "store_location": "VARCHAR(150)",
    },
    "product_prices": {
        "price_verification_status": "VARCHAR(60) NOT NULL DEFAULT 'MRP_ONLY'",
        "source_name": "VARCHAR(150)",
        "source_reference": "VARCHAR(255)",
        "store_location": "VARCHAR(150)",
        "observation_date": "DATETIME",
    },
}


def ensure_schema_columns(target_engine=engine) -> None:
    """
    Safely add newly introduced columns to existing SQLite tables without
    recreating the database or altering existing Big Mart records.
    """
    with target_engine.begin() as conn:
        for table_name, columns in _MIGRATION_COLUMNS.items():
            existing = {
                row[1]
                for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
            }
            if not existing:
                continue
            for col_name, col_def in columns.items():
                if col_name not in existing:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")
                    )


def get_db():
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
