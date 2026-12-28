from datetime import datetime, timezone
import io
import json
from pathlib import Path
import re

import joblib
import numpy as np
import pandas as pd

try:
    from .database import (
        DEFAULT_DB_PATH,
        get_dataset_record,
        init_db,
        list_dataset_records,
        migrate_existing_datasets,
        upsert_dataset,
    )
    from .forecast_pipeline import (
        MIN_OBSERVATIONS_PER_PRODUCT,
        run_data_aware_forecast,
    )
except ImportError:
    from database import (
        DEFAULT_DB_PATH,
        get_dataset_record,
        init_db,
        list_dataset_records,
        migrate_existing_datasets,
        upsert_dataset,
    )
    from forecast_pipeline import (
        MIN_OBSERVATIONS_PER_PRODUCT,
        run_data_aware_forecast,
    )

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DEFAULT_FORECAST_PATH = DATA_DIR / "7_day_forecast.csv"
MODEL_PATH = BASE_DIR / "marketmind_model.joblib"
UPLOADS_DIR = DATA_DIR / "uploads"

LATEST_FORECAST_FILE = "latest_upload_forecast.csv"
LATEST_META_FILE = "latest_upload_meta.json"
DATASETS_INDEX_FILE = "datasets_index.json"

REQUIRED_COLUMNS = ["Date", "Product", "Units_Sold", "Unit_Price"]
OPTIONAL_NUMERIC_COLUMNS = [
    "Cost_Price",
    "Stock_On_Hand",
    "Reorder_Level",
    "Lead_Time_Days",
]
OPTIONAL_TEXT_COLUMNS = ["Category"]
OPTIONAL_COLUMNS = OPTIONAL_NUMERIC_COLUMNS + OPTIONAL_TEXT_COLUMNS
ALL_TEMPLATE_COLUMNS = REQUIRED_COLUMNS + OPTIONAL_COLUMNS

MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB
MIN_RECORDS_PER_PRODUCT = 7
FORECAST_DAYS = 7
DEFAULT_PREVIEW_ROWS = 10
SAFE_DATASET_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]+$")


class UploadValidationError(Exception):
    """Raised when an uploaded sales CSV fails schema or data validation."""


def _format_examples(items: list[str], limit: int = 5) -> str:
    shown = ", ".join(items[:limit])
    if len(items) > limit:
        return f"{shown} (and {len(items) - limit} more)"
    return shown


def _sanitize_filename(filename: str | None) -> str:
    raw = (filename or "upload.csv").replace("\x00", "")
    # Strip any Windows or POSIX directory prefixes before keeping basename.
    name = re.split(r"[/\\]+", raw)[-1]
    name = re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("._")
    if not name.lower().endswith(".csv"):
        name = f"{name or 'upload'}.csv"
    if len(name) > 120:
        stem = name[:-4][:112].rstrip("._-") or "upload"
        name = f"{stem}.csv"
    return name


def _validate_dataset_id(dataset_id: str) -> str:
    clean = (dataset_id or "").strip()
    if not clean or "\x00" in clean or not SAFE_DATASET_ID_PATTERN.match(clean):
        raise UploadValidationError("Invalid dataset identifier.")
    return clean


def resolve_safe_upload_path(uploads_dir: Path, filename: str | None) -> Path:
    """Resolve a filename strictly within uploads_dir, blocking path traversal."""
    if not filename or "\x00" in filename:
        raise UploadValidationError("Invalid stored filename.")
    if "/" in filename or "\\" in filename or Path(filename).is_absolute():
        raise UploadValidationError("Invalid stored filename.")

    base_resolved = uploads_dir.resolve()
    candidate = (base_resolved / filename).resolve()
    if not candidate.is_relative_to(base_resolved) or candidate == base_resolved:
        raise UploadValidationError("Access outside dataset storage directory is blocked.")
    return candidate


def _resolve_db_path(uploads_dir: Path, db_path: Path | None = None) -> Path:
    """Use production SQLite DB for default uploads_dir, or isolated DB for test temp dirs."""
    if db_path is not None:
        return db_path
    if uploads_dir.resolve() == UPLOADS_DIR.resolve():
        return DEFAULT_DB_PATH
    return uploads_dir / "marketmind_isolated.db"


def _json_safe_value(value):
    if value is None or (isinstance(value, float) and np.isnan(value)):
        return None
    if pd.isna(value):
        return None
    if isinstance(value, pd.Timestamp):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return round(float(value), 2)
    return value


def _dataframe_to_preview_records(df: pd.DataFrame, max_rows: int) -> list[dict]:
    subset = df.head(max_rows).copy()
    if "Date" in subset.columns and pd.api.types.is_datetime64_any_dtype(subset["Date"]):
        subset["Date"] = subset["Date"].dt.strftime("%Y-%m-%d")

    records: list[dict] = []
    for row in subset.to_dict(orient="records"):
        records.append({k: _json_safe_value(v) for k, v in row.items()})
    return records


def build_csv_template() -> str:
    """Return a ready-to-use CSV template with required and optional columns."""
    header = ",".join(ALL_TEMPLATE_COLUMNS)
    rows = [
        # Sample_Item_A (7 days)
        "2026-01-01,Sample_Item_A,12,500,320,80,25,5,Accessories",
        "2026-01-02,Sample_Item_A,15,500,320,80,25,5,Accessories",
        "2026-01-03,Sample_Item_A,11,500,320,80,25,5,Accessories",
        "2026-01-04,Sample_Item_A,14,500,320,80,25,5,Accessories",
        "2026-01-05,Sample_Item_A,16,500,320,80,25,5,Accessories",
        "2026-01-06,Sample_Item_A,13,500,320,80,25,5,Accessories",
        "2026-01-07,Sample_Item_A,15,500,320,80,25,5,Accessories",
        # Sample_Item_B (7 days)
        "2026-01-01,Sample_Item_B,5,1200,750,30,15,7,Electronics",
        "2026-01-02,Sample_Item_B,6,1200,750,30,15,7,Electronics",
        "2026-01-03,Sample_Item_B,4,1200,750,30,15,7,Electronics",
        "2026-01-04,Sample_Item_B,7,1200,750,30,15,7,Electronics",
        "2026-01-05,Sample_Item_B,6,1200,750,30,15,7,Electronics",
        "2026-01-06,Sample_Item_B,5,1200,750,30,15,7,Electronics",
        "2026-01-07,Sample_Item_B,8,1200,750,30,15,7,Electronics",
    ]
    return "\n".join([header, *rows]) + "\n"


def _parse_and_validate_with_details(
    file_bytes: bytes,
    filename: str | None,
    strict_min_records: bool = True,
) -> tuple[pd.DataFrame, dict]:
    """Validate uploaded CSV bytes and return (clean_sorted_df, column_report)."""
    if not filename or not filename.strip().lower().endswith(".csv"):
        raise UploadValidationError("Only .csv files are supported.")

    if not file_bytes:
        raise UploadValidationError("The uploaded CSV file is empty.")

    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        max_mb = MAX_FILE_SIZE_BYTES // (1024 * 1024)
        raise UploadValidationError(
            f"The uploaded file exceeds the maximum allowed size of {max_mb} MB."
        )

    try:
        text = file_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise UploadValidationError(
            "Unable to decode file as UTF-8 text. Please upload a UTF-8 encoded CSV file."
        ) from exc

    if not text.strip():
        raise UploadValidationError("The uploaded CSV file is empty.")

    try:
        df = pd.read_csv(io.StringIO(text), keep_default_na=True)
    except pd.errors.EmptyDataError as exc:
        raise UploadValidationError("The uploaded CSV file contains no data.") from exc
    except (pd.errors.ParserError, ValueError) as exc:
        raise UploadValidationError(f"Malformed CSV file: {exc}") from exc

    trimmed_columns = [str(col).strip() for col in df.columns]
    if len(set(trimmed_columns)) != len(trimmed_columns):
        raise UploadValidationError(
            "Duplicate column headers found after trimming whitespace."
        )
    df.columns = trimmed_columns

    missing_columns = [col for col in REQUIRED_COLUMNS if col not in df.columns]
    if missing_columns:
        raise UploadValidationError(
            f"Missing required column(s): {', '.join(missing_columns)}. "
            f"Expected required columns: {', '.join(REQUIRED_COLUMNS)}."
        )

    if len(df) == 0:
        raise UploadValidationError(
            "The uploaded CSV contains headers only and no data rows."
        )

    detected_optional = [col for col in OPTIONAL_COLUMNS if col in df.columns]
    missing_optional = [col for col in OPTIONAL_COLUMNS if col not in df.columns]
    known_set = set(ALL_TEMPLATE_COLUMNS) | {"Revenue"}
    extra_columns_ignored = [col for col in df.columns if col not in known_set]

    keep_cols = REQUIRED_COLUMNS + detected_optional
    work = df[keep_cols].copy()
    row_numbers = pd.Series(df.index + 2, index=work.index)  # Header = row 1

    # Reject missing or blank values in REQUIRED columns only.
    for col in REQUIRED_COLUMNS:
        series = work[col]
        is_missing = series.isna()
        if pd.api.types.is_string_dtype(series) or series.dtype == object:
            is_blank = series.astype("string").str.strip().fillna("").eq("")
            is_missing = is_missing | is_blank

        if is_missing.any():
            bad_rows = [str(int(r)) for r in row_numbers[is_missing].tolist()]
            raise UploadValidationError(
                f"Missing or blank values found in required column '{col}' "
                f"at row(s): {_format_examples(bad_rows)}."
            )

    # Normalize Product names.
    work["Product"] = work["Product"].astype("string").str.strip()

    # Validate Date values.
    try:
        parsed_dates = pd.to_datetime(work["Date"], errors="coerce", format="mixed")
    except ValueError as exc:
        raise UploadValidationError(
            f"Invalid date values found in column 'Date': {exc}"
        ) from exc

    invalid_date_mask = parsed_dates.isna()
    if invalid_date_mask.any():
        bad_examples = [
            f"row {int(row_numbers.loc[idx])} ('{work.loc[idx, 'Date']}')"
            for idx in work.index[invalid_date_mask].tolist()
        ]
        raise UploadValidationError(
            f"Invalid date(s) found in column 'Date': {_format_examples(bad_examples)}."
        )
    work["Date"] = parsed_dates.dt.normalize()

    # Validate Units_Sold: numeric, finite, non-negative.
    units_numeric = pd.to_numeric(work["Units_Sold"], errors="coerce")
    invalid_units_mask = units_numeric.isna() | ~np.isfinite(units_numeric)
    if invalid_units_mask.any():
        bad_examples = [
            f"row {int(row_numbers.loc[idx])} ('{work.loc[idx, 'Units_Sold']}')"
            for idx in work.index[invalid_units_mask].tolist()
        ]
        raise UploadValidationError(
            f"Invalid numeric value(s) in column 'Units_Sold': "
            f"{_format_examples(bad_examples)}."
        )

    negative_units_mask = units_numeric < 0
    if negative_units_mask.any():
        bad_examples = [
            f"row {int(row_numbers.loc[idx])} ({units_numeric.loc[idx]})"
            for idx in work.index[negative_units_mask].tolist()
        ]
        raise UploadValidationError(
            f"Negative sales quantities are not allowed in column 'Units_Sold': "
            f"{_format_examples(bad_examples)}."
        )
    work["Units_Sold"] = units_numeric.astype(float)

    # Validate Unit_Price: numeric, finite, strictly positive (> 0).
    price_numeric = pd.to_numeric(work["Unit_Price"], errors="coerce")
    invalid_price_mask = price_numeric.isna() | ~np.isfinite(price_numeric)
    if invalid_price_mask.any():
        bad_examples = [
            f"row {int(row_numbers.loc[idx])} ('{work.loc[idx, 'Unit_Price']}')"
            for idx in work.index[invalid_price_mask].tolist()
        ]
        raise UploadValidationError(
            f"Invalid numeric value(s) in column 'Unit_Price': "
            f"{_format_examples(bad_examples)}."
        )

    non_positive_price_mask = price_numeric <= 0
    if non_positive_price_mask.any():
        bad_examples = [
            f"row {int(row_numbers.loc[idx])} ({price_numeric.loc[idx]})"
            for idx in work.index[non_positive_price_mask].tolist()
        ]
        raise UploadValidationError(
            f"Invalid price(s) in column 'Unit_Price' (must be greater than 0): "
            f"{_format_examples(bad_examples)}."
        )
    work["Unit_Price"] = price_numeric.astype(float)

    # Validate OPTIONAL columns when present (blanks are allowed and counted).
    optional_missing_counts: dict[str, int] = {}

    for col in detected_optional:
        series = work[col]
        is_missing = series.isna()
        if pd.api.types.is_string_dtype(series) or series.dtype == object:
            is_blank = series.astype("string").str.strip().fillna("").eq("")
            is_missing = is_missing | is_blank

        optional_missing_counts[col] = int(is_missing.sum())

        if col in OPTIONAL_NUMERIC_COLUMNS:
            non_missing_idx = work.index[~is_missing]
            if len(non_missing_idx) > 0:
                numeric_vals = pd.to_numeric(
                    work.loc[non_missing_idx, col], errors="coerce"
                )
                bad_num_mask = numeric_vals.isna() | ~np.isfinite(numeric_vals)
                if bad_num_mask.any():
                    bad_indices = numeric_vals.index[bad_num_mask].tolist()
                    bad_examples = [
                        f"row {int(row_numbers.loc[idx])} ('{work.loc[idx, col]}')"
                        for idx in bad_indices
                    ]
                    raise UploadValidationError(
                        f"Invalid numeric value(s) in optional column '{col}': "
                        f"{_format_examples(bad_examples)}."
                    )

                negative_mask = numeric_vals < 0
                if negative_mask.any():
                    bad_indices = numeric_vals.index[negative_mask].tolist()
                    bad_examples = [
                        f"row {int(row_numbers.loc[idx])} ({numeric_vals.loc[idx]})"
                        for idx in bad_indices
                    ]
                    raise UploadValidationError(
                        f"Negative value(s) are not allowed in optional column '{col}': "
                        f"{_format_examples(bad_examples)}."
                    )

                if col == "Lead_Time_Days":
                    non_integer_mask = (numeric_vals % 1) != 0
                    if non_integer_mask.any():
                        bad_indices = numeric_vals.index[non_integer_mask].tolist()
                        bad_examples = [
                            f"row {int(row_numbers.loc[idx])} ({numeric_vals.loc[idx]})"
                            for idx in bad_indices
                        ]
                        raise UploadValidationError(
                            f"Optional column 'Lead_Time_Days' must contain whole numbers: "
                            f"{_format_examples(bad_examples)}."
                        )

                cleaned_col = pd.Series(np.nan, index=work.index, dtype=float)
                cleaned_col.loc[non_missing_idx] = numeric_vals.astype(float)
                work[col] = cleaned_col
            else:
                work[col] = pd.Series(np.nan, index=work.index, dtype=float)
        else:
            # Optional text column (Category)
            cleaned_text = work[col].astype("string").str.strip()
            cleaned_text = cleaned_text.mask(is_missing, pd.NA)
            work[col] = cleaned_text

    # Reject duplicate Product + Date entries so daily lag features stay well-defined.
    dup_mask = work.duplicated(subset=["Product", "Date"], keep=False)
    if dup_mask.any():
        dup_examples = [
            f"row {int(row_numbers.loc[idx])} ({work.loc[idx, 'Product']} on {work.loc[idx, 'Date'].strftime('%Y-%m-%d')})"
            for idx in work.index[dup_mask].tolist()
        ]
        raise UploadValidationError(
            f"Duplicate Product + Date rows are not allowed: "
            f"{_format_examples(dup_examples)}."
        )

    # Check minimum historical records per product.
    counts = work.groupby("Product").size().sort_index()
    insufficient = counts[counts < MIN_RECORDS_PER_PRODUCT]
    insufficient_details = [
        {"product": str(product), "rows": int(count)}
        for product, count in insufficient.items()
    ]

    if strict_min_records and insufficient_details:
        formatted = [
            f"'{item['product']}' ({item['rows']} record{'s' if item['rows'] != 1 else ''})"
            for item in insufficient_details
        ]
        raise UploadValidationError(
            f"Each product must have at least {MIN_RECORDS_PER_PRODUCT} historical records "
            f"for forecasting. Insufficient data for: {_format_examples(formatted, limit=10)}."
        )

    # Sort chronologically within each product before feature generation.
    work = work.sort_values(["Product", "Date"], kind="mergesort").reset_index(drop=True)
    work["Revenue"] = (work["Units_Sold"] * work["Unit_Price"]).round(2)

    column_report = {
        "detected_required_columns": list(REQUIRED_COLUMNS),
        "detected_optional_columns": detected_optional,
        "missing_optional_columns": missing_optional,
        "optional_missing_counts": optional_missing_counts,
        "extra_columns_ignored": extra_columns_ignored,
        "insufficient_products": insufficient_details,
        "product_counts": [
            {
                "name": str(product),
                "rows": int(count),
                "has_min_history": int(count) >= MIN_RECORDS_PER_PRODUCT,
            }
            for product, count in counts.items()
        ],
    }

    return work, column_report


def load_and_validate_csv(file_bytes: bytes, filename: str | None) -> pd.DataFrame:
    """Validate uploaded CSV bytes and return a clean, sorted DataFrame."""
    work, _ = _parse_and_validate_with_details(
        file_bytes=file_bytes,
        filename=filename,
        strict_min_records=True,
    )
    return work


def build_dataset_preview(
    file_bytes: bytes,
    filename: str | None,
    max_rows: int = DEFAULT_PREVIEW_ROWS,
) -> dict:
    """Validate a CSV and return a preview payload without saving files."""
    clean_df, report = _parse_and_validate_with_details(
        file_bytes=file_bytes,
        filename=filename,
        strict_min_records=False,
    )

    warnings: list[str] = []
    if report["insufficient_products"]:
        formatted = ", ".join(
            f"{item['product']} ({item['rows']} rows)"
            for item in report["insufficient_products"]
        )
        warnings.append(
            f"Forecasting requires at least {MIN_RECORDS_PER_PRODUCT} rows per product. "
            f"Insufficient history for: {formatted}."
        )

    for col, missing_count in report["optional_missing_counts"].items():
        if missing_count > 0:
            warnings.append(
                f"Optional column '{col}' has {missing_count} blank row(s). "
                "Those rows are kept, and calculations using this column will skip missing values."
            )

    if report["extra_columns_ignored"]:
        warnings.append(
            f"Unrecognized column(s) will be ignored: {', '.join(report['extra_columns_ignored'])}."
        )

    return {
        "filename": _sanitize_filename(filename),
        "total_rows": int(len(clean_df)),
        "date_range": {
            "start": clean_df["Date"].min().strftime("%Y-%m-%d"),
            "end": clean_df["Date"].max().strftime("%Y-%m-%d"),
        },
        "products": report["product_counts"],
        "detected_required_columns": report["detected_required_columns"],
        "detected_optional_columns": report["detected_optional_columns"],
        "missing_optional_columns": report["missing_optional_columns"],
        "optional_missing_counts": report["optional_missing_counts"],
        "extra_columns_ignored": report["extra_columns_ignored"],
        "insufficient_products": report["insufficient_products"],
        "can_forecast": len(report["insufficient_products"]) == 0,
        "min_records_per_product": MIN_RECORDS_PER_PRODUCT,
        "preview_columns": list(clean_df.columns),
        "preview_rows": _dataframe_to_preview_records(clean_df, max_rows=max_rows),
        "warnings": warnings,
    }


def generate_forecast(
    df: pd.DataFrame,
    model_path: Path = MODEL_PATH,
    forecast_days: int = FORECAST_DAYS,
) -> tuple[pd.DataFrame, list[str], list[str]]:
    """Generate a multi-step forecast using the existing trained Random Forest model."""
    if not model_path.exists():
        raise FileNotFoundError(
            "Trained model file is not available. Run train_model.py first."
        )

    saved_data = joblib.load(model_path)
    model = saved_data["model"]
    feature_columns = saved_data["feature_columns"]
    known_products = set(saved_data["products"])

    # Always sort defensively before constructing lag and rolling features.
    sorted_df = df.sort_values(["Product", "Date"], kind="mergesort").copy()
    uploaded_products = sorted(sorted_df["Product"].astype(str).unique().tolist())
    unseen_products = [p for p in uploaded_products if p not in known_products]

    last_date = sorted_df["Date"].max()
    future_dates = pd.date_range(
        start=last_date + pd.Timedelta(days=1),
        periods=forecast_days,
        freq="D",
    )

    forecasts: list[dict[str, object]] = []

    for product in uploaded_products:
        product_data = sorted_df[sorted_df["Product"] == product]
        sales_history = product_data["Units_Sold"].astype(float).tolist()

        if len(sales_history) < MIN_RECORDS_PER_PRODUCT:
            raise UploadValidationError(
                f"Product '{product}' has fewer than {MIN_RECORDS_PER_PRODUCT} records."
            )

        for date in future_dates:
            day_of_week = date.day_of_week
            month = date.month
            is_weekend = int(day_of_week >= 5)

            input_data = pd.DataFrame([{
                "Product": product,
                "DayOfWeek": day_of_week,
                "Month": month,
                "IsWeekend": is_weekend,
                "Lag_1": sales_history[-1],
                "Lag_7": sales_history[-7],
                "Rolling_Mean_7": sum(sales_history[-7:]) / 7.0,
            }])

            input_data = pd.get_dummies(input_data, columns=["Product"], dtype=int)
            input_data = input_data.reindex(columns=feature_columns, fill_value=0)

            prediction = max(0.0, float(model.predict(input_data)[0]))

            forecasts.append({
                "Date": date.strftime("%Y-%m-%d"),
                "Product": product,
                "Predicted_Units": round(prediction, 2),
            })

            sales_history.append(prediction)

    forecast_df = pd.DataFrame(forecasts)
    return forecast_df, uploaded_products, unseen_products


def _load_datasets_index(uploads_dir: Path) -> list[dict]:
    index_path = uploads_dir / DATASETS_INDEX_FILE
    if not index_path.exists():
        return []
    try:
        data = json.loads(index_path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def _save_datasets_index(entries: list[dict], uploads_dir: Path) -> None:
    uploads_dir.mkdir(parents=True, exist_ok=True)
    index_path = uploads_dir / DATASETS_INDEX_FILE
    index_path.write_text(json.dumps(entries, indent=2), encoding="utf-8")


def _build_metadata_from_df(
    clean_df: pd.DataFrame,
    forecast_df: pd.DataFrame,
    dataset_id: str,
    original_filename: str,
    stored_filename: str,
    uploaded_at: str,
    uploaded_products: list[str],
    unseen_products: list[str],
    column_report: dict,
) -> dict:
    warnings: list[str] = []
    if unseen_products:
        warnings.append(
            "The following product(s) were not in the original training set: "
            f"{', '.join(unseen_products)}. Predictions use shared lag, rolling-mean, "
            "and calendar features from the existing Random Forest model without retraining."
        )

    for col, missing_count in column_report.get("optional_missing_counts", {}).items():
        if missing_count > 0:
            warnings.append(
                f"Optional column '{col}' contains {missing_count} blank value(s)."
            )

    return {
        "dataset_id": dataset_id,
        "original_filename": original_filename,
        "stored_filename": stored_filename,
        "forecast_filename": f"{dataset_id}_forecast.csv",
        "evaluation_filename": f"{dataset_id}_evaluation.json",
        "uploaded_at": uploaded_at,
        "total_rows": int(len(clean_df)),
        "date_range": {
            "start": clean_df["Date"].min().strftime("%Y-%m-%d"),
            "end": clean_df["Date"].max().strftime("%Y-%m-%d"),
        },
        "forecast_date_range": (
            {
                "start": str(forecast_df["Date"].min()),
                "end": str(forecast_df["Date"].max()),
            }
            if len(forecast_df) > 0
            else None
        ),
        "products": uploaded_products,
        "known_products_count": len(uploaded_products) - len(unseen_products),
        "unseen_products": unseen_products,
        "detected_optional_columns": column_report.get("detected_optional_columns", []),
        "missing_optional_columns": column_report.get("missing_optional_columns", list(OPTIONAL_COLUMNS)),
        "optional_missing_counts": column_report.get("optional_missing_counts", {}),
        "model_source": "business_data_aware_pipeline",
        "warnings": warnings,
    }


def save_upload_artifacts(
    clean_df: pd.DataFrame,
    forecast_df: pd.DataFrame,
    original_filename: str | None,
    uploaded_products: list[str],
    unseen_products: list[str],
    uploads_dir: Path = UPLOADS_DIR,
    column_report: dict | None = None,
    forecast_summary: dict | None = None,
    dataset_id: str | None = None,
    now_utc: datetime | None = None,
) -> dict:
    """Persist validated upload data, per-dataset forecast, evaluation, catalog entry, and latest pointers."""
    uploads_dir.mkdir(parents=True, exist_ok=True)

    now_utc = now_utc or datetime.now(timezone.utc)
    if not dataset_id:
        timestamp_slug = now_utc.strftime("%Y%m%d_%H%M%S_%f")
        dataset_id = f"sales_{timestamp_slug}"
    safe_original = _sanitize_filename(original_filename)
    stored_filename = f"{dataset_id}.csv"
    forecast_filename = f"{dataset_id}_forecast.csv"
    evaluation_filename = f"{dataset_id}_evaluation.json"

    export_df = clean_df.copy()
    export_df["Date"] = export_df["Date"].dt.strftime("%Y-%m-%d")
    export_df.to_csv(uploads_dir / stored_filename, index=False)

    # Save per-dataset forecast copy AND update latest pointer for backward compatibility.
    forecast_df.to_csv(uploads_dir / forecast_filename, index=False)
    forecast_df.to_csv(uploads_dir / LATEST_FORECAST_FILE, index=False)

    metadata = _build_metadata_from_df(
        clean_df=clean_df,
        forecast_df=forecast_df,
        dataset_id=dataset_id,
        original_filename=safe_original,
        stored_filename=stored_filename,
        uploaded_at=now_utc.isoformat(),
        uploaded_products=uploaded_products,
        unseen_products=unseen_products,
        column_report=column_report or {},
    )
    if forecast_summary is not None:
        metadata["forecast_mode"] = forecast_summary.get("forecast_mode")
        metadata["missing_date_policy"] = forecast_summary.get("missing_date_policy")
        metadata["fill_missing_dates"] = forecast_summary.get("fill_missing_dates")
        metadata["products_insufficient"] = forecast_summary.get("products_insufficient", 0)
        if forecast_summary.get("products_insufficient", 0) > 0:
            metadata["warnings"].append(
                f"{forecast_summary['products_insufficient']} product(s) had fewer than "
                f"{MIN_OBSERVATIONS_PER_PRODUCT} observations and were NOT forecasted using "
                "the synthetic demo model."
            )
        (uploads_dir / evaluation_filename).write_text(
            json.dumps(forecast_summary, indent=2),
            encoding="utf-8",
        )

    (uploads_dir / LATEST_META_FILE).write_text(
        json.dumps(metadata, indent=2),
        encoding="utf-8",
    )

    # Append to datasets_index.json AND persist into SQLite transactionally.
    entries = _load_datasets_index(uploads_dir)
    entries = [entry for entry in entries if entry.get("dataset_id") != dataset_id]
    entries.insert(0, metadata)
    _save_datasets_index(entries, uploads_dir)

    db_path = _resolve_db_path(uploads_dir)
    upsert_dataset(metadata, db_path=db_path)

    return metadata


def process_csv_upload(
    file_bytes: bytes,
    filename: str | None,
    uploads_dir: Path = UPLOADS_DIR,
    model_path: Path = MODEL_PATH,
    fill_missing_dates: bool = False,
) -> dict:
    """Validate an uploaded sales CSV, run data-aware evaluation/forecasting, and store separately."""
    # Accept valid CSVs even when products have <28 days so analytics still work
    # and forecasting can honestly report insufficient_history instead of fake demo predictions.
    clean_df, column_report = _parse_and_validate_with_details(
        file_bytes=file_bytes,
        filename=filename,
        strict_min_records=True,
    )

    now_utc = datetime.now(timezone.utc)
    dataset_id = f"sales_{now_utc.strftime('%Y%m%d_%H%M%S_%f')}"
    uploaded_products = sorted(clean_df["Product"].astype(str).unique().tolist())

    pipeline_result = run_data_aware_forecast(
        clean_df,
        fill_missing_dates=fill_missing_dates,
        dataset_id=dataset_id,
        models_dir=uploads_dir / "models",
    )
    forecast_df = pipeline_result["forecast_df"]
    forecast_summary = pipeline_result["forecast_summary"]

    metadata = save_upload_artifacts(
        clean_df=clean_df,
        forecast_df=forecast_df,
        original_filename=filename,
        uploaded_products=uploaded_products,
        unseen_products=[],
        uploads_dir=uploads_dir,
        column_report=column_report,
        forecast_summary=forecast_summary,
        dataset_id=dataset_id,
        now_utc=now_utc,
    )

    mode = forecast_summary["forecast_mode"]
    if mode == "insufficient_history":
        message = (
            "CSV uploaded and validated for sales analytics, but forecasting was skipped "
            f"because products have fewer than {MIN_OBSERVATIONS_PER_PRODUCT} observations."
        )
    elif mode == "mixed":
        message = (
            "CSV uploaded and forecasted for products with sufficient history. "
            "Products with insufficient history are clearly flagged below."
        )
    elif mode == "baseline_preferred":
        message = (
            "CSV uploaded and evaluated. The simple 7-observation moving-average baseline "
            "matched or outperformed Random Forest on chronological testing, so baseline forecasts are shown."
        )
    else:
        message = "CSV uploaded, validated, chronologically evaluated, and forecasted successfully."

    return {
        "message": message,
        "metadata": metadata,
        "forecast_summary": forecast_summary,
        "total_predictions": int(len(forecast_df)),
        "forecasts": forecast_df.to_dict(orient="records"),
    }


def _discover_legacy_metadata(csv_path: Path, uploads_dir: Path) -> dict | None:
    """Read a pre-Phase-2 upload CSV read-only so it stays selectable in dataset history."""
    dataset_id = csv_path.stem
    try:
        df = pd.read_csv(csv_path)
        if not all(col in df.columns for col in REQUIRED_COLUMNS):
            return None
        parsed_dates = pd.to_datetime(df["Date"], errors="coerce", format="mixed")
        if parsed_dates.isna().any() or len(df) == 0:
            return None

        products = sorted(df["Product"].astype(str).str.strip().unique().tolist())
        detected_optional = [col for col in OPTIONAL_COLUMNS if col in df.columns]
        missing_optional = [col for col in OPTIONAL_COLUMNS if col not in df.columns]
        mtime_iso = datetime.fromtimestamp(
            csv_path.stat().st_mtime, tz=timezone.utc
        ).isoformat()

        original_name = csv_path.name
        latest_meta_path = uploads_dir / LATEST_META_FILE
        if latest_meta_path.exists():
            try:
                latest_meta = json.loads(latest_meta_path.read_text(encoding="utf-8"))
                if latest_meta.get("stored_filename") == csv_path.name:
                    original_name = latest_meta.get("original_filename", csv_path.name)
            except (json.JSONDecodeError, OSError):
                pass

        return {
            "dataset_id": dataset_id,
            "original_filename": original_name,
            "stored_filename": csv_path.name,
            "forecast_filename": None,
            "uploaded_at": mtime_iso,
            "total_rows": int(len(df)),
            "date_range": {
                "start": parsed_dates.min().strftime("%Y-%m-%d"),
                "end": parsed_dates.max().strftime("%Y-%m-%d"),
            },
            "forecast_date_range": None,
            "products": products,
            "known_products_count": None,
            "unseen_products": [],
            "detected_optional_columns": detected_optional,
            "missing_optional_columns": missing_optional,
            "optional_missing_counts": {},
            "model_source": "marketmind_model.joblib (existing Random Forest model)",
            "warnings": [],
            "legacy": True,
        }
    except Exception:
        return None


def sync_existing_uploads_to_db(
    uploads_dir: Path = UPLOADS_DIR,
    db_path: Path | None = None,
) -> dict:
    """Safely and idempotently migrate existing JSON-index and legacy CSV datasets into SQLite."""
    target_db = _resolve_db_path(uploads_dir, db_path)
    init_db(target_db)
    if not uploads_dir.exists():
        return {"migrated_count": 0, "skipped_existing_count": 0, "errors": []}

    candidates: dict[str, dict] = {}
    for entry in _load_datasets_index(uploads_dir):
        ds_id = entry.get("dataset_id")
        stored = entry.get("stored_filename")
        if not ds_id or not stored:
            continue
        try:
            safe_path = resolve_safe_upload_path(uploads_dir, stored)
        except UploadValidationError:
            continue
        if safe_path.exists():
            candidates[ds_id] = entry

    for csv_path in sorted(uploads_dir.glob("sales_*.csv")):
        if csv_path.name.endswith("_forecast.csv"):
            continue
        ds_id = csv_path.stem
        if ds_id not in candidates:
            discovered = _discover_legacy_metadata(csv_path, uploads_dir)
            if discovered:
                candidates[ds_id] = discovered

    return migrate_existing_datasets(list(candidates.values()), db_path=target_db)


def list_datasets(
    uploads_dir: Path = UPLOADS_DIR,
    db_path: Path | None = None,
) -> list[dict]:
    """List all preserved uploaded datasets from SQLite (auto-migrating legacy files safely)."""
    target_db = _resolve_db_path(uploads_dir, db_path)
    if not uploads_dir.exists():
        init_db(target_db)
        return []

    sync_existing_uploads_to_db(uploads_dir=uploads_dir, db_path=target_db)
    records = list_dataset_records(db_path=target_db)

    valid_records: list[dict] = []
    for entry in records:
        stored = entry.get("stored_filename")
        if not stored:
            continue
        try:
            safe_path = resolve_safe_upload_path(uploads_dir, stored)
        except UploadValidationError:
            continue
        if safe_path.exists():
            valid_records.append(entry)

    return valid_records


def get_dataset_bundle(
    dataset_id: str,
    uploads_dir: Path = UPLOADS_DIR,
    model_path: Path = MODEL_PATH,
    preview_rows: int = DEFAULT_PREVIEW_ROWS,
    db_path: Path | None = None,
) -> dict:
    """Load metadata, preview rows, and 7-day forecast for a previously uploaded dataset."""
    safe_id = _validate_dataset_id(dataset_id)
    target_db = _resolve_db_path(uploads_dir, db_path)
    sync_existing_uploads_to_db(uploads_dir=uploads_dir, db_path=target_db)
    meta = get_dataset_record(safe_id, db_path=target_db)

    if meta is None:
        raise FileNotFoundError(f"Dataset '{safe_id}' was not found.")

    csv_path = resolve_safe_upload_path(uploads_dir, meta.get("stored_filename"))
    if not csv_path.exists():
        raise FileNotFoundError(f"Stored CSV file for dataset '{safe_id}' is missing.")

    clean_df, report = _parse_and_validate_with_details(
        file_bytes=csv_path.read_bytes(),
        filename=meta.get("original_filename") or csv_path.name,
        strict_min_records=True,
    )

    forecast_filename = meta.get("forecast_filename")
    forecast_path = (
        resolve_safe_upload_path(uploads_dir, forecast_filename)
        if forecast_filename
        else None
    )
    evaluation_filename = meta.get("evaluation_filename")
    eval_path = (
        resolve_safe_upload_path(uploads_dir, evaluation_filename)
        if evaluation_filename
        else None
    )
    forecast_summary = None

    if eval_path and eval_path.exists():
        try:
            forecast_summary = json.loads(eval_path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            forecast_summary = None

    uploaded_products = sorted(clean_df["Product"].astype(str).unique().tolist())

    if forecast_path and forecast_path.exists() and forecast_summary is not None:
        forecast_df = pd.read_csv(forecast_path)
    else:
        # Read-only data-aware evaluation for legacy uploads (never substitutes synthetic demo model).
        pipeline_result = run_data_aware_forecast(
            clean_df,
            fill_missing_dates=bool(meta.get("fill_missing_dates", False)),
            dataset_id=None,
            models_dir=None,
        )
        forecast_df = pipeline_result["forecast_df"]
        forecast_summary = pipeline_result["forecast_summary"]

    enriched_meta = {
        **meta,
        "total_rows": int(len(clean_df)),
        "date_range": {
            "start": clean_df["Date"].min().strftime("%Y-%m-%d"),
            "end": clean_df["Date"].max().strftime("%Y-%m-%d"),
        },
        "forecast_date_range": (
            {
                "start": str(forecast_df["Date"].min()),
                "end": str(forecast_df["Date"].max()),
            }
            if len(forecast_df) > 0
            else None
        ),
        "products": uploaded_products,
        "known_products_count": len(uploaded_products),
        "unseen_products": [],
        "forecast_mode": forecast_summary.get("forecast_mode") if forecast_summary else None,
        "missing_date_policy": forecast_summary.get("missing_date_policy") if forecast_summary else None,
        "products_insufficient": forecast_summary.get("products_insufficient", 0) if forecast_summary else 0,
        "detected_optional_columns": report["detected_optional_columns"],
        "missing_optional_columns": report["missing_optional_columns"],
        "optional_missing_counts": report["optional_missing_counts"],
    }

    return {
        "metadata": enriched_meta,
        "forecast_summary": forecast_summary,
        "preview_columns": list(clean_df.columns),
        "preview_rows": _dataframe_to_preview_records(clean_df, max_rows=preview_rows),
        "total_predictions": int(len(forecast_df)),
        "forecasts": forecast_df.to_dict(orient="records"),
    }


def load_latest_uploaded_forecast(uploads_dir: Path = UPLOADS_DIR) -> dict:
    """Load the latest forecast and evaluation summary generated from an uploaded CSV."""
    forecast_path = uploads_dir / LATEST_FORECAST_FILE
    meta_path = uploads_dir / LATEST_META_FILE

    if not forecast_path.exists():
        raise FileNotFoundError(
            "No uploaded CSV forecast found. Upload a valid CSV via POST /api/upload first."
        )

    forecast_df = pd.read_csv(forecast_path)
    metadata = None
    forecast_summary = None
    if meta_path.exists():
        metadata = json.loads(meta_path.read_text(encoding="utf-8"))
        eval_filename = metadata.get("evaluation_filename")
        if eval_filename:
            try:
                safe_eval_path = resolve_safe_upload_path(uploads_dir, eval_filename)
                if safe_eval_path.exists():
                    forecast_summary = json.loads(safe_eval_path.read_text(encoding="utf-8"))
            except (UploadValidationError, json.JSONDecodeError, OSError):
                forecast_summary = None

    return {
        "metadata": metadata,
        "forecast_summary": forecast_summary,
        "total_predictions": int(len(forecast_df)),
        "forecasts": forecast_df.to_dict(orient="records"),
    }
