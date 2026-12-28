import math
from pathlib import Path

import numpy as np
import pandas as pd

try:
    from .upload_service import (
        UPLOADS_DIR,
        _parse_and_validate_with_details,
        _validate_dataset_id,
        get_dataset_bundle,
        list_datasets,
        load_latest_uploaded_forecast,
        resolve_safe_upload_path,
    )
except ImportError:
    from upload_service import (
        UPLOADS_DIR,
        _parse_and_validate_with_details,
        _validate_dataset_id,
        get_dataset_bundle,
        list_datasets,
        load_latest_uploaded_forecast,
        resolve_safe_upload_path,
    )

# Explicit, transparent safety-stock assumption used ONLY when
# Stock_On_Hand, Lead_Time_Days, and positive average daily demand all exist.
SAFETY_STOCK_FACTOR = 0.25
OVERSTOCK_MIN_DAYS = 60
OVERSTOCK_LEAD_TIME_MULTIPLIER = 6
OVERSTOCK_REORDER_MULTIPLIER = 4


def _round_num(value: float | None, decimals: int = 2) -> float | None:
    if value is None or not np.isfinite(value):
        return None
    return round(float(value), decimals)


def _latest_valid_value(
    product_df: pd.DataFrame,
    column_name: str,
    as_int: bool = False,
) -> tuple[float | int | None, str | None]:
    """Return the latest non-null, finite, non-negative value and its date for one product."""
    if column_name not in product_df.columns:
        return None, None

    numeric = pd.to_numeric(product_df[column_name], errors="coerce")
    valid_mask = numeric.notna() & np.isfinite(numeric) & (numeric >= 0)
    if not valid_mask.any():
        return None, None

    valid_rows = product_df.loc[valid_mask]
    last_idx = valid_rows.index[-1]
    val = float(numeric.loc[last_idx])
    as_of = product_df.loc[last_idx, "Date"].strftime("%Y-%m-%d")
    return (int(val) if as_int else round(val, 2)), as_of


def _build_forecast_totals(forecasts: list[dict] | None) -> dict[str, float]:
    """Sum available business forecast predictions per product (never synthetic demo data)."""
    totals: dict[str, float] = {}
    if not forecasts:
        return totals
    for row in forecasts:
        if not isinstance(row, dict):
            continue
        product = str(row.get("Product", "")).strip()
        units = row.get("Predicted_Units")
        if not product or units is None:
            continue
        try:
            val = float(units)
        except (TypeError, ValueError):
            continue
        if np.isfinite(val) and val >= 0:
            totals[product] = round(totals.get(product, 0.0) + val, 2)
    return totals


def compute_inventory_intelligence(
    df: pd.DataFrame,
    forecasts: list[dict] | None = None,
    metadata: dict | None = None,
) -> dict:
    """Calculate transparent product-wise inventory health and reorder recommendations."""
    safety_assumption = (
        f"When Stock_On_Hand, Lead_Time_Days, and positive average daily sales are all present, "
        f"suggested reorder quantities include a {int(SAFETY_STOCK_FACTOR * 100)}% safety-stock "
        "buffer on lead-time demand. No values are invented when columns are missing."
    )

    if df is None or len(df) == 0:
        return {
            "metadata": metadata,
            "summary": {
                "has_stock_column": False,
                "has_reorder_level_column": False,
                "has_lead_time_column": False,
                "total_products": 0,
                "products_with_known_stock": 0,
                "out_of_stock_count": 0,
                "low_stock_count": 0,
                "healthy_stock_count": 0,
                "unknown_stock_count": 0,
                "overstock_warning_count": 0,
                "reorder_needed_count": 0,
                "safety_stock_factor": SAFETY_STOCK_FACTOR,
                "safety_stock_assumption": safety_assumption,
            },
            "products": [],
            "recommendations": [],
            "unavailable_data_notes": [
                "No actual sales rows were provided for inventory analysis."
            ],
        }

    work = df.copy()
    work["Date"] = pd.to_datetime(work["Date"], errors="coerce").dt.normalize()
    work["Product"] = work["Product"].astype(str).str.strip()
    work["Units_Sold"] = pd.to_numeric(work["Units_Sold"], errors="coerce").fillna(0.0)
    work = work.sort_values(["Product", "Date"], kind="mergesort").reset_index(drop=True)

    has_stock_col = "Stock_On_Hand" in work.columns
    has_reorder_col = "Reorder_Level" in work.columns
    has_lead_time_col = "Lead_Time_Days" in work.columns

    # Only use uploaded/business forecast totals when forecast_mode isn't synthetic demo.
    forecast_mode = (metadata or {}).get("forecast_mode")
    forecast_totals = (
        _build_forecast_totals(forecasts)
        if forecast_mode and forecast_mode != "demo_synthetic"
        else {}
    )

    unavailable_notes: list[str] = []
    if not has_stock_col:
        unavailable_notes.append(
            "The optional 'Stock_On_Hand' column is absent, so inventory analysis and stock status "
            "cannot be calculated. Add 'Stock_On_Hand' to your CSV to enable this module."
        )
    if not has_reorder_col:
        unavailable_notes.append(
            "The optional 'Reorder_Level' column is absent. Reorder levels are never invented, so "
            "non-zero stock products cannot be classified as Low Stock or Healthy Stock."
        )
    if not has_lead_time_col:
        unavailable_notes.append(
            "The optional 'Lead_Time_Days' column is absent. Supplier lead times are never invented, "
            "so exact purchase quantities cannot be recommended."
        )

    product_items: list[dict] = []
    recommendations: list[dict] = []

    known_stock_count = 0
    out_of_stock_count = 0
    low_stock_count = 0
    healthy_stock_count = 0
    unknown_count = 0
    overstock_count = 0
    reorder_needed_count = 0

    for product_name, group in work.groupby("Product", sort=True):
        group_sorted = group.sort_values("Date", kind="mergesort")
        recorded_days = int(group_sorted["Date"].nunique())
        total_units = float(group_sorted["Units_Sold"].sum())
        avg_daily_units = (total_units / recorded_days) if recorded_days > 0 else 0.0

        # Use the LATEST valid snapshot per product — never sum repeated daily stock snapshots!
        stock, stock_date = _latest_valid_value(group_sorted, "Stock_On_Hand")
        reorder_level, reorder_date = _latest_valid_value(group_sorted, "Reorder_Level")
        lead_time_days, lead_time_date = _latest_valid_value(
            group_sorted, "Lead_Time_Days", as_int=True
        )

        forecast_7d = forecast_totals.get(str(product_name))

        if stock is not None:
            known_stock_count += 1

        # Estimated days of stock remaining.
        days_remaining: float | None = None
        days_remaining_note: str | None = None
        if stock is None:
            days_remaining_note = "Stock_On_Hand is missing."
        elif avg_daily_units <= 0:
            days_remaining_note = "Average daily units sold is 0, so stock duration cannot be estimated."
        else:
            days_remaining = _round_num(stock / avg_daily_units, decimals=1)

        # Transparent stock status classification (never classify missing stock as zero!).
        status_reason: str
        if stock is None:
            stock_status = "Unknown"
            status_reason = "Latest Stock_On_Hand value is missing."
            unknown_count += 1
        elif stock == 0:
            stock_status = "Out of Stock"
            status_reason = f"Latest recorded stock is 0 units (as of {stock_date})."
            out_of_stock_count += 1
        elif reorder_level is None:
            stock_status = "Unknown"
            status_reason = (
                f"Stock is {stock} units, but Reorder_Level is missing — cannot classify "
                "Low Stock vs. Healthy Stock without inventing a threshold."
            )
            unknown_count += 1
        elif stock <= reorder_level:
            stock_status = "Low Stock"
            status_reason = (
                f"Stock ({stock} units) is at or below Reorder_Level ({reorder_level} units)."
            )
            low_stock_count += 1
        else:
            stock_status = "Healthy Stock"
            status_reason = (
                f"Stock ({stock} units) is above Reorder_Level ({reorder_level} units)."
            )
            healthy_stock_count += 1

        # Stockout risk assessment.
        stockout_risk: str | None = None
        if stock_status == "Out of Stock":
            stockout_risk = "High"
        elif days_remaining is not None and lead_time_days is not None and lead_time_days > 0:
            if days_remaining < lead_time_days:
                stockout_risk = "High"
            elif days_remaining <= lead_time_days * 1.5:
                stockout_risk = "Medium"
            else:
                stockout_risk = "Low"
        elif stock_status == "Low Stock":
            stockout_risk = "Medium"

        # Overstock warning (explicitly disclosed rule).
        overstock_warning = False
        overstock_reason: str | None = None
        if (
            days_remaining is not None
            and lead_time_days is not None
            and lead_time_days > 0
            and days_remaining >= max(OVERSTOCK_MIN_DAYS, lead_time_days * OVERSTOCK_LEAD_TIME_MULTIPLIER)
        ):
            overstock_warning = True
            overstock_reason = (
                f"Estimated {days_remaining} days of stock exceeds "
                f"{max(OVERSTOCK_MIN_DAYS, lead_time_days * OVERSTOCK_LEAD_TIME_MULTIPLIER)} days coverage."
            )
            overstock_count += 1
        elif (
            stock is not None
            and reorder_level is not None
            and reorder_level > 0
            and stock >= reorder_level * OVERSTOCK_REORDER_MULTIPLIER
        ):
            overstock_warning = True
            overstock_reason = (
                f"Stock ({stock} units) is at least {OVERSTOCK_REORDER_MULTIPLIER}x "
                f"Reorder_Level ({reorder_level} units)."
            )
            overstock_count += 1

        # Reorder recommendation & exact purchase qty (only when fully supported!).
        missing_for_qty: list[str] = []
        if stock is None:
            missing_for_qty.append("Stock_On_Hand")
        if lead_time_days is None or lead_time_days <= 0:
            missing_for_qty.append("Lead_Time_Days (positive whole number)")
        if avg_daily_units <= 0:
            missing_for_qty.append("positive average daily sales")

        needs_reorder = stock_status in ("Out of Stock", "Low Stock") or (
            days_remaining is not None
            and lead_time_days is not None
            and lead_time_days > 0
            and days_remaining <= lead_time_days
        )

        suggested_reorder_qty: int | None = None
        calc_explanation: str | None = None

        if needs_reorder:
            reorder_needed_count += 1
            if not missing_for_qty:
                lead_time_demand = avg_daily_units * lead_time_days
                safety_stock = lead_time_demand * SAFETY_STOCK_FACTOR
                target_stock = max(float(reorder_level or 0.0), lead_time_demand + safety_stock)
                raw_qty = max(0.0, target_stock - stock)
                suggested_reorder_qty = int(math.ceil(raw_qty))
                calc_explanation = (
                    f"Target = max(Reorder_Level {reorder_level or 0}, "
                    f"lead-time demand {lead_time_demand:.1f} + {int(SAFETY_STOCK_FACTOR * 100)}% safety stock "
                    f"{safety_stock:.1f}) = {target_stock:.1f} units. "
                    f"Suggested order = ceil({target_stock:.1f} - {stock}) = {suggested_reorder_qty} units."
                )
            else:
                calc_explanation = (
                    "Exact purchase quantity cannot be calculated because required data is missing: "
                    f"{', '.join(missing_for_qty)}."
                )

            priority = "High" if stock_status == "Out of Stock" or stockout_risk == "High" else "Medium"
            reason_parts = [status_reason]
            if days_remaining is not None:
                reason_parts.append(f"Estimated {days_remaining} days of stock remaining at {avg_daily_units:.2f} units/day.")
            if lead_time_days is not None:
                reason_parts.append(f"Supplier lead time is {lead_time_days} day(s).")

            recommendations.append({
                "product": str(product_name),
                "priority": priority,
                "stock_status": stock_status,
                "title": (
                    "Urgent restock review — Out of Stock"
                    if stock_status == "Out of Stock"
                    else "Review replenishment order"
                ),
                "reason": " ".join(reason_parts),
                "suggested_reorder_qty": suggested_reorder_qty,
                "calculation_explanation": calc_explanation,
                "missing_fields": missing_for_qty,
                "action": (
                    f"Verify physical stock and consider ordering approximately {suggested_reorder_qty} units "
                    "after checking supplier availability."
                    if suggested_reorder_qty is not None
                    else f"Verify physical stock for {product_name} and supply missing data ({', '.join(missing_for_qty)}) before finalizing an order quantity."
                ),
            })
        elif overstock_warning and overstock_reason:
            recommendations.append({
                "product": str(product_name),
                "priority": "Low",
                "stock_status": stock_status,
                "title": "Possible overstock — pause extra purchasing",
                "reason": overstock_reason,
                "suggested_reorder_qty": None,
                "calculation_explanation": None,
                "missing_fields": [],
                "action": f"Hold off on additional purchase orders for {product_name} and monitor sales pace.",
            })

        product_items.append({
            "product": str(product_name),
            "stock_on_hand": stock,
            "stock_as_of_date": stock_date,
            "reorder_level": reorder_level,
            "reorder_level_as_of_date": reorder_date,
            "lead_time_days": lead_time_days,
            "lead_time_as_of_date": lead_time_date,
            "avg_daily_units_sold": _round_num(avg_daily_units),
            "forecast_7day_demand": forecast_7d,
            "days_of_stock_remaining": days_remaining,
            "days_remaining_note": days_remaining_note,
            "stock_status": stock_status,
            "status_reason": status_reason,
            "stockout_risk": stockout_risk,
            "overstock_warning": overstock_warning,
            "overstock_reason": overstock_reason,
            "suggested_reorder_qty": suggested_reorder_qty,
            "calculation_explanation": calc_explanation,
            "missing_for_reorder_qty": missing_for_qty if needs_reorder else [],
        })

    if has_stock_col and known_stock_count == 0:
        unavailable_notes.append(
            "The 'Stock_On_Hand' column is present, but all values are blank. "
            "No products were assumed to have zero stock."
        )

    priority_rank = {"High": 0, "Medium": 1, "Low": 2}
    recommendations.sort(key=lambda r: (priority_rank.get(r["priority"], 3), r["product"]))

    return {
        "metadata": metadata,
        "summary": {
            "has_stock_column": has_stock_col and known_stock_count > 0,
            "has_reorder_level_column": has_reorder_col,
            "has_lead_time_column": has_lead_time_col,
            "total_products": len(product_items),
            "products_with_known_stock": known_stock_count,
            "out_of_stock_count": out_of_stock_count,
            "low_stock_count": low_stock_count,
            "healthy_stock_count": healthy_stock_count,
            "unknown_stock_count": unknown_count,
            "overstock_warning_count": overstock_count,
            "reorder_needed_count": reorder_needed_count,
            "safety_stock_factor": SAFETY_STOCK_FACTOR,
            "safety_stock_assumption": safety_assumption,
        },
        "products": product_items,
        "recommendations": recommendations,
        "unavailable_data_notes": unavailable_notes,
    }


def get_dataset_inventory(
    dataset_id: str,
    uploads_dir: Path = UPLOADS_DIR,
) -> dict:
    """Load a saved dataset and return product-wise inventory analysis + reorder guidance."""
    safe_id = _validate_dataset_id(dataset_id)
    datasets = list_datasets(uploads_dir)
    meta = next((item for item in datasets if item.get("dataset_id") == safe_id), None)

    if meta is None:
        raise FileNotFoundError(f"Dataset '{safe_id}' was not found.")

    csv_path = resolve_safe_upload_path(uploads_dir, meta.get("stored_filename"))
    if not csv_path.exists():
        raise FileNotFoundError(f"Stored CSV file for dataset '{safe_id}' is missing.")

    clean_df, _ = _parse_and_validate_with_details(
        file_bytes=csv_path.read_bytes(),
        filename=meta.get("original_filename") or csv_path.name,
        strict_min_records=False,
    )

    try:
        bundle = get_dataset_bundle(safe_id, uploads_dir=uploads_dir)
        forecasts = bundle.get("forecasts", [])
        enriched_meta = bundle.get("metadata", meta)
    except Exception:
        forecasts = []
        enriched_meta = meta

    return compute_inventory_intelligence(
        clean_df,
        forecasts=forecasts,
        metadata=enriched_meta,
    )


def get_latest_uploaded_inventory(uploads_dir: Path = UPLOADS_DIR) -> dict:
    """Return inventory intelligence for the most recently uploaded dataset."""
    latest = load_latest_uploaded_forecast(uploads_dir=uploads_dir)
    meta = latest.get("metadata") or {}
    stored_filename = meta.get("stored_filename")
    if not stored_filename:
        raise FileNotFoundError("No stored uploaded dataset found.")

    csv_path = resolve_safe_upload_path(uploads_dir, stored_filename)
    if not csv_path.exists():
        raise FileNotFoundError(f"Stored CSV file '{stored_filename}' is missing.")

    clean_df, _ = _parse_and_validate_with_details(
        file_bytes=csv_path.read_bytes(),
        filename=meta.get("original_filename") or csv_path.name,
        strict_min_records=False,
    )

    return compute_inventory_intelligence(
        clean_df,
        forecasts=latest.get("forecasts", []),
        metadata=meta,
    )
