import csv
from datetime import datetime, timezone
import io
import json
import numbers
from pathlib import Path
import re
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

try:
    from .analytics_service import compute_sales_analytics
    from .inventory_service import compute_inventory_intelligence
    from .recommendation_engine import generate_advanced_recommendations
    from .upload_service import (
        UPLOADS_DIR,
        _parse_and_validate_with_details,
        _validate_dataset_id,
        get_dataset_bundle,
        resolve_safe_upload_path,
    )
except ImportError:
    from analytics_service import compute_sales_analytics
    from inventory_service import compute_inventory_intelligence
    from recommendation_engine import generate_advanced_recommendations
    from upload_service import (
        UPLOADS_DIR,
        _parse_and_validate_with_details,
        _validate_dataset_id,
        get_dataset_bundle,
        resolve_safe_upload_path,
    )


BRAND_NAVY = colors.HexColor("#0F172A")
BRAND_INDIGO = colors.HexColor("#4F46E5")
BRAND_LAVENDER = colors.HexColor("#F6F4FF")
BRAND_LAVENDER_SOFT = colors.HexColor("#FAF9FF")
BRAND_BORDER = colors.HexColor("#E6E4F2")
BRAND_BODY = colors.HexColor("#475569")
BRAND_MUTED = colors.HexColor("#64748B")
COLOR_CRIT = colors.HexColor("#991B1B")
COLOR_HIGH = colors.HexColor("#C2410C")
COLOR_MED = colors.HexColor("#B45309")
COLOR_OK = colors.HexColor("#047857")


class _NumberedCanvas(canvas.Canvas):
    """Two-pass canvas adding crisp 'Page X of Y' footers to every PDF page."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states: list[dict] = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        page_count = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_chrome(page_count)
            super().showPage()
        super().save()

    def _draw_chrome(self, page_count: int):
        page_w, page_h = A4
        self.saveState()
        # Subtle footer line and text
        self.setStrokeColor(BRAND_BORDER)
        self.setLineWidth(0.6)
        self.line(18 * mm, 14 * mm, page_w - 18 * mm, 14 * mm)
        self.setFont("Helvetica", 8)
        self.setFillColor(BRAND_MUTED)
        self.drawString(18 * mm, 9.5 * mm, "MarketMind AI - Business Intelligence Report")
        self.drawRightString(
            page_w - 18 * mm,
            9.5 * mm,
            f"Page {self._pageNumber} of {page_count}",
        )
        # Subtle top accent bar on continuation pages
        if self._pageNumber > 1:
            self.setStrokeColor(BRAND_BORDER)
            self.line(18 * mm, page_h - 12 * mm, page_w - 18 * mm, page_h - 12 * mm)
        self.restoreState()


def _safe_text(value, fallback: str = "-") -> str:
    if value is None or value == "":
        return fallback
    return escape(str(value))


def _safe_export_stem(filename: str | None, dataset_id: str) -> str:
    raw = Path(filename or dataset_id).stem
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", raw).strip("_")
    return (cleaned[:48] or dataset_id)


def _fmt_money(value) -> str:
    if value is None:
        return "Unavailable"
    return f"Rs. {float(value):,.2f}"


def _fmt_num(value) -> str:
    if value is None:
        return "-"
    return f"{float(value):,.2f}".rstrip("0").rstrip(".")


_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _neutralize_csv_formula(text: str) -> str:
    """Prefix formula-like text with an apostrophe so spreadsheets treat it as plain text."""
    if not text:
        return text
    stripped = text.lstrip(" ")
    if text[0] in _FORMULA_PREFIXES or (stripped and stripped[0] in ("=", "+", "-", "@")):
        return f"'{text}"
    return text


def _csv_cell(value) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "Yes" if value else "No"
    # Preserve legitimate numeric values (including negative profit/margin) unprefixed.
    if isinstance(value, numbers.Real):
        return str(value)
    if isinstance(value, list):
        return _neutralize_csv_formula("; ".join(str(x) for x in value))
    if isinstance(value, dict):
        return _neutralize_csv_formula(json.dumps(value, ensure_ascii=False))
    return _neutralize_csv_formula(str(value))


def _rows_to_csv(headers: list[str], rows: list[list[object]]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf, quoting=csv.QUOTE_MINIMAL, lineterminator="\n")
    writer.writerow(headers)
    for row in rows:
        writer.writerow([_csv_cell(cell) for cell in row])
    return buf.getvalue()


def _load_dataset_context(dataset_id: str, uploads_dir: Path = UPLOADS_DIR) -> dict:
    """Load strictly ONE uploaded dataset and run all existing analytical services."""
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
    forecast_summary = bundle.get("forecast_summary") or {}
    analytics = compute_sales_analytics(clean_df, metadata=meta)
    inventory = compute_inventory_intelligence(clean_df, forecasts=forecasts, metadata=meta)
    recommendations = generate_advanced_recommendations(
        analytics=analytics,
        inventory=inventory,
        forecast_summary=forecast_summary,
        forecasts=forecasts,
        metadata=meta,
    )

    return {
        "dataset_id": safe_id,
        "stem": _safe_export_stem(meta.get("original_filename"), safe_id),
        "metadata": meta,
        "forecasts": forecasts,
        "forecast_summary": forecast_summary,
        "analytics": analytics,
        "inventory": inventory,
        "recommendations": recommendations,
    }


def export_sales_csv(dataset_id: str, uploads_dir: Path = UPLOADS_DIR) -> tuple[str, str]:
    ctx = _load_dataset_context(dataset_id, uploads_dir=uploads_dir)
    headers = ["Date", "Units_Sold", "Revenue", "Gross_Profit"]
    rows = [
        [
            item.get("date"),
            item.get("units_sold"),
            item.get("revenue"),
            item.get("gross_profit"),
        ]
        for item in ctx["analytics"].get("daily_trends", [])
    ]
    return _rows_to_csv(headers, rows), f"marketmind_{ctx['stem']}_sales_analytics.csv"


def export_products_csv(dataset_id: str, uploads_dir: Path = UPLOADS_DIR) -> tuple[str, str]:
    ctx = _load_dataset_context(dataset_id, uploads_dir=uploads_dir)
    headers = [
        "Product",
        "Rows",
        "Active_Days",
        "Units_Sold",
        "Revenue",
        "Revenue_Share_Pct",
        "Avg_Selling_Price",
        "Total_Cost",
        "Gross_Profit",
        "Gross_Margin_Pct",
        "Rows_With_Cost",
    ]
    rows = [
        [
            item.get("product"),
            item.get("rows"),
            item.get("active_days"),
            item.get("units_sold"),
            item.get("revenue"),
            item.get("revenue_share_pct"),
            item.get("avg_selling_price"),
            item.get("total_cost"),
            item.get("gross_profit"),
            item.get("gross_margin_pct"),
            item.get("rows_with_cost"),
        ]
        for item in ctx["analytics"].get("products", [])
    ]
    return _rows_to_csv(headers, rows), f"marketmind_{ctx['stem']}_product_performance.csv"


def export_forecast_csv(dataset_id: str, uploads_dir: Path = UPLOADS_DIR) -> tuple[str, str]:
    ctx = _load_dataset_context(dataset_id, uploads_dir=uploads_dir)
    fs = ctx["forecast_summary"]
    forecast_mode = fs.get("forecast_mode") or "unknown"
    eval_by_product = {
        e["product"]: e for e in fs.get("product_evaluations", [])
    }

    headers = [
        "Date",
        "Product",
        "Predicted_Units",
        "Forecast_Mode",
        "Selected_Model",
        "Status",
        "Notes",
    ]
    rows: list[list[object]] = []
    forecasted_products: set[str] = set()

    for item in ctx["forecasts"]:
        prod = str(item.get("Product", ""))
        forecasted_products.add(prod)
        ev = eval_by_product.get(prod, {})
        rows.append([
            item.get("Date"),
            prod,
            item.get("Predicted_Units"),
            forecast_mode,
            ev.get("selected_model") or "",
            ev.get("status") or "",
            "",
        ])

    # Transparently include products whose forecast was skipped for insufficient history.
    for prod, ev in sorted(eval_by_product.items()):
        if prod not in forecasted_products:
            rows.append([
                "",
                prod,
                "",
                forecast_mode,
                ev.get("selected_model") or "",
                ev.get("status") or "insufficient_history",
                ev.get("reason") or "",
            ])

    return _rows_to_csv(headers, rows), f"marketmind_{ctx['stem']}_demand_forecast.csv"


def export_inventory_csv(dataset_id: str, uploads_dir: Path = UPLOADS_DIR) -> tuple[str, str]:
    ctx = _load_dataset_context(dataset_id, uploads_dir=uploads_dir)
    headers = [
        "Product",
        "Stock_On_Hand",
        "Stock_As_Of_Date",
        "Reorder_Level",
        "Lead_Time_Days",
        "Avg_Daily_Units_Sold",
        "Days_Of_Stock_Remaining",
        "Stock_Status",
        "Stockout_Risk",
        "Overstock_Warning",
        "Suggested_Reorder_Qty",
        "Missing_For_Reorder_Qty",
        "Status_Reason",
    ]
    rows = [
        [
            item.get("product"),
            item.get("stock_on_hand"),
            item.get("stock_as_of_date"),
            item.get("reorder_level"),
            item.get("lead_time_days"),
            item.get("avg_daily_units_sold"),
            item.get("days_of_stock_remaining"),
            item.get("stock_status"),
            item.get("stockout_risk"),
            "Unknown" if item.get("stock_on_hand") is None else item.get("overstock_warning"),
            item.get("suggested_reorder_qty"),
            item.get("missing_for_reorder_qty"),
            item.get("status_reason"),
        ]
        for item in ctx["inventory"].get("products", [])
    ]
    return _rows_to_csv(headers, rows), f"marketmind_{ctx['stem']}_inventory_intelligence.csv"


def export_recommendations_csv(dataset_id: str, uploads_dir: Path = UPLOADS_DIR) -> tuple[str, str]:
    ctx = _load_dataset_context(dataset_id, uploads_dir=uploads_dir)
    headers = [
        "Priority",
        "Category",
        "Product",
        "Title",
        "Explanation",
        "Recommended_Action",
        "Reasoning",
        "Missing_Data_Limitations",
        "Supporting_Data",
    ]
    rows = [
        [
            rec.get("priority"),
            rec.get("category"),
            rec.get("product") or "All Products",
            rec.get("title"),
            rec.get("explanation"),
            rec.get("action"),
            rec.get("reasoning"),
            rec.get("missing_data_limitations"),
            rec.get("supporting_data"),
        ]
        for rec in ctx["recommendations"].get("recommendations", [])
    ]
    return _rows_to_csv(headers, rows), f"marketmind_{ctx['stem']}_recommendations.csv"


def _styled_table(data: list[list], col_widths: list[float], repeat_rows: int = 1) -> Table:
    table = Table(data, colWidths=col_widths, repeatRows=repeat_rows, hAlign="LEFT")
    table.setStyle(
        TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), BRAND_LAVENDER),
            ("TEXTCOLOR", (0, 0), (-1, 0), BRAND_NAVY),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 8),
            ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
            ("FONTSIZE", (0, 1), (-1, -1), 7.8),
            ("TEXTCOLOR", (0, 1), (-1, -1), BRAND_BODY),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BRAND_LAVENDER_SOFT]),
            ("GRID", (0, 0), (-1, -1), 0.4, BRAND_BORDER),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ])
    )
    return table


def generate_pdf_report(dataset_id: str, uploads_dir: Path = UPLOADS_DIR) -> tuple[bytes, str]:
    """Generate a professional multi-page PDF Business Intelligence Report for one uploaded dataset."""
    ctx = _load_dataset_context(dataset_id, uploads_dir=uploads_dir)
    meta = ctx["metadata"]
    analytics = ctx["analytics"]
    an_summary = analytics.get("summary") or {}
    fs = ctx["forecast_summary"] or {}
    inventory = ctx["inventory"]
    inv_summary = inventory.get("summary") or {}
    recs_payload = ctx["recommendations"]
    rec_summary = recs_payload.get("summary") or {}

    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=20 * mm,
        title="MarketMind AI - Business Intelligence Report",
        author="MarketMind AI",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "MMTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=19,
        leading=23,
        textColor=BRAND_NAVY,
        alignment=0,
        spaceAfter=4,
    )
    eyebrow_style = ParagraphStyle(
        "MMEyebrow",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8.5,
        textColor=BRAND_INDIGO,
        spaceAfter=3,
    )
    subtitle_style = ParagraphStyle(
        "MMSub",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9.2,
        leading=13,
        textColor=BRAND_BODY,
        spaceAfter=10,
    )
    h2_style = ParagraphStyle(
        "MMH2",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12,
        leading=15,
        textColor=BRAND_NAVY,
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "MMBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=12,
        textColor=BRAND_BODY,
        spaceAfter=4,
    )
    small_cell = ParagraphStyle(
        "MMCell",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=7.4,
        leading=9.6,
        textColor=BRAND_BODY,
    )
    note_style = ParagraphStyle(
        "MMNote",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=7.8,
        leading=10.5,
        textColor=BRAND_MUTED,
        spaceAfter=4,
    )

    usable_w = A4[0] - 36 * mm  # ~174 mm
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    dataset_name = _safe_text(meta.get("original_filename") or ctx["dataset_id"])
    date_range = meta.get("date_range") or an_summary.get("date_range") or {}
    range_text = (
        f"{_safe_text(date_range.get('start'))} to {_safe_text(date_range.get('end'))}"
        if date_range
        else "Unavailable"
    )

    story: list = []

    # Title / Header Block
    story.append(Paragraph("MARKETMIND AI", eyebrow_style))
    story.append(Paragraph("MarketMind AI – Business Intelligence Report", title_style))
    story.append(
        Paragraph(
            f"<b>Dataset:</b> {dataset_name} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Date Range:</b> {range_text} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Records:</b> {an_summary.get('total_rows', meta.get('total_rows', 0))} &nbsp;&nbsp;|&nbsp;&nbsp; "
            f"<b>Generated:</b> {generated_at}",
            subtitle_style,
        )
    )
    story.append(
        Paragraph(
            "Source: Actual uploaded business CSV records only. Synthetic demo data is not mixed into this report.",
            note_style,
        )
    )

    # 1. Executive Summary
    story.append(Paragraph("1. Executive Summary", h2_style))
    best_rev = (analytics.get("best_performers") or {}).get("by_revenue")
    exec_lines = [
        f"Analyzed <b>{an_summary.get('total_rows', 0)}</b> historical sales record(s) across "
        f"<b>{an_summary.get('unique_products', 0)}</b> product(s) and "
        f"<b>{an_summary.get('unique_days', 0)}</b> active sales day(s).",
        f"Actual total sales revenue reached <b>{_fmt_money(an_summary.get('total_revenue'))}</b> "
        f"from <b>{_fmt_num(an_summary.get('total_units_sold'))}</b> units sold "
        f"(weighted average price: <b>{_fmt_money(an_summary.get('average_selling_price'))}</b>).",
    ]
    if best_rev:
        exec_lines.append(
            f"Top revenue product: <b>{_safe_text(best_rev.get('product'))}</b> "
            f"({_fmt_money(best_rev.get('revenue'))}, {best_rev.get('revenue_share_pct')}% share)."
        )
    exec_lines.append(
        f"Forecast status: <b>{_safe_text(fs.get('forecast_mode', 'unavailable'))}</b> "
        f"({len(ctx['forecasts'])} prediction row(s)). "
        f"Inventory coverage: <b>{inv_summary.get('products_with_known_stock', 0)}/"
        f"{inv_summary.get('total_products', 0)}</b> products with known stock."
    )
    exec_lines.append(
        f"Business recommendations generated: <b>{rec_summary.get('total_recommendations', 0)}</b> "
        f"({rec_summary.get('critical_count', 0)} Critical, {rec_summary.get('high_count', 0)} High, "
        f"{rec_summary.get('medium_count', 0)} Medium, {rec_summary.get('low_count', 0)} Low)."
    )
    for line in exec_lines:
        story.append(Paragraph(f"&bull; {line}", body_style))

    # 2. Actual Sales Analytics KPI Table
    story.append(Paragraph("2. Actual Sales Analytics", h2_style))
    cost_cov = analytics.get("cost_profit_coverage") or {}
    kpi_rows = [
        ["Metric", "Value", "Metric", "Value"],
        [
            "Total Revenue",
            _fmt_money(an_summary.get("total_revenue")),
            "Total Units Sold",
            _fmt_num(an_summary.get("total_units_sold")),
        ],
        [
            "Weighted Avg Price",
            _fmt_money(an_summary.get("average_selling_price")),
            "Avg Daily Revenue",
            _fmt_money(an_summary.get("avg_daily_revenue")),
        ],
        [
            "Total Cost",
            _fmt_money(an_summary.get("total_cost")),
            "Gross Profit",
            _fmt_money(an_summary.get("total_gross_profit")),
        ],
        [
            "Gross Margin",
            f"{an_summary['gross_margin_pct']:.2f}%"
            if an_summary.get("gross_margin_pct") is not None
            else "Unavailable",
            "Cost Data Coverage",
            f"{cost_cov.get('rows_with_cost', 0)}/{cost_cov.get('total_rows', 0)} rows",
        ],
    ]
    story.append(_styled_table(kpi_rows, [usable_w * 0.24, usable_w * 0.26, usable_w * 0.24, usable_w * 0.26]))

    # 3. Product-Wise Performance Table
    story.append(Paragraph("3. Product-Wise Performance", h2_style))
    prod_rows = analytics.get("products", [])
    if prod_rows:
        table_data = [["Product", "Units", "Revenue", "Share", "Avg Price", "Gross Profit", "Margin"]]
        for p in prod_rows:
            table_data.append([
                Paragraph(_safe_text(p.get("product")), small_cell),
                _fmt_num(p.get("units_sold")),
                _fmt_money(p.get("revenue")),
                f"{p.get('revenue_share_pct', 0)}%",
                _fmt_money(p.get("avg_selling_price")),
                _fmt_money(p.get("gross_profit")),
                f"{p['gross_margin_pct']}%" if p.get("gross_margin_pct") is not None else "N/A",
            ])
        story.append(
            _styled_table(
                table_data,
                [usable_w * 0.24, usable_w * 0.10, usable_w * 0.16, usable_w * 0.09, usable_w * 0.14, usable_w * 0.16, usable_w * 0.11],
                repeat_rows=1,
            )
        )
    else:
        story.append(Paragraph("No product performance records available.", body_style))

    # 4. Demand Forecasting & Chronological Evaluation
    story.append(Paragraph("4. Demand Forecasting &amp; Model Evaluation", h2_style))
    story.append(
        Paragraph(
            f"<b>Status:</b> {_safe_text(fs.get('forecast_mode', 'unavailable'))} &nbsp;|&nbsp; "
            f"<b>Horizon:</b> 7 days (when sufficient history exists) &nbsp;|&nbsp; "
            f"<b>Missing-Date Policy:</b> {_safe_text(fs.get('missing_date_policy', 'recorded_dates_only'))} &nbsp;|&nbsp; "
            f"<b>Baseline:</b> {_safe_text(fs.get('baseline_name', '7-observation moving average'))}",
            body_style,
        )
    )
    evaluations = fs.get("product_evaluations", [])
    if evaluations:
        ev_data = [["Product", "Selected Model", "Train/Test", "RF MAE / RMSE", "Base MAE / RMSE", "Verdict", "Missing Days"]]
        for ev in evaluations:
            model_lbl = (
                "Business RF"
                if ev.get("selected_model") == "random_forest"
                else "MA-7 Baseline"
                if ev.get("selected_model") == "moving_average_7_baseline"
                else "Insufficient"
            )
            split_lbl = (
                f"{ev.get('train_rows', 0)}/{ev.get('test_rows', 0)}"
                if ev.get("train_rows", 0) > 0
                else f"{ev.get('observations_used', 0)} obs"
            )
            rf_lbl = f"{ev['rf_mae']} / {ev['rf_rmse']}" if ev.get("rf_mae") is not None else "N/A"
            base_lbl = f"{ev['baseline_mae']} / {ev['baseline_rmse']}" if ev.get("baseline_mae") is not None else "N/A"
            ev_data.append([
                Paragraph(_safe_text(ev.get("product")), small_cell),
                model_lbl,
                split_lbl,
                rf_lbl,
                base_lbl,
                _safe_text(ev.get("evaluation_verdict")),
                str(ev.get("missing_dates_count", 0)),
            ])
        story.append(
            _styled_table(
                ev_data,
                [usable_w * 0.18, usable_w * 0.14, usable_w * 0.11, usable_w * 0.15, usable_w * 0.16, usable_w * 0.17, usable_w * 0.09],
                repeat_rows=1,
            )
        )
    else:
        story.append(Paragraph("No forecast evaluation summary is available for this dataset.", body_style))

    if fs.get("disclaimer"):
        story.append(Spacer(1, 3))
        story.append(Paragraph(_safe_text(fs["disclaimer"]), note_style))

    # 5. Inventory Intelligence
    story.append(Paragraph("5. Inventory Intelligence", h2_style))
    story.append(
        Paragraph(
            f"<b>Known Stock:</b> {inv_summary.get('products_with_known_stock', 0)} &nbsp;|&nbsp; "
            f"<b>Out of Stock:</b> {inv_summary.get('out_of_stock_count', 0)} &nbsp;|&nbsp; "
            f"<b>Low Stock:</b> {inv_summary.get('low_stock_count', 0)} &nbsp;|&nbsp; "
            f"<b>Healthy Stock:</b> {inv_summary.get('healthy_stock_count', 0)} &nbsp;|&nbsp; "
            f"<b>Unknown:</b> {inv_summary.get('unknown_stock_count', 0)}",
            body_style,
        )
    )
    inv_products = inventory.get("products", [])
    if inv_products and inv_summary.get("has_stock_column"):
        inv_data = [["Product", "Stock", "Reorder Lvl", "Lead Time", "Avg/Day", "Days Left", "Status", "Suggested Qty"]]
        for item in inv_products:
            inv_data.append([
                Paragraph(_safe_text(item.get("product")), small_cell),
                _fmt_num(item.get("stock_on_hand")),
                _fmt_num(item.get("reorder_level")),
                f"{item['lead_time_days']}d" if item.get("lead_time_days") is not None else "-",
                _fmt_num(item.get("avg_daily_units_sold")),
                f"{item['days_of_stock_remaining']}d" if item.get("days_of_stock_remaining") is not None else "-",
                _safe_text(item.get("stock_status")),
                str(item["suggested_reorder_qty"]) if item.get("suggested_reorder_qty") is not None else "-",
            ])
        story.append(
            _styled_table(
                inv_data,
                [usable_w * 0.21, usable_w * 0.10, usable_w * 0.11, usable_w * 0.10, usable_w * 0.10, usable_w * 0.10, usable_w * 0.16, usable_w * 0.12],
                repeat_rows=1,
            )
        )
    else:
        story.append(
            Paragraph(
                "Inventory status table is unavailable because optional 'Stock_On_Hand' data was not provided. "
                "Missing stock is never treated as zero.",
                body_style,
            )
        )

    if inv_summary.get("safety_stock_assumption"):
        story.append(Spacer(1, 3))
        story.append(Paragraph(_safe_text(inv_summary["safety_stock_assumption"]), note_style))

    # 6. Advanced Business Recommendations
    story.append(Paragraph("6. Advanced Business Recommendations", h2_style))
    rec_list = recs_payload.get("recommendations", [])
    if rec_list:
        for rec in rec_list:
            priority = rec.get("priority", "LOW")
            p_color = (
                COLOR_CRIT if priority == "CRITICAL"
                else COLOR_HIGH if priority == "HIGH"
                else COLOR_MED if priority == "MEDIUM"
                else BRAND_INDIGO
            )
            prod_text = _safe_text(rec.get("product") or "All Products")
            evidence_pairs = [
                f"{k.replace('_', ' ')}: {v}"
                for k, v in (rec.get("supporting_data") or {}).items()
                if v is not None and v != ""
            ]
            evidence_str = "; ".join(evidence_pairs[:5]) or "None"
            card_rows = [
                [
                    Paragraph(
                        f"<font color='{p_color.hexval()}'><b>[{_safe_text(priority)}]</b></font> "
                        f"<b>{_safe_text(rec.get('title'))}</b> "
                        f"<font color='#64748B'>({_safe_text(rec.get('category'))} | {prod_text})</font>",
                        small_cell,
                    )
                ],
                [
                    Paragraph(
                        f"<b>Explanation:</b> {_safe_text(rec.get('explanation'))}<br/>"
                        f"<b>Supporting Data:</b> {_safe_text(evidence_str)}<br/>"
                        f"<b>Recommended Action:</b> {_safe_text(rec.get('action'))}",
                        small_cell,
                    )
                ],
            ]
            card_table = Table(card_rows, colWidths=[usable_w])
            card_table.setStyle(
                TableStyle([
                    ("BACKGROUND", (0, 0), (-1, 0), BRAND_LAVENDER),
                    ("BACKGROUND", (0, 1), (-1, 1), colors.white),
                    ("BOX", (0, 0), (-1, -1), 0.5, BRAND_BORDER),
                    ("LINEBEFORE", (0, 0), (0, -1), 2.5, p_color),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ])
            )
            story.append(KeepTogether([card_table, Spacer(1, 5)]))
    else:
        story.append(Paragraph("No recommendations generated for this dataset.", body_style))

    # 7. Data Limitations & Assumptions
    story.append(Paragraph("7. Data Limitations, Warnings &amp; Assumptions", h2_style))
    all_notes: list[str] = []
    for item in analytics.get("unavailable_metrics", []):
        all_notes.append(f"{item['metric']}: {item['reason']}")
    all_notes.extend(inventory.get("unavailable_data_notes", []))
    all_notes.extend(meta.get("warnings", []))
    all_notes.extend(recs_payload.get("assumptions", []))

    seen_notes: set[str] = set()
    for note in all_notes:
        if note not in seen_notes:
            seen_notes.add(note)
            story.append(Paragraph(f"&bull; {_safe_text(note)}", body_style))

    doc.build(story, canvasmaker=_NumberedCanvas)
    pdf_bytes = buf.getvalue()
    buf.close()
    return pdf_bytes, f"marketmind_{ctx['stem']}_business_report.pdf"
