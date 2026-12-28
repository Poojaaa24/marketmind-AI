from contextlib import contextmanager
import json
from pathlib import Path
import sqlite3

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DEFAULT_DB_PATH = DATA_DIR / "marketmind.db"

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS datasets (
    dataset_id TEXT PRIMARY KEY,
    original_filename TEXT NOT NULL,
    stored_filename TEXT NOT NULL,
    forecast_filename TEXT,
    evaluation_filename TEXT,
    uploaded_at TEXT NOT NULL,
    total_rows INTEGER NOT NULL,
    date_start TEXT,
    date_end TEXT,
    forecast_date_start TEXT,
    forecast_date_end TEXT,
    products_json TEXT NOT NULL,
    detected_optional_columns_json TEXT NOT NULL,
    missing_optional_columns_json TEXT NOT NULL,
    optional_missing_counts_json TEXT NOT NULL,
    forecast_mode TEXT,
    missing_date_policy TEXT,
    fill_missing_dates INTEGER NOT NULL DEFAULT 0,
    products_insufficient INTEGER NOT NULL DEFAULT 0,
    model_source TEXT,
    warnings_json TEXT NOT NULL,
    is_legacy INTEGER NOT NULL DEFAULT 0,
    metadata_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_datasets_uploaded_at
    ON datasets (uploaded_at DESC);
"""


@contextmanager
def _connect(db_path: Path = DEFAULT_DB_PATH):
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=15.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path = DEFAULT_DB_PATH) -> None:
    """Safely initialize the SQLite database schema (idempotent)."""
    with _connect(db_path) as conn:
        conn.executescript(SCHEMA_SQL)


def _metadata_to_params(metadata: dict) -> tuple:
    date_range = metadata.get("date_range") or {}
    forecast_range = metadata.get("forecast_date_range") or {}
    return (
        str(metadata["dataset_id"]),
        str(metadata.get("original_filename") or metadata["stored_filename"]),
        str(metadata["stored_filename"]),
        metadata.get("forecast_filename"),
        metadata.get("evaluation_filename"),
        str(metadata.get("uploaded_at") or ""),
        int(metadata.get("total_rows") or 0),
        date_range.get("start"),
        date_range.get("end"),
        forecast_range.get("start"),
        forecast_range.get("end"),
        json.dumps(metadata.get("products") or []),
        json.dumps(metadata.get("detected_optional_columns") or []),
        json.dumps(metadata.get("missing_optional_columns") or []),
        json.dumps(metadata.get("optional_missing_counts") or {}),
        metadata.get("forecast_mode"),
        metadata.get("missing_date_policy"),
        1 if metadata.get("fill_missing_dates") else 0,
        int(metadata.get("products_insufficient") or 0),
        metadata.get("model_source"),
        json.dumps(metadata.get("warnings") or []),
        1 if metadata.get("legacy") else 0,
        json.dumps(metadata),
    )


def _row_to_metadata(row: sqlite3.Row) -> dict:
    try:
        meta = json.loads(row["metadata_json"])
    except (json.JSONDecodeError, TypeError):
        meta = {}

    # Ensure core indexed columns always match the structured DB fields.
    meta["dataset_id"] = row["dataset_id"]
    meta["original_filename"] = row["original_filename"]
    meta["stored_filename"] = row["stored_filename"]
    meta["forecast_filename"] = row["forecast_filename"]
    meta["evaluation_filename"] = row["evaluation_filename"]
    meta["uploaded_at"] = row["uploaded_at"]
    meta["total_rows"] = int(row["total_rows"])
    if row["date_start"] and row["date_end"]:
        meta["date_range"] = {"start": row["date_start"], "end": row["date_end"]}
    if row["forecast_date_start"] and row["forecast_date_end"]:
        meta["forecast_date_range"] = {
            "start": row["forecast_date_start"],
            "end": row["forecast_date_end"],
        }
    elif "forecast_date_range" not in meta:
        meta["forecast_date_range"] = None
    meta["products"] = json.loads(row["products_json"])
    meta["detected_optional_columns"] = json.loads(row["detected_optional_columns_json"])
    meta["missing_optional_columns"] = json.loads(row["missing_optional_columns_json"])
    meta["optional_missing_counts"] = json.loads(row["optional_missing_counts_json"])
    meta["forecast_mode"] = row["forecast_mode"]
    meta["missing_date_policy"] = row["missing_date_policy"]
    meta["fill_missing_dates"] = bool(row["fill_missing_dates"])
    meta["products_insufficient"] = int(row["products_insufficient"])
    meta["model_source"] = row["model_source"]
    meta["warnings"] = json.loads(row["warnings_json"])
    if row["is_legacy"]:
        meta["legacy"] = True
    return meta


def upsert_dataset(metadata: dict, db_path: Path = DEFAULT_DB_PATH) -> None:
    """Insert or update a dataset metadata record using parameterized SQL inside a transaction."""
    init_db(db_path)
    sql = """
    INSERT INTO datasets (
        dataset_id, original_filename, stored_filename, forecast_filename,
        evaluation_filename, uploaded_at, total_rows, date_start, date_end,
        forecast_date_start, forecast_date_end, products_json,
        detected_optional_columns_json, missing_optional_columns_json,
        optional_missing_counts_json, forecast_mode, missing_date_policy,
        fill_missing_dates, products_insufficient, model_source,
        warnings_json, is_legacy, metadata_json
    ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    )
    ON CONFLICT(dataset_id) DO UPDATE SET
        original_filename = excluded.original_filename,
        stored_filename = excluded.stored_filename,
        forecast_filename = excluded.forecast_filename,
        evaluation_filename = excluded.evaluation_filename,
        uploaded_at = excluded.uploaded_at,
        total_rows = excluded.total_rows,
        date_start = excluded.date_start,
        date_end = excluded.date_end,
        forecast_date_start = excluded.forecast_date_start,
        forecast_date_end = excluded.forecast_date_end,
        products_json = excluded.products_json,
        detected_optional_columns_json = excluded.detected_optional_columns_json,
        missing_optional_columns_json = excluded.missing_optional_columns_json,
        optional_missing_counts_json = excluded.optional_missing_counts_json,
        forecast_mode = excluded.forecast_mode,
        missing_date_policy = excluded.missing_date_policy,
        fill_missing_dates = excluded.fill_missing_dates,
        products_insufficient = excluded.products_insufficient,
        model_source = excluded.model_source,
        warnings_json = excluded.warnings_json,
        is_legacy = excluded.is_legacy,
        metadata_json = excluded.metadata_json;
    """
    with _connect(db_path) as conn:
        conn.execute(sql, _metadata_to_params(metadata))


def insert_dataset_if_missing(metadata: dict, db_path: Path = DEFAULT_DB_PATH) -> bool:
    """Insert a dataset only if its dataset_id is not already present (idempotent migration)."""
    init_db(db_path)
    sql = """
    INSERT OR IGNORE INTO datasets (
        dataset_id, original_filename, stored_filename, forecast_filename,
        evaluation_filename, uploaded_at, total_rows, date_start, date_end,
        forecast_date_start, forecast_date_end, products_json,
        detected_optional_columns_json, missing_optional_columns_json,
        optional_missing_counts_json, forecast_mode, missing_date_policy,
        fill_missing_dates, products_insufficient, model_source,
        warnings_json, is_legacy, metadata_json
    ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    );
    """
    with _connect(db_path) as conn:
        cursor = conn.execute(sql, _metadata_to_params(metadata))
        return cursor.rowcount > 0


def list_dataset_records(db_path: Path = DEFAULT_DB_PATH) -> list[dict]:
    """Return all dataset metadata records sorted newest first."""
    init_db(db_path)
    with _connect(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM datasets ORDER BY uploaded_at DESC, dataset_id DESC;"
        ).fetchall()
    return [_row_to_metadata(row) for row in rows]


def get_dataset_record(dataset_id: str, db_path: Path = DEFAULT_DB_PATH) -> dict | None:
    """Fetch one dataset metadata record by dataset_id using a parameterized query."""
    init_db(db_path)
    with _connect(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM datasets WHERE dataset_id = ? LIMIT 1;",
            (dataset_id,),
        ).fetchone()
    return _row_to_metadata(row) if row else None


def migrate_existing_datasets(
    entries: list[dict],
    db_path: Path = DEFAULT_DB_PATH,
) -> dict:
    """
    Idempotently migrate existing JSON-index / legacy CSV metadata records into SQLite.
    Never modifies or deletes any source CSV or JSON files.
    """
    init_db(db_path)
    migrated = 0
    skipped = 0
    errors: list[str] = []

    for entry in entries:
        ds_id = entry.get("dataset_id")
        if not ds_id or not entry.get("stored_filename"):
            errors.append("Skipped malformed dataset metadata entry missing id or filename.")
            continue
        try:
            inserted = insert_dataset_if_missing(entry, db_path=db_path)
            if inserted:
                migrated += 1
            else:
                skipped += 1
        except (sqlite3.Error, ValueError, TypeError):
            errors.append(f"Failed to migrate dataset '{ds_id}'.")

    return {
        "migrated_count": migrated,
        "skipped_existing_count": skipped,
        "errors": errors,
    }
