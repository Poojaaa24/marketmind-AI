from pathlib import Path

import numpy as np
import pandas as pd

try:
    from .upload_service import (
        UPLOADS_DIR,
        _parse_and_validate_with_details,
        _validate_dataset_id,
        list_datasets,
        load_latest_uploaded_forecast,
        resolve_safe_upload_path,
    )
except ImportError:
    from upload_service import (
        UPLOADS_DIR,
        _parse_and_validate_with_details,
        _validate_dataset_id,
        list_datasets,
        load_latest_uploaded_forecast,
        resolve_safe_upload_path,
    )


def _round2(value: float | int | None) -> float | None:
    if value is None or (isinstance(value, float) and not np.isfinite(value)):
        return None
    return round(float(value), 2)


def compute_sales_analytics(df: pd.DataFrame, metadata: dict | None = None) -> dict:
    """Calculate real historical sales analytics strictly from actual CSV rows."""
    if df is None or len(df) == 0:
        return {
            "metadata": metadata,
            "summary": None,
            "products": [],
            "best_performers": {"by_revenue": None, "by_units": None},
            "lowest_performers": {"by_revenue": None, "by_units": None},
            "daily_trends": [],
            "weekly_trends": [],
            "category_breakdown": [],
            "cost_profit_coverage": {
                "has_cost_column": False,
                "rows_with_cost": 0,
                "total_rows": 0,
                "is_complete": False,
            },
            "unavailable_metrics": [
                {
                    "metric": "All sales analytics",
                    "reason": "No actual sales rows were provided.",
                }
            ],
        }

    work = df.copy()
    work["Date"] = pd.to_datetime(work["Date"], errors="coerce").dt.normalize()
    work["Product"] = work["Product"].astype(str).str.strip()
    work["Units_Sold"] = pd.to_numeric(work["Units_Sold"], errors="coerce").fillna(0.0)
    work["Unit_Price"] = pd.to_numeric(work["Unit_Price"], errors="coerce").fillna(0.0)
    work["Revenue"] = (work["Units_Sold"] * work["Unit_Price"]).astype(float)

    total_rows = int(len(work))
    total_units = float(work["Units_Sold"].sum())
    total_revenue = float(work["Revenue"].sum())
    unique_dates = int(work["Date"].nunique())
    unique_products = int(work["Product"].nunique())

    unavailable_metrics: list[dict[str, str]] = []

    # Weighted average selling price across all units sold.
    if total_units > 0:
        avg_selling_price = total_revenue / total_units
    else:
        avg_selling_price = None
        unavailable_metrics.append({
            "metric": "Average Selling Price",
            "reason": "Cannot divide by zero because total units sold is 0.",
        })

    # Cost and gross profit: calculate ONLY on rows with valid non-null Cost_Price.
    has_cost_column = "Cost_Price" in work.columns
    rows_with_cost = 0
    total_cost: float | None = None
    total_gross_profit: float | None = None
    gross_margin_pct: float | None = None
    covered_revenue: float | None = None

    if has_cost_column:
        cost_series = pd.to_numeric(work["Cost_Price"], errors="coerce")
        valid_cost_mask = cost_series.notna() & np.isfinite(cost_series) & (cost_series >= 0)
        rows_with_cost = int(valid_cost_mask.sum())
        work["_valid_cost"] = valid_cost_mask
        work["_row_cost"] = np.where(valid_cost_mask, work["Units_Sold"] * cost_series, np.nan)
        work["_row_profit"] = np.where(valid_cost_mask, work["Revenue"] - work["_row_cost"], np.nan)
    else:
        work["_valid_cost"] = False
        work["_row_cost"] = np.nan
        work["_row_profit"] = np.nan

    if not has_cost_column or rows_with_cost == 0:
        unavailable_metrics.append({
            "metric": "Total Cost, Gross Profit & Gross Margin",
            "reason": (
                "The optional 'Cost_Price' column was not included in this CSV."
                if not has_cost_column
                else "The 'Cost_Price' column has no valid numeric values."
            ),
        })
    else:
        cost_subset = work.loc[work["_valid_cost"]]
        total_cost = float(cost_subset["_row_cost"].sum())
        covered_revenue = float(cost_subset["Revenue"].sum())
        total_gross_profit = float(cost_subset["_row_profit"].sum())
        gross_margin_pct = (
            (total_gross_profit / covered_revenue) * 100.0
            if covered_revenue > 0
            else None
        )
        if rows_with_cost < total_rows:
            missing_rows = total_rows - rows_with_cost
            unavailable_metrics.append({
                "metric": "Cost & Gross Profit (Partial Coverage)",
                "reason": (
                    f"{missing_rows} of {total_rows} row(s) are missing 'Cost_Price'. "
                    "Cost and gross profit include only rows with valid Cost_Price and are not estimated for blank rows."
                ),
            })

    # Product-wise breakdown.
    product_rows: list[dict] = []
    for product_name, group in work.groupby("Product", sort=True):
        p_units = float(group["Units_Sold"].sum())
        p_revenue = float(group["Revenue"].sum())
        p_asp = (p_revenue / p_units) if p_units > 0 else None
        p_share = (p_revenue / total_revenue * 100.0) if total_revenue > 0 else 0.0
        p_days = int(group["Date"].nunique())

        p_valid_cost = group.loc[group["_valid_cost"]]
        if len(p_valid_cost) > 0:
            p_cost = _round2(p_valid_cost["_row_cost"].sum())
            p_covered_rev = float(p_valid_cost["Revenue"].sum())
            p_profit = _round2(p_valid_cost["_row_profit"].sum())
            p_margin = (
                _round2((float(p_valid_cost["_row_profit"].sum()) / p_covered_rev) * 100.0)
                if p_covered_rev > 0
                else None
            )
            p_cost_rows = int(len(p_valid_cost))
        else:
            p_cost = None
            p_profit = None
            p_margin = None
            p_cost_rows = 0

        product_rows.append({
            "product": str(product_name),
            "rows": int(len(group)),
            "active_days": p_days,
            "units_sold": _round2(p_units),
            "revenue": _round2(p_revenue),
            "revenue_share_pct": _round2(p_share),
            "avg_selling_price": _round2(p_asp),
            "total_cost": p_cost,
            "gross_profit": p_profit,
            "gross_margin_pct": p_margin,
            "rows_with_cost": p_cost_rows,
        })

    products_by_revenue = sorted(product_rows, key=lambda item: item["revenue"] or 0.0, reverse=True)
    products_by_units = sorted(product_rows, key=lambda item: item["units_sold"] or 0.0, reverse=True)

    best_performers = {
        "by_revenue": products_by_revenue[0] if products_by_revenue else None,
        "by_units": products_by_units[0] if products_by_units else None,
    }
    lowest_performers = {
        "by_revenue": products_by_revenue[-1] if len(products_by_revenue) > 1 else None,
        "by_units": products_by_units[-1] if len(products_by_units) > 1 else None,
    }
    if len(product_rows) == 1:
        unavailable_metrics.append({
            "metric": "Lowest-Performing Product Comparison",
            "reason": "Only 1 product is present in this dataset, so ranking lowest vs. highest is not applicable.",
        })

    # Daily sales trends.
    daily_trends: list[dict] = []
    for dt, group in work.groupby("Date", sort=True):
        d_profit = None
        if group["_valid_cost"].any():
            d_profit = _round2(group.loc[group["_valid_cost"], "_row_profit"].sum())
        daily_trends.append({
            "date": dt.strftime("%Y-%m-%d"),
            "units_sold": _round2(group["Units_Sold"].sum()),
            "revenue": _round2(group["Revenue"].sum()),
            "gross_profit": d_profit,
        })

    # Weekly sales trends (Monday-start weeks).
    work["_week_start"] = work["Date"] - pd.to_timedelta(work["Date"].dt.dayofweek, unit="D")
    weekly_trends: list[dict] = []
    for week_start, group in work.groupby("_week_start", sort=True):
        week_end = week_start + pd.Timedelta(days=6)
        w_profit = None
        if group["_valid_cost"].any():
            w_profit = _round2(group.loc[group["_valid_cost"], "_row_profit"].sum())
        weekly_trends.append({
            "week_start": week_start.strftime("%Y-%m-%d"),
            "week_end": week_end.strftime("%Y-%m-%d"),
            "week_label": f"{week_start.strftime('%d %b')} – {week_end.strftime('%d %b')}",
            "units_sold": _round2(group["Units_Sold"].sum()),
            "revenue": _round2(group["Revenue"].sum()),
            "gross_profit": w_profit,
            "days_recorded": int(group["Date"].nunique()),
        })

    # Category breakdown (optional Category column only).
    category_breakdown: list[dict] = []
    has_category_column = "Category" in work.columns
    if has_category_column:
        cat_series = work["Category"].astype("string").str.strip()
        valid_cat_mask = cat_series.notna() & cat_series.ne("")
        if valid_cat_mask.any():
            cat_work = work.loc[valid_cat_mask].copy()
            cat_work["_category"] = cat_series.loc[valid_cat_mask]
            for cat_name, group in cat_work.groupby("_category", sort=True):
                c_revenue = float(group["Revenue"].sum())
                c_units = float(group["Units_Sold"].sum())
                c_share = (c_revenue / total_revenue * 100.0) if total_revenue > 0 else 0.0
                category_breakdown.append({
                    "category": str(cat_name),
                    "products_count": int(group["Product"].nunique()),
                    "units_sold": _round2(c_units),
                    "revenue": _round2(c_revenue),
                    "revenue_share_pct": _round2(c_share),
                })
            category_breakdown.sort(key=lambda item: item["revenue"] or 0.0, reverse=True)
            missing_cats = int((~valid_cat_mask).sum())
            if missing_cats > 0:
                unavailable_metrics.append({
                    "metric": "Category Breakdown (Partial Coverage)",
                    "reason": f"{missing_cats} of {total_rows} row(s) are missing 'Category' and are excluded from the category breakdown.",
                })
        else:
            unavailable_metrics.append({
                "metric": "Category Breakdown",
                "reason": "The optional 'Category' column has no non-blank values.",
            })
    else:
        unavailable_metrics.append({
            "metric": "Category Breakdown",
            "reason": "The optional 'Category' column was not included in this CSV.",
        })

    return {
        "metadata": metadata,
        "summary": {
            "total_rows": total_rows,
            "unique_products": unique_products,
            "unique_days": unique_dates,
            "date_range": {
                "start": work["Date"].min().strftime("%Y-%m-%d"),
                "end": work["Date"].max().strftime("%Y-%m-%d"),
            },
            "total_units_sold": _round2(total_units),
            "total_revenue": _round2(total_revenue),
            "average_selling_price": _round2(avg_selling_price),
            "total_cost": _round2(total_cost),
            "total_gross_profit": _round2(total_gross_profit),
            "gross_margin_pct": _round2(gross_margin_pct),
            "avg_daily_revenue": _round2(total_revenue / unique_dates) if unique_dates > 0 else None,
            "avg_daily_units": _round2(total_units / unique_dates) if unique_dates > 0 else None,
        },
        "cost_profit_coverage": {
            "has_cost_column": has_cost_column,
            "rows_with_cost": rows_with_cost,
            "total_rows": total_rows,
            "is_complete": has_cost_column and rows_with_cost == total_rows,
            "covered_revenue": _round2(covered_revenue),
        },
        "products": products_by_revenue,
        "best_performers": best_performers,
        "lowest_performers": lowest_performers,
        "daily_trends": daily_trends,
        "weekly_trends": weekly_trends,
        "category_breakdown": category_breakdown,
        "unavailable_metrics": unavailable_metrics,
    }


def get_dataset_analytics(
    dataset_id: str,
    uploads_dir: Path = UPLOADS_DIR,
) -> dict:
    """Compute real historical analytics for a saved uploaded dataset."""
    safe_id = _validate_dataset_id(dataset_id)
    datasets = list_datasets(uploads_dir)
    meta = next((item for item in datasets if item.get("dataset_id") == safe_id), None)

    if meta is None:
        raise FileNotFoundError(f"Dataset '{safe_id}' was not found.")

    csv_path = resolve_safe_upload_path(uploads_dir, meta.get("stored_filename"))
    if not csv_path.exists():
        raise FileNotFoundError(f"Stored CSV file for dataset '{safe_id}' is missing.")

    clean_df, report = _parse_and_validate_with_details(
        file_bytes=csv_path.read_bytes(),
        filename=meta.get("original_filename") or csv_path.name,
        strict_min_records=False,
    )

    enriched_meta = {
        **meta,
        "detected_optional_columns": report["detected_optional_columns"],
        "missing_optional_columns": report["missing_optional_columns"],
        "optional_missing_counts": report["optional_missing_counts"],
    }
    return compute_sales_analytics(clean_df, metadata=enriched_meta)


def get_latest_uploaded_analytics(uploads_dir: Path = UPLOADS_DIR) -> dict:
    """Compute real historical analytics for the most recently uploaded dataset."""
    latest = load_latest_uploaded_forecast(uploads_dir=uploads_dir)
    meta = latest.get("metadata") or {}
    stored_filename = meta.get("stored_filename")
    if not stored_filename:
        raise FileNotFoundError("No stored uploaded dataset found.")

    csv_path = resolve_safe_upload_path(uploads_dir, stored_filename)
    if not csv_path.exists():
        raise FileNotFoundError(f"Stored CSV file '{stored_filename}' is missing.")

    clean_df, report = _parse_and_validate_with_details(
        file_bytes=csv_path.read_bytes(),
        filename=meta.get("original_filename") or csv_path.name,
        strict_min_records=False,
    )

    enriched_meta = {
        **meta,
        "detected_optional_columns": report["detected_optional_columns"],
        "missing_optional_columns": report["missing_optional_columns"],
        "optional_missing_counts": report["optional_missing_counts"],
    }
    return compute_sales_analytics(clean_df, metadata=enriched_meta)
