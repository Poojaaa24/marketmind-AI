from pathlib import Path

import numpy as np

try:
    from .analytics_service import compute_sales_analytics
    from .inventory_service import SAFETY_STOCK_FACTOR, compute_inventory_intelligence
    from .upload_service import (
        UPLOADS_DIR,
        _parse_and_validate_with_details,
        _validate_dataset_id,
        get_dataset_bundle,
        load_latest_uploaded_forecast,
        resolve_safe_upload_path,
    )
except ImportError:
    from analytics_service import compute_sales_analytics
    from inventory_service import SAFETY_STOCK_FACTOR, compute_inventory_intelligence
    from upload_service import (
        UPLOADS_DIR,
        _parse_and_validate_with_details,
        _validate_dataset_id,
        get_dataset_bundle,
        load_latest_uploaded_forecast,
        resolve_safe_upload_path,
    )

# Transparent rule thresholds (disclosed in API response assumptions).
DEMAND_CHANGE_MEDIUM_PCT = 10.0
DEMAND_CHANGE_HIGH_PCT = 20.0
HIGH_REVENUE_SHARE_PCT = 35.0
LOW_REVENUE_SHARE_PCT = 10.0

PRIORITY_ORDER = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}

CATEGORY_INVENTORY = "Inventory & Stockout Risk"
CATEGORY_REORDER = "Reorder Recommendations"
CATEGORY_DEMAND = "Demand Trend Insights"
CATEGORY_PERFORMANCE = "Product Performance"
CATEGORY_ALERTS = "Business Alerts & Data Quality"


def _round_num(value: float | int | None, decimals: int = 2) -> float | None:
    if value is None:
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not np.isfinite(num):
        return None
    return round(num, decimals)


def _compute_forecast_daily_averages(
    forecasts: list[dict] | None,
    valid_products: set[str],
) -> dict[str, dict]:
    """Summarize non-synthetic forecast predictions per product (avg daily & 7-day total)."""
    grouped: dict[str, list[float]] = {}
    if not forecasts:
        return {}

    for row in forecasts:
        if not isinstance(row, dict):
            continue
        product = str(row.get("Product", "")).strip()
        if not product or product not in valid_products:
            continue
        try:
            units = float(row.get("Predicted_Units"))
        except (TypeError, ValueError):
            continue
        if np.isfinite(units) and units >= 0:
            grouped.setdefault(product, []).append(units)

    summary: dict[str, dict] = {}
    for product, values in grouped.items():
        if not values:
            continue
        total = sum(values)
        days = len(values)
        summary[product] = {
            "forecast_days": days,
            "forecast_total_units": round(total, 2),
            "forecast_avg_daily_units": round(total / days, 2),
        }
    return summary


def generate_advanced_recommendations(
    analytics: dict,
    inventory: dict,
    forecast_summary: dict | None = None,
    forecasts: list[dict] | None = None,
    metadata: dict | None = None,
) -> dict:
    """
    Combine real sales analytics, data-aware forecasts, and inventory intelligence
    into prioritized, evidence-based, deduplicated business recommendations.
    """
    assumptions = [
        f"Demand shift alerts compare actual historical average daily units sold against predicted average daily demand (MEDIUM: >= {int(DEMAND_CHANGE_MEDIUM_PCT)}%, HIGH: >= {int(DEMAND_CHANGE_HIGH_PCT)}% increase).",
        f"Reorder quantity suggestions reuse Phase 5's {int(SAFETY_STOCK_FACTOR * 100)}% lead-time safety-stock assumption and are only emitted when Stock_On_Hand, positive Lead_Time_Days, and positive average daily sales exist.",
        f"Revenue concentration flags top products contributing >= {int(HIGH_REVENUE_SHARE_PCT)}% of total revenue; low-share review flags products under {int(LOW_REVENUE_SHARE_PCT)}% (only when 3+ products exist).",
        "All rules execute locally with zero external AI API calls. Predictions are estimates, not guaranteed outcomes.",
    ]

    meta = metadata or (analytics or {}).get("metadata") or (inventory or {}).get("metadata")
    an_summary = (analytics or {}).get("summary")
    an_products = {p["product"]: p for p in (analytics or {}).get("products", [])}
    inv_summary = (inventory or {}).get("summary") or {}
    inv_products = {p["product"]: p for p in (inventory or {}).get("products", [])}
    eval_by_product = {
        e["product"]: e for e in (forecast_summary or {}).get("product_evaluations", [])
    }

    forecast_mode = (forecast_summary or {}).get("forecast_mode") or (meta or {}).get("forecast_mode")
    is_real_forecast_mode = bool(forecast_mode and forecast_mode != "demo_synthetic")

    forecast_stats = (
        _compute_forecast_daily_averages(forecasts, set(eval_by_product.keys()))
        if is_real_forecast_mode
        else {}
    )

    recommendations: list[dict] = []
    seen_keys: set[tuple[str, str]] = set()
    data_limitations: list[str] = []

    def add_rec(
        *,
        issue_key: str,
        product: str | None,
        priority: str,
        category: str,
        title: str,
        explanation: str,
        supporting_data: dict,
        action: str,
        reasoning: str,
        missing_data_limitations: list[str] | None = None,
    ) -> None:
        dedupe_key = (issue_key, product or "__ALL__")
        if dedupe_key in seen_keys:
            return
        seen_keys.add(dedupe_key)

        safe_product_slug = (product or "all").lower().replace(" ", "-")
        recommendations.append({
            "id": f"{issue_key}-{safe_product_slug}",
            "title": title,
            "product": product,
            "priority": priority,
            "category": category,
            "issue_key": issue_key,
            "explanation": explanation,
            "supporting_data": supporting_data,
            "action": action,
            "reasoning": reasoning,
            "missing_data_limitations": missing_data_limitations or [],
        })

    if not an_summary or not an_products:
        msg = "No actual uploaded sales records are available to generate personalized recommendations."
        data_limitations.append(msg)
        add_rec(
            issue_key="no_data",
            product=None,
            priority="MEDIUM",
            category=CATEGORY_ALERTS,
            title="Upload sales data to unlock recommendations",
            explanation=msg,
            supporting_data={"total_rows": 0},
            action="Upload a valid sales CSV containing Date, Product, Units_Sold, and Unit_Price.",
            reasoning="Personalized recommendations require actual historical sales evidence and never invent business metrics.",
            missing_data_limitations=["Actual sales records"],
        )
        return _finalize_payload(meta, recommendations, data_limitations, assumptions, an_summary, inv_summary, forecast_mode)

    has_stock_data = bool(inv_summary.get("has_stock_column"))
    has_cost_data = bool((analytics.get("cost_profit_coverage") or {}).get("rows_with_cost", 0) > 0)

    # A. Inventory, Stockout Risk & Reorder Recommendations (deduplicated per product!)
    for product_name in sorted(an_products.keys()):
        inv_item = inv_products.get(product_name)
        an_item = an_products[product_name]
        fc_stat = forecast_stats.get(product_name)
        eval_item = eval_by_product.get(product_name)

        if not inv_item:
            continue

        stock = inv_item.get("stock_on_hand")
        reorder_level = inv_item.get("reorder_level")
        lead_time = inv_item.get("lead_time_days")
        avg_daily = inv_item.get("avg_daily_units_sold") or 0.0
        days_remaining = inv_item.get("days_of_stock_remaining")
        status = inv_item.get("stock_status")
        risk = inv_item.get("stockout_risk")
        suggested_qty = inv_item.get("suggested_reorder_qty")
        missing_for_qty = inv_item.get("missing_for_reorder_qty") or []
        overstock = bool(inv_item.get("overstock_warning"))

        supporting = {
            "stock_on_hand": stock,
            "stock_as_of_date": inv_item.get("stock_as_of_date"),
            "reorder_level": reorder_level,
            "lead_time_days": lead_time,
            "actual_avg_daily_units": avg_daily,
            "days_of_stock_remaining": days_remaining,
            "suggested_reorder_qty": suggested_qty,
        }
        if fc_stat:
            supporting["forecast_7day_demand"] = fc_stat["forecast_total_units"]
            supporting["forecast_avg_daily_units"] = fc_stat["forecast_avg_daily_units"]

        limitations: list[str] = list(missing_for_qty)

        if status == "Out of Stock":
            priority = "CRITICAL" if avg_daily > 0 else "HIGH"
            explanation = (
                f"{product_name} has 0 units on hand (latest snapshot"
                + (f" as of {inv_item['stock_as_of_date']}" if inv_item.get("stock_as_of_date") else "")
                + f"), with actual historical demand averaging {avg_daily:.2f} units/day."
            )
            reasoning = inv_item.get("calculation_explanation") or inv_item.get("status_reason")
            action = (
                f"Verify physical inventory immediately and consider ordering approximately {suggested_qty} units "
                "after confirming supplier availability and pricing."
                if suggested_qty is not None
                else f"Verify physical inventory for {product_name} immediately and provide missing data ({', '.join(missing_for_qty)}) before setting an exact order quantity."
            )
            add_rec(
                issue_key="stock_replenishment",
                product=product_name,
                priority=priority,
                category=CATEGORY_INVENTORY,
                title="Urgent restock needed — Out of Stock",
                explanation=explanation,
                supporting_data=supporting,
                action=action,
                reasoning=reasoning,
                missing_data_limitations=limitations,
            )
        elif (
            days_remaining is not None
            and lead_time is not None
            and lead_time > 0
            and days_remaining < lead_time
        ):
            # May run out before replenishment arrives!
            explanation = (
                f"{product_name} has {stock} units on hand (est. {days_remaining} days of cover at "
                f"{avg_daily:.2f} actual units/day), which is shorter than the {lead_time}-day supplier lead time. "
                "This indicates potential stockout risk before a new order could arrive."
            )
            reasoning = inv_item.get("calculation_explanation") or (
                f"Estimated days remaining ({days_remaining}d) < Lead_Time_Days ({lead_time}d)."
            )
            action = (
                f"Review replenishment immediately; estimated order quantity is {suggested_qty} units "
                "(including the 25% safety-stock assumption)."
                if suggested_qty is not None
                else f"Review replenishment immediately for {product_name} and confirm supplier lead time."
            )
            add_rec(
                issue_key="stock_replenishment",
                product=product_name,
                priority="CRITICAL",
                category=CATEGORY_INVENTORY,
                title="Potential stockout risk before replenishment",
                explanation=explanation,
                supporting_data=supporting,
                action=action,
                reasoning=reasoning,
                missing_data_limitations=limitations,
            )
        elif status == "Low Stock":
            explanation = (
                f"{product_name} stock ({stock} units) is at or below its Reorder_Level ({reorder_level} units)."
                + (
                    f" At {avg_daily:.2f} actual units/day, current stock covers roughly {days_remaining} days."
                    if days_remaining is not None
                    else ""
                )
            )
            reasoning = inv_item.get("calculation_explanation") or inv_item.get("status_reason")
            action = (
                f"Plan a reorder of approximately {suggested_qty} units after confirming stock on hand and supplier capacity."
                if suggested_qty is not None
                else f"Review restocking for {product_name}. Provide {', '.join(missing_for_qty)} to calculate a suggested order quantity."
            )
            add_rec(
                issue_key="stock_replenishment",
                product=product_name,
                priority="HIGH",
                category=CATEGORY_REORDER,
                title="Low stock — reorder review recommended",
                explanation=explanation,
                supporting_data=supporting,
                action=action,
                reasoning=reasoning,
                missing_data_limitations=limitations,
            )
        elif status == "Healthy Stock" and fc_stat and avg_daily > 0:
            pct_diff = ((fc_stat["forecast_avg_daily_units"] - avg_daily) / avg_daily) * 100.0
            if pct_diff >= DEMAND_CHANGE_MEDIUM_PCT:
                fc_limitations: list[str] = []
                if eval_item and eval_item.get("confidence_label") == "limited_evidence":
                    fc_limitations.append("Forecast evaluation has limited test history (not guaranteed).")
                add_rec(
                    issue_key="healthy_rising",
                    product=product_name,
                    priority="MEDIUM",
                    category=CATEGORY_DEMAND,
                    title="Healthy stock, but predicted demand is rising",
                    explanation=(
                        f"{product_name} currently has Healthy Stock ({stock} units vs. reorder level {reorder_level}), "
                        f"while the forecast averages {fc_stat['forecast_avg_daily_units']:.2f} predicted units/day "
                        f"compared with {avg_daily:.2f} actual historical units/day (+{pct_diff:.1f}%)."
                    ),
                    supporting_data=supporting,
                    action=f"Keep stock monitored and verify supplier timing so replenishment stays ahead if actual sales follow the upward forecast.",
                    reasoning=(
                        f"Predicted daily avg ({fc_stat['forecast_avg_daily_units']:.2f}) exceeds actual daily avg "
                        f"({avg_daily:.2f}) by {pct_diff:.1f}%, using model '{eval_item.get('selected_model') if eval_item else 'data-aware'}'."
                    ),
                    missing_data_limitations=fc_limitations,
                )
        elif overstock:
            add_rec(
                issue_key="overstock",
                product=product_name,
                priority="LOW",
                category=CATEGORY_INVENTORY,
                title="Possible overstock — pause extra purchasing",
                explanation=inv_item.get("overstock_reason") or f"{product_name} shows high stock coverage.",
                supporting_data=supporting,
                action=f"Pause additional purchase orders for {product_name} until current stock moves closer to normal coverage.",
                reasoning="Triggered by Phase 5 overstock heuristic (>= 60 days & >= 6x lead time, or >= 4x Reorder_Level).",
                missing_data_limitations=[],
            )

        # B. Standalone Demand Trend Insights (skip duplicate if healthy_rising already fired)
        if fc_stat and avg_daily > 0 and ("healthy_rising", product_name) not in seen_keys:
            pct_diff = ((fc_stat["forecast_avg_daily_units"] - avg_daily) / avg_daily) * 100.0
            fc_limitations = []
            if eval_item and eval_item.get("confidence_label") == "limited_evidence":
                fc_limitations.append("Model evaluation covers limited test days; treat forecast as an estimate.")
            if eval_item and eval_item.get("missing_dates_count", 0) > 0:
                fc_limitations.append(
                    f"{eval_item['missing_dates_count']} missing calendar date(s) in history ({eval_item.get('missing_date_policy')})."
                )

            trend_support = {
                "actual_avg_daily_units": avg_daily,
                "forecast_avg_daily_units": fc_stat["forecast_avg_daily_units"],
                "forecast_7day_demand": fc_stat["forecast_total_units"],
                "change_vs_actual_pct": _round_num(pct_diff, 1),
                "selected_model": eval_item.get("selected_model") if eval_item else None,
            }

            if pct_diff >= DEMAND_CHANGE_MEDIUM_PCT:
                trend_priority = "HIGH" if pct_diff >= DEMAND_CHANGE_HIGH_PCT else "MEDIUM"
                add_rec(
                    issue_key="demand_shift",
                    product=product_name,
                    priority=trend_priority,
                    category=CATEGORY_DEMAND,
                    title="Significant predicted demand increase",
                    explanation=(
                        f"Predicted demand for {product_name} averages {fc_stat['forecast_avg_daily_units']:.2f} units/day "
                        f"over the next {fc_stat['forecast_days']} days — {pct_diff:.1f}% above the actual historical "
                        f"average of {avg_daily:.2f} units/day."
                    ),
                    supporting_data=trend_support,
                    action=f"Watch actual daily sales closely for {product_name} and verify replenishment readiness.",
                    reasoning=(
                        "Compares actual recorded daily average against non-synthetic forecasted daily average "
                        f"(threshold >= +{int(DEMAND_CHANGE_MEDIUM_PCT)}%)."
                    ),
                    missing_data_limitations=fc_limitations,
                )
            elif pct_diff <= -DEMAND_CHANGE_MEDIUM_PCT:
                add_rec(
                    issue_key="demand_shift",
                    product=product_name,
                    priority="MEDIUM",
                    category=CATEGORY_DEMAND,
                    title="Predicted demand is declining",
                    explanation=(
                        f"Predicted demand for {product_name} averages {fc_stat['forecast_avg_daily_units']:.2f} units/day "
                        f"over the next {fc_stat['forecast_days']} days — {abs(pct_diff):.1f}% below the actual historical "
                        f"average of {avg_daily:.2f} units/day."
                    ),
                    supporting_data=trend_support,
                    action=f"Review upcoming purchasing plans for {product_name} and avoid over-ordering until actual demand stabilizes.",
                    reasoning=(
                        "Compares actual recorded daily average against non-synthetic forecasted daily average "
                        f"(threshold <= -{int(DEMAND_CHANGE_MEDIUM_PCT)}%)."
                    ),
                    missing_data_limitations=fc_limitations,
                )

        # C. Negative gross profit check (ONLY when valid Cost_Price exists!)
        if an_item.get("gross_profit") is not None and an_item["gross_profit"] < 0:
            add_rec(
                issue_key="negative_profit",
                product=product_name,
                priority="HIGH",
                category=CATEGORY_PERFORMANCE,
                title="Negative gross profit detected on costed rows",
                explanation=(
                    f"{product_name} shows gross profit of {an_item['gross_profit']} across the "
                    f"{an_item.get('rows_with_cost', 0)} row(s) containing valid Cost_Price."
                ),
                supporting_data={
                    "actual_revenue": an_item.get("revenue"),
                    "total_cost": an_item.get("total_cost"),
                    "gross_profit": an_item.get("gross_profit"),
                    "gross_margin_pct": an_item.get("gross_margin_pct"),
                },
                action=f"Review selling price and unit cost records for {product_name} to confirm pricing accuracy.",
                reasoning="Calculated strictly from uploaded Unit_Price and valid Cost_Price values.",
                missing_data_limitations=(
                    ["Partial Cost_Price coverage"]
                    if an_item.get("rows_with_cost", 0) < an_item.get("rows", 0)
                    else []
                ),
            )

    # D. Product Performance (actual sales only)
    best_rev = (analytics.get("best_performers") or {}).get("by_revenue")
    if best_rev and len(an_products) >= 2 and (best_rev.get("revenue_share_pct") or 0) >= HIGH_REVENUE_SHARE_PCT:
        add_rec(
            issue_key="top_revenue_concentration",
            product=best_rev["product"],
            priority="MEDIUM",
            category=CATEGORY_PERFORMANCE,
            title="High revenue contribution from top product",
            explanation=(
                f"{best_rev['product']} generated {best_rev['revenue_share_pct']}% of total actual sales revenue "
                f"({best_rev['revenue']} across {best_rev['units_sold']} units sold)."
            ),
            supporting_data={
                "actual_revenue": best_rev["revenue"],
                "actual_units_sold": best_rev["units_sold"],
                "revenue_share_pct": best_rev["revenue_share_pct"],
            },
            action=f"Protect availability and monitor sales trends closely for {best_rev['product']} because shifts in this product strongly impact overall revenue.",
            reasoning=f"Triggered because top product contributes >= {int(HIGH_REVENUE_SHARE_PCT)}% of total uploaded revenue.",
            missing_data_limitations=[],
        )

    low_rev = (analytics.get("lowest_performers") or {}).get("by_revenue")
    if low_rev and len(an_products) >= 3 and (low_rev.get("revenue_share_pct") or 0) < LOW_REVENUE_SHARE_PCT:
        low_limitations = (
            []
            if low_rev.get("gross_profit") is not None
            else ["Cost_Price unavailable — this product is NOT labeled unprofitable."]
        )
        add_rec(
            issue_key="low_revenue_share",
            product=low_rev["product"],
            priority="LOW",
            category=CATEGORY_PERFORMANCE,
            title="Lowest revenue contributor — review performance",
            explanation=(
                f"{low_rev['product']} accounts for {low_rev['revenue_share_pct']}% of total actual revenue "
                f"({low_rev['revenue']} from {low_rev['units_sold']} units sold)."
                + (
                    " Without Cost_Price data, profitability cannot be determined."
                    if low_rev.get("gross_profit") is None
                    else f" Valid cost rows show gross profit of {low_rev['gross_profit']}."
                )
            ),
            supporting_data={
                "actual_revenue": low_rev["revenue"],
                "actual_units_sold": low_rev["units_sold"],
                "revenue_share_pct": low_rev["revenue_share_pct"],
                "gross_profit": low_rev.get("gross_profit"),
            },
            action=f"Review visibility, pricing, or demand for {low_rev['product']} before committing additional inventory.",
            reasoning=f"Triggered because product revenue share is below {int(LOW_REVENUE_SHARE_PCT)}% in a multi-product dataset.",
            missing_data_limitations=low_limitations,
        )

    # E. Business Alerts & Data-Quality Limitations (explicit, never misleading!)
    if not has_stock_data:
        msg = "Inventory and stockout risk recommendations are unavailable because Stock_On_Hand data is missing."
        data_limitations.append(msg)
        add_rec(
            issue_key="missing_stock_column",
            product=None,
            priority="MEDIUM",
            category=CATEGORY_ALERTS,
            title="Inventory data missing — stockout checks unavailable",
            explanation=msg,
            supporting_data={"products_with_known_stock": 0, "total_products": len(an_products)},
            action="Add optional Stock_On_Hand, Reorder_Level, and Lead_Time_Days columns to unlock stockout risk and reorder quantity guidance.",
            reasoning="Missing stock is never treated as zero.",
            missing_data_limitations=["Stock_On_Hand", "Reorder_Level", "Lead_Time_Days"],
        )
    else:
        missing_opt: list[str] = []
        if not inv_summary.get("has_reorder_level_column"):
            missing_opt.append("Reorder_Level")
        if not inv_summary.get("has_lead_time_column"):
            missing_opt.append("Lead_Time_Days")
        if missing_opt:
            msg = f"Optional inventory field(s) missing: {', '.join(missing_opt)}."
            data_limitations.append(msg)
            add_rec(
                issue_key="missing_inventory_helpers",
                product=None,
                priority="LOW",
                category=CATEGORY_ALERTS,
                title="Incomplete inventory thresholds for reorder math",
                explanation=(
                    f"Stock counts are available, but {', '.join(missing_opt)} "
                    f"{'is' if len(missing_opt) == 1 else 'are'} absent. "
                    "Reorder thresholds and supplier lead times are never invented."
                ),
                supporting_data={"missing_columns": missing_opt},
                action=f"Include {', '.join(missing_opt)} in future CSV uploads to enable complete stock status classification and order quantity estimates.",
                reasoning="Prevents inventing business parameters that were not uploaded.",
                missing_data_limitations=missing_opt,
            )

    if not has_cost_data:
        msg = "Cost_Price is missing, so product profitability and gross margin cannot be evaluated."
        data_limitations.append(msg)
        add_rec(
            issue_key="missing_cost_data",
            product=None,
            priority="LOW",
            category=CATEGORY_ALERTS,
            title="Profitability unavailable — Cost_Price not provided",
            explanation=msg,
            supporting_data={"rows_with_cost": 0, "total_rows": an_summary.get("total_rows", 0)},
            action="Add an optional Cost_Price column if you want MarketMind AI to compute cost, gross profit, and margin alerts.",
            reasoning="No product is ever labeled unprofitable without valid Cost_Price data.",
            missing_data_limitations=["Cost_Price"],
        )

    insufficient_products = [
        e["product"] for e in eval_by_product.values() if e.get("status") == "insufficient_history"
    ]
    if insufficient_products:
        msg = (
            f"{len(insufficient_products)} product(s) lacked sufficient historical data for forecasting: "
            f"{', '.join(insufficient_products)}."
        )
        data_limitations.append(msg)
        add_rec(
            issue_key="insufficient_forecast_history",
            product=None if len(insufficient_products) > 1 else insufficient_products[0],
            priority="MEDIUM",
            category=CATEGORY_ALERTS,
            title="Forecast-based alerts skipped for insufficient history",
            explanation=(
                f"{msg} Synthetic demo predictions are never used as personalized business recommendations."
            ),
            supporting_data={
                "insufficient_products": insufficient_products,
                "min_observations_required": (forecast_summary or {}).get("min_observations_required", 28),
            },
            action="Upload at least 28 historical daily observations per product (60+ recommended for stronger evaluation) to unlock demand-trend comparisons.",
            reasoning="Respects Phase 4 chronological training sufficiency rules.",
            missing_data_limitations=["28+ historical observations per product"],
        )
    elif is_real_forecast_mode and forecast_mode == "baseline_preferred":
        add_rec(
            issue_key="baseline_selected_notice",
            product=None,
            priority="LOW",
            category=CATEGORY_ALERTS,
            title="Simple baseline outperformed Random Forest on test split",
            explanation=(
                "During chronological evaluation, the 7-observation moving-average baseline matched or beat "
                "Random Forest accuracy, so MarketMind AI selected baseline forecasts for demand-trend checks."
            ),
            supporting_data={"forecast_mode": forecast_mode},
            action="Continue tracking actual sales over time; richer history or features may improve ML performance later.",
            reasoning="Respects Phase 4 model-vs-baseline evaluation results.",
            missing_data_limitations=[],
        )

    return _finalize_payload(
        meta,
        recommendations,
        data_limitations,
        assumptions,
        an_summary,
        inv_summary,
        forecast_mode,
    )


def _finalize_payload(
    meta: dict | None,
    recommendations: list[dict],
    data_limitations: list[str],
    assumptions: list[str],
    an_summary: dict | None,
    inv_summary: dict | None,
    forecast_mode: str | None,
) -> dict:
    recommendations.sort(
        key=lambda r: (
            PRIORITY_ORDER.get(r["priority"], 9),
            r["category"],
            r["product"] or "",
            r["title"],
        )
    )

    counts = {"CRITICAL": 0, "HIGH": 0, "MEDIUM": 0, "LOW": 0}
    category_counts: dict[str, int] = {}
    for rec in recommendations:
        counts[rec["priority"]] = counts.get(rec["priority"], 0) + 1
        cat = rec["category"]
        category_counts[cat] = category_counts.get(cat, 0) + 1

    alerts = [r for r in recommendations if r["priority"] in ("CRITICAL", "HIGH")]

    return {
        "metadata": meta,
        "summary": {
            "total_recommendations": len(recommendations),
            "critical_count": counts["CRITICAL"],
            "high_count": counts["HIGH"],
            "medium_count": counts["MEDIUM"],
            "low_count": counts["LOW"],
            "category_counts": category_counts,
            "forecast_mode": forecast_mode,
            "has_sales_data": bool(an_summary),
            "has_inventory_data": bool((inv_summary or {}).get("has_stock_column")),
        },
        "recommendations": recommendations,
        "alerts": alerts,
        "data_limitations": data_limitations,
        "assumptions": assumptions,
    }


def get_dataset_recommendations(
    dataset_id: str,
    uploads_dir: Path = UPLOADS_DIR,
) -> dict:
    """Build combined Phase 6 recommendations strictly from one saved uploaded dataset."""
    safe_id = _validate_dataset_id(dataset_id)
    bundle = get_dataset_bundle(safe_id, uploads_dir=uploads_dir)
    meta = bundle.get("metadata") or {}
    stored_filename = meta.get("stored_filename")
    if not stored_filename:
        raise FileNotFoundError(f"Stored CSV file for dataset '{safe_id}' is missing.")

    csv_path = resolve_safe_upload_path(uploads_dir, stored_filename)
    if not csv_path.exists():
        raise FileNotFoundError(f"Stored CSV file for dataset '{safe_id}' is missing.")

    clean_df, _ = _parse_and_validate_with_details(
        file_bytes=csv_path.read_bytes(),
        filename=meta.get("original_filename") or csv_path.name,
        strict_min_records=False,
    )

    forecasts = bundle.get("forecasts") or []
    forecast_summary = bundle.get("forecast_summary")

    analytics = compute_sales_analytics(clean_df, metadata=meta)
    inventory = compute_inventory_intelligence(clean_df, forecasts=forecasts, metadata=meta)

    return generate_advanced_recommendations(
        analytics=analytics,
        inventory=inventory,
        forecast_summary=forecast_summary,
        forecasts=forecasts,
        metadata=meta,
    )


def get_latest_uploaded_recommendations(uploads_dir: Path = UPLOADS_DIR) -> dict:
    """Build combined Phase 6 recommendations for the latest uploaded dataset."""
    latest = load_latest_uploaded_forecast(uploads_dir=uploads_dir)
    meta = latest.get("metadata") or {}
    dataset_id = meta.get("dataset_id")
    if dataset_id:
        return get_dataset_recommendations(dataset_id, uploads_dir=uploads_dir)

    # Legacy fallback when latest_upload_meta.json predates dataset_id.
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
    forecasts = latest.get("forecasts") or []
    forecast_summary = latest.get("forecast_summary")

    analytics = compute_sales_analytics(clean_df, metadata=meta)
    inventory = compute_inventory_intelligence(clean_df, forecasts=forecasts, metadata=meta)

    return generate_advanced_recommendations(
        analytics=analytics,
        inventory=inventory,
        forecast_summary=forecast_summary,
        forecasts=forecasts,
        metadata=meta,
    )
