from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error

FEATURE_COLUMNS = [
    "DayOfWeek",
    "Month",
    "IsWeekend",
    "Lag_1",
    "Lag_7",
    "Rolling_Mean_7",
]

MIN_OBSERVATIONS_PER_PRODUCT = 28
MIN_SUPERVISED_ROWS = 21
MIN_TEST_ROWS = 5
RECOMMENDED_FULL_HISTORY_DAYS = 60
RECOMMENDED_TEST_ROWS = 10
FORECAST_DAYS = 7


def _round2(value: float | None) -> float | None:
    if value is None or not np.isfinite(value):
        return None
    return round(float(value), 2)


def _prepare_product_series(
    product_df: pd.DataFrame,
    fill_missing_dates: bool = False,
) -> tuple[pd.DataFrame, dict]:
    """Sort one product chronologically and report (or explicitly fill) missing calendar dates."""
    sorted_df = product_df[["Date", "Units_Sold"]].copy()
    sorted_df["Date"] = pd.to_datetime(sorted_df["Date"], errors="coerce").dt.normalize()
    sorted_df["Units_Sold"] = pd.to_numeric(sorted_df["Units_Sold"], errors="coerce")
    sorted_df = sorted_df.dropna().sort_values("Date", kind="mergesort").reset_index(drop=True)

    if len(sorted_df) == 0:
        return sorted_df, {
            "recorded_days": 0,
            "calendar_span_days": 0,
            "missing_dates_count": 0,
            "missing_dates_sample": [],
            "missing_date_policy": "filled_as_zero" if fill_missing_dates else "recorded_dates_only",
        }

    start_date = sorted_df["Date"].min()
    end_date = sorted_df["Date"].max()
    full_range = pd.date_range(start=start_date, end=end_date, freq="D")
    existing_dates = set(sorted_df["Date"])
    missing_dates = [d.strftime("%Y-%m-%d") for d in full_range if d not in existing_dates]

    if fill_missing_dates and missing_dates:
        reindexed = (
            sorted_df.set_index("Date")
            .reindex(full_range)
            .rename_axis("Date")
            .reset_index()
        )
        reindexed["Units_Sold"] = reindexed["Units_Sold"].fillna(0.0)
        series_df = reindexed
        policy = "filled_as_zero"
    else:
        series_df = sorted_df
        policy = "recorded_dates_only"

    return series_df, {
        "recorded_days": int(len(sorted_df)),
        "calendar_span_days": int(len(full_range)),
        "missing_dates_count": int(len(missing_dates)),
        "missing_dates_sample": missing_dates[:5],
        "missing_date_policy": policy,
    }


def _build_supervised_features(series_df: pd.DataFrame) -> pd.DataFrame:
    """Create strictly leak-free lag and rolling features using only past observations."""
    work = series_df.sort_values("Date", kind="mergesort").copy()
    work["DayOfWeek"] = work["Date"].dt.day_of_week
    work["Month"] = work["Date"].dt.month
    work["IsWeekend"] = (work["DayOfWeek"] >= 5).astype(int)

    # Shift(1) guarantees row t only sees values strictly before date t.
    work["Lag_1"] = work["Units_Sold"].shift(1)
    work["Lag_7"] = work["Units_Sold"].shift(7)
    work["Rolling_Mean_7"] = work["Units_Sold"].shift(1).rolling(7).mean()

    return work.dropna(subset=FEATURE_COLUMNS).reset_index(drop=True)


def _forecast_future_rf(
    model: RandomForestRegressor,
    history_values: list[float],
    last_date: pd.Timestamp,
    product: str,
    forecast_days: int,
) -> list[dict]:
    """Iteratively forecast the next N calendar days with a trained Random Forest."""
    history = [float(v) for v in history_values]
    future_dates = pd.date_range(
        start=last_date + pd.Timedelta(days=1),
        periods=forecast_days,
        freq="D",
    )

    rows: list[dict] = []
    for date in future_dates:
        day_of_week = date.day_of_week
        features_row = pd.DataFrame([{
            "DayOfWeek": day_of_week,
            "Month": date.month,
            "IsWeekend": int(day_of_week >= 5),
            "Lag_1": history[-1],
            "Lag_7": history[-7],
            "Rolling_Mean_7": sum(history[-7:]) / 7.0,
        }])

        prediction = max(0.0, float(model.predict(features_row)[0]))
        rows.append({
            "Date": date.strftime("%Y-%m-%d"),
            "Product": product,
            "Predicted_Units": round(prediction, 2),
        })
        history.append(prediction)

    return rows


def _forecast_future_baseline(
    history_values: list[float],
    last_date: pd.Timestamp,
    product: str,
    forecast_days: int,
) -> list[dict]:
    """Iteratively forecast the next N calendar days using a 7-observation moving average."""
    history = [float(v) for v in history_values]
    future_dates = pd.date_range(
        start=last_date + pd.Timedelta(days=1),
        periods=forecast_days,
        freq="D",
    )

    rows: list[dict] = []
    for date in future_dates:
        prediction = max(0.0, float(sum(history[-7:]) / 7.0))
        rows.append({
            "Date": date.strftime("%Y-%m-%d"),
            "Product": product,
            "Predicted_Units": round(prediction, 2),
        })
        history.append(prediction)

    return rows


def run_data_aware_forecast(
    df: pd.DataFrame,
    fill_missing_dates: bool = False,
    forecast_days: int = FORECAST_DAYS,
    dataset_id: str | None = None,
    models_dir: Path | None = None,
) -> dict:
    """
    Train and evaluate a separate per-product model on uploaded historical sales.

    - Uses chronological train/test splitting (never random).
    - Compares Random Forest against a 7-observation moving-average baseline using MAE and RMSE.
    - Refuses to substitute synthetic demo predictions when history is insufficient.
    - Never silently fills missing calendar dates with zero sales unless explicitly requested.
    """
    sorted_all = df.sort_values(["Product", "Date"], kind="mergesort").copy()
    products = sorted(sorted_all["Product"].astype(str).unique().tolist())

    all_forecasts: list[dict] = []
    product_evaluations: list[dict] = []
    trained_models: dict[str, object] = {}

    products_rf_count = 0
    products_baseline_count = 0
    products_insufficient_count = 0

    for product in products:
        product_raw = sorted_all[sorted_all["Product"] == product]
        series_df, date_info = _prepare_product_series(
            product_raw,
            fill_missing_dates=fill_missing_dates,
        )

        limitations: list[str] = []
        if date_info["missing_dates_count"] > 0:
            if fill_missing_dates:
                limitations.append(
                    f"{date_info['missing_dates_count']} missing calendar date(s) were explicitly "
                    "filled with 0 units sold. Confirm these were genuine zero-sales days and not unrecorded data."
                )
            else:
                limitations.append(
                    f"{date_info['missing_dates_count']} calendar date(s) are missing between "
                    f"{series_df['Date'].min().strftime('%Y-%m-%d')} and {series_df['Date'].max().strftime('%Y-%m-%d')}. "
                    "Missing dates were NOT automatically filled with zero sales; lags use previous recorded rows."
                )

        effective_rows = len(series_df)
        supervised = _build_supervised_features(series_df) if effective_rows >= 8 else pd.DataFrame()

        # Sufficiency check — never substitute synthetic demo model for real business data.
        if effective_rows < MIN_OBSERVATIONS_PER_PRODUCT or len(supervised) < MIN_SUPERVISED_ROWS:
            products_insufficient_count += 1
            needed = max(0, MIN_OBSERVATIONS_PER_PRODUCT - effective_rows)
            reason = (
                f"Only {effective_rows} observation(s) available"
                + (" (after missing-date filling)" if fill_missing_dates and date_info["missing_dates_count"] > 0 else "")
                + f". Training and chronologically evaluating a product-specific model requires at least "
                f"{MIN_OBSERVATIONS_PER_PRODUCT} observations ({needed} more needed). "
                "Synthetic demo predictions are intentionally NOT shown as personalized business forecasts."
            )
            product_evaluations.append({
                "product": product,
                "status": "insufficient_history",
                "selected_model": None,
                "observations_used": int(effective_rows),
                "recorded_days": date_info["recorded_days"],
                "calendar_span_days": date_info["calendar_span_days"],
                "missing_dates_count": date_info["missing_dates_count"],
                "missing_dates_sample": date_info["missing_dates_sample"],
                "missing_date_policy": date_info["missing_date_policy"],
                "train_rows": 0,
                "test_rows": 0,
                "train_date_range": None,
                "test_date_range": None,
                "rf_mae": None,
                "rf_rmse": None,
                "baseline_mae": None,
                "baseline_rmse": None,
                "beats_baseline": None,
                "evaluation_verdict": "insufficient_history",
                "confidence_label": "insufficient_data",
                "reason": reason,
                "limitations": limitations,
            })
            continue

        # Chronological split (strictly oldest -> newest, NEVER shuffled).
        test_rows = max(MIN_TEST_ROWS, int(round(len(supervised) * 0.2)))
        test_rows = min(test_rows, len(supervised) - 10)
        split_idx = len(supervised) - test_rows

        train_df = supervised.iloc[:split_idx]
        test_df = supervised.iloc[split_idx:]

        X_train = train_df[FEATURE_COLUMNS]
        y_train = train_df["Units_Sold"].astype(float)
        X_test = test_df[FEATURE_COLUMNS]
        y_test = test_df["Units_Sold"].astype(float)

        # Evaluate Random Forest on held-out chronological test window.
        eval_rf = RandomForestRegressor(
            n_estimators=100,
            max_depth=8,
            min_samples_leaf=2,
            random_state=42,
        )
        eval_rf.fit(X_train, y_train)
        rf_preds = np.clip(eval_rf.predict(X_test), 0.0, None)
        rf_mae = float(mean_absolute_error(y_test, rf_preds))
        rf_rmse = float(np.sqrt(mean_squared_error(y_test, rf_preds)))

        # Evaluate simple leak-free baseline (7-observation moving average ending at t-1).
        baseline_preds = np.clip(test_df["Rolling_Mean_7"].astype(float).values, 0.0, None)
        baseline_mae = float(mean_absolute_error(y_test, baseline_preds))
        baseline_rmse = float(np.sqrt(mean_squared_error(y_test, baseline_preds)))

        rf_beats_baseline = rf_mae < baseline_mae
        history_values = series_df["Units_Sold"].astype(float).tolist()
        last_date = series_df["Date"].max()

        if rf_beats_baseline:
            # Refit on all available supervised rows for forecasting future dates.
            final_rf = RandomForestRegressor(
                n_estimators=100,
                max_depth=8,
                min_samples_leaf=2,
                random_state=42,
            )
            final_rf.fit(supervised[FEATURE_COLUMNS], supervised["Units_Sold"].astype(float))
            trained_models[product] = final_rf
            product_forecasts = _forecast_future_rf(
                final_rf, history_values, last_date, product, forecast_days
            )
            selected_model = "random_forest"
            status = "business_trained"
            verdict = "rf_outperformed_baseline"
            products_rf_count += 1
        else:
            # Be honest: if the simple baseline tied or beat RF, prefer the baseline.
            product_forecasts = _forecast_future_baseline(
                history_values, last_date, product, forecast_days
            )
            selected_model = "moving_average_7_baseline"
            status = "baseline_preferred"
            verdict = (
                "tied_with_baseline"
                if abs(rf_mae - baseline_mae) < 1e-9
                else "baseline_outperformed_rf"
            )
            products_baseline_count += 1
            limitations.append(
                "The simple 7-observation moving-average baseline matched or beat the Random Forest "
                "on the chronological test split, so the baseline forecast is used instead."
            )

        # Never label a model 'reliable' purely because it cleared the 28-day minimum.
        if effective_rows < RECOMMENDED_FULL_HISTORY_DAYS or test_rows < RECOMMENDED_TEST_ROWS:
            confidence_label = "limited_evidence"
            limitations.append(
                f"Evaluation covers only {test_rows} held-out test day(s) from {effective_rows} observations. "
                f"Having {MIN_OBSERVATIONS_PER_PRODUCT}+ days enables training, but does NOT guarantee accuracy."
            )
        elif not rf_beats_baseline:
            confidence_label = "baseline_preferred"
        else:
            confidence_label = "evaluated_vs_baseline"
            limitations.append(
                "Future demand can still shift due to promotions, holidays, pricing, or supply changes "
                "not present in historical sales data."
            )

        all_forecasts.extend(product_forecasts)

        product_evaluations.append({
            "product": product,
            "status": status,
            "selected_model": selected_model,
            "observations_used": int(effective_rows),
            "recorded_days": date_info["recorded_days"],
            "calendar_span_days": date_info["calendar_span_days"],
            "missing_dates_count": date_info["missing_dates_count"],
            "missing_dates_sample": date_info["missing_dates_sample"],
            "missing_date_policy": date_info["missing_date_policy"],
            "train_rows": int(len(train_df)),
            "test_rows": int(len(test_df)),
            "train_date_range": {
                "start": train_df["Date"].min().strftime("%Y-%m-%d"),
                "end": train_df["Date"].max().strftime("%Y-%m-%d"),
            },
            "test_date_range": {
                "start": test_df["Date"].min().strftime("%Y-%m-%d"),
                "end": test_df["Date"].max().strftime("%Y-%m-%d"),
            },
            "rf_mae": _round2(rf_mae),
            "rf_rmse": _round2(rf_rmse),
            "baseline_mae": _round2(baseline_mae),
            "baseline_rmse": _round2(baseline_rmse),
            "beats_baseline": bool(rf_beats_baseline),
            "evaluation_verdict": verdict,
            "confidence_label": confidence_label,
            "reason": (
                f"Trained on {len(train_df)} rows and tested chronologically on {len(test_df)} rows: "
                f"Random Forest MAE {_round2(rf_mae)} vs. Baseline MAE {_round2(baseline_mae)}."
            ),
            "limitations": limitations,
        })

    # Save business-specific trained models separately (never touch marketmind_model.joblib).
    saved_model_filename = None
    if trained_models and models_dir is not None and dataset_id:
        models_dir.mkdir(parents=True, exist_ok=True)
        saved_model_filename = f"{dataset_id}_models.joblib"
        joblib.dump(
            {
                "dataset_id": dataset_id,
                "feature_columns": FEATURE_COLUMNS,
                "models": trained_models,
            },
            models_dir / saved_model_filename,
        )

    forecast_df = (
        pd.DataFrame(all_forecasts)
        if all_forecasts
        else pd.DataFrame(columns=["Date", "Product", "Predicted_Units"])
    )

    if products_rf_count == 0 and products_baseline_count == 0:
        forecast_mode = "insufficient_history"
    elif products_insufficient_count > 0:
        forecast_mode = "mixed"
    elif products_rf_count > 0 and products_baseline_count == 0:
        forecast_mode = "business_trained"
    elif products_baseline_count > 0 and products_rf_count == 0:
        forecast_mode = "baseline_preferred"
    else:
        forecast_mode = "business_trained_mixed_models"

    return {
        "forecast_df": forecast_df,
        "forecast_summary": {
            "forecast_mode": forecast_mode,
            "model_source": "business_data_aware_pipeline",
            "baseline_name": "7-observation moving average (lagged, leak-free)",
            "min_observations_required": MIN_OBSERVATIONS_PER_PRODUCT,
            "fill_missing_dates": bool(fill_missing_dates),
            "missing_date_policy": "filled_as_zero" if fill_missing_dates else "recorded_dates_only",
            "saved_model_filename": saved_model_filename,
            "products_total": len(products),
            "products_rf_selected": products_rf_count,
            "products_baseline_selected": products_baseline_count,
            "products_insufficient": products_insufficient_count,
            "product_evaluations": product_evaluations,
            "disclaimer": (
                "Forecasts are evaluated chronologically against a simple moving-average baseline. "
                "Passing the minimum history threshold does not guarantee accuracy; predictions are "
                "estimates for planning support only."
            ),
        },
    }
