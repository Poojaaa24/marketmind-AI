"""
Permanent, isolated backend test suite for MarketMind AI (Phases 2-10).

Run from the repository root:
    ml\\venv\\Scripts\\python.exe -m unittest discover -s ml/tests -v

All tests use temporary directories and isolated SQLite databases.
Real user uploads, ml/data/marketmind.db, demo CSVs, and marketmind_model.joblib
are NEVER modified.
"""

import csv
import io
import json
import math
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest

import pandas as pd
from fastapi.testclient import TestClient

ML_DIR = Path(__file__).resolve().parents[1]
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

import analytics_service as ans  # noqa: E402
import api  # noqa: E402
import database as db  # noqa: E402
import forecast_pipeline as fp  # noqa: E402
import inventory_service as inv  # noqa: E402
import recommendation_engine as rec_eng  # noqa: E402
import reports_service as rep  # noqa: E402
import upload_service as us  # noqa: E402


def _make_csv_bytes(headers: list[str], rows: list[list[object]]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(headers)
    writer.writerows(rows)
    return buf.getvalue().encode("utf-8")


class IsolatedApiTestCase(unittest.TestCase):
    """Base test case redirecting api.UPLOADS_DIR to a fresh temp directory."""

    def setUp(self):
        self._tmpdir = tempfile.TemporaryDirectory()
        self.tmp_path = Path(self._tmpdir.name)
        self._orig_uploads_dir = api.UPLOADS_DIR
        api.UPLOADS_DIR = self.tmp_path
        self.client = TestClient(api.app)

    def tearDown(self):
        api.UPLOADS_DIR = self._orig_uploads_dir
        self._tmpdir.cleanup()


class TestDemoCompatibility(IsolatedApiTestCase):
    def test_health_endpoint(self):
        res = self.client.get("/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            res.json(),
            {"message": "Welcome to MarketMind AI API!", "status": "Running"},
        )

    def test_original_demo_forecast_unchanged(self):
        orig_df = pd.read_csv(ML_DIR / "data" / "7_day_forecast.csv")
        res = self.client.get("/api/forecast")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["total_predictions"], 35)
        self.assertEqual(body["forecasts"], orig_df.to_dict(orient="records"))

    def test_cors_tightened(self):
        ok = self.client.options(
            "/api/upload",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.headers.get("access-control-allow-origin"), "http://localhost:5173")
        self.assertIsNone(ok.headers.get("access-control-allow-credentials"))

        blocked = self.client.options(
            "/api/upload",
            headers={
                "Origin": "http://evil.example.com",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertIsNone(blocked.headers.get("access-control-allow-origin"))


class TestCsvUploadAndValidation(IsolatedApiTestCase):
    def test_template_download_and_preview_without_saving(self):
        tpl = self.client.get("/api/template/csv")
        self.assertEqual(tpl.status_code, 200)
        self.assertIn("marketmind_sales_template.csv", tpl.headers.get("content-disposition", ""))

        prev = self.client.post(
            "/api/datasets/preview",
            files={"file": ("template.csv", tpl.content, "text/csv")},
        )
        self.assertEqual(prev.status_code, 200)
        body = prev.json()
        self.assertEqual(body["total_rows"], 14)
        self.assertTrue(body["can_forecast"])
        self.assertEqual(len(body["detected_optional_columns"]), 5)
        self.assertEqual(self.client.get("/api/datasets").json()["total_datasets"], 0)

    def test_validation_rejects_bad_inputs(self):
        cases = [
            ("non.txt", b"a,b\n1,2\n", "only .csv"),
            ("empty.csv", b"", "empty"),
            ("missing_col.csv", b"Date,Product,Units_Sold\n2026-01-01,A,2\n", "unit_price"),
            ("bad_date.csv", _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price"], [["2026-02-30", "A", 2, 100]]), "invalid date"),
            ("blank_val.csv", _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price"], [["2026-01-01", "A", "", 100]]), "missing or blank"),
            ("neg_units.csv", _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price"], [["2026-01-01", "A", -2, 100]]), "negative sales"),
            ("zero_price.csv", _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price"], [["2026-01-01", "A", 2, 0]]), "greater than 0"),
            ("dup_rows.csv", _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price"], [["2026-01-01", "A", 2, 100], ["2026/01/01", "A", 3, 100]]), "duplicate product + date"),
            ("too_few.csv", _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price"], [[f"2026-01-0{i}", "A", 2, 100] for i in range(1, 6)]), "at least 7"),
            ("neg_cost.csv", _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price", "Cost_Price"], [["2026-01-01", "A", 2, 100, -5]]), "cost_price"),
            ("frac_lead.csv", _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price", "Lead_Time_Days"], [["2026-01-01", "A", 2, 100, 2.5]]), "whole numbers"),
        ]
        for fname, content, expected in cases:
            with self.subTest(case=fname):
                r = self.client.post("/api/upload", files={"file": (fname, content, "text/csv")})
                self.assertEqual(r.status_code, 400, f"{fname}: {r.text}")
                self.assertIn(expected, r.json()["detail"].lower())

    def test_upload_size_limit(self):
        oversized = b"a" * (us.MAX_FILE_SIZE_BYTES + 1)
        r = self.client.post("/api/upload", files={"file": ("big.csv", oversized, "text/csv")})
        self.assertEqual(r.status_code, 400)
        self.assertIn("maximum allowed size", r.json()["detail"].lower())

    def test_bom_sorting_and_optional_blanks(self):
        rows = [
            ["2026-01-07", "Item", 5, 100, "", "Tech"],
            ["2026-01-01", "Item", 0, 100, 60, "Tech"],
            ["2026-01-03", "Item", 2, 100, 60, ""],
            ["2026-01-02", "Item", 3, 100, 60, "Tech"],
            ["2026-01-05", "Item", 4, 100, 60, "Tech"],
            ["2026-01-06", "Item", 1, 100, 60, "Tech"],
            ["2026-01-04", "Item", 3, 100, 60, "Tech"],
        ]
        bom = b"\xef\xbb\xbf" + _make_csv_bytes(
            ["Date", "Product", "Units_Sold", "Unit_Price", "Cost_Price", "Category"],
            rows,
        )
        prev = self.client.post(
            "/api/datasets/preview",
            files={"file": ("bom.csv", bom, "text/csv")},
        )
        self.assertEqual(prev.status_code, 200)
        pb = prev.json()
        self.assertEqual(pb["optional_missing_counts"]["Cost_Price"], 1)
        self.assertEqual(pb["optional_missing_counts"]["Category"], 1)
        self.assertEqual(pb["preview_rows"][0]["Date"], "2026-01-01")
        self.assertEqual(pb["preview_rows"][-1]["Date"], "2026-01-07")

    def test_short_upload_returns_insufficient_history_not_demo_predictions(self):
        short_csv = _make_csv_bytes(
            ["Date", "Product", "Units_Sold", "Unit_Price"],
            [[f"2026-01-0{i}", "Laptop", 3 + i, 1000] for i in range(1, 8)],
        )
        res = self.client.post("/api/upload", files={"file": ("short.csv", short_csv, "text/csv")})
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["total_predictions"], 0)
        self.assertEqual(body["forecasts"], [])
        self.assertEqual(body["forecast_summary"]["forecast_mode"], "insufficient_history")


class TestRealSalesAnalytics(IsolatedApiTestCase):
    def test_full_analytics_and_partial_cost_and_zero_sales(self):
        df = pd.DataFrame([
            {"Date": "2026-01-01", "Product": "Laptop", "Units_Sold": 2, "Unit_Price": 1000, "Cost_Price": 600, "Category": "Tech"},
            {"Date": "2026-01-08", "Product": "Laptop", "Units_Sold": 3, "Unit_Price": 1000, "Cost_Price": 600, "Category": "Tech"},
            {"Date": "2026-01-01", "Product": "Mouse", "Units_Sold": 10, "Unit_Price": 50, "Cost_Price": None, "Category": "Accessories"},
        ])
        out = ans.compute_sales_analytics(df)
        self.assertEqual(out["summary"]["total_revenue"], 5500.0)
        self.assertEqual(out["summary"]["total_units_sold"], 15.0)
        self.assertEqual(out["summary"]["total_cost"], 3000.0)
        self.assertEqual(out["summary"]["total_gross_profit"], 2000.0)
        self.assertFalse(out["cost_profit_coverage"]["is_complete"])
        self.assertEqual(len(out["weekly_trends"]), 2)
        self.assertTrue(any("Partial Coverage" in u["metric"] for u in out["unavailable_metrics"]))

        zero_out = ans.compute_sales_analytics(pd.DataFrame([
            {"Date": "2026-01-01", "Product": "Zero", "Units_Sold": 0, "Unit_Price": 100}
        ]))
        self.assertIsNone(zero_out["summary"]["average_selling_price"])


class TestDataAwareForecasting(IsolatedApiTestCase):
    def test_zero_leakage_and_missing_dates_policy(self):
        dates = pd.date_range("2026-01-01", periods=10, freq="D")
        df_leak = pd.DataFrame({"Date": dates, "Units_Sold": [10 * (i + 1) for i in range(10)]})
        sup = fp._build_supervised_features(df_leak)
        self.assertEqual(sup.iloc[0]["Units_Sold"], 80)
        self.assertEqual(sup.iloc[0]["Lag_1"], 70)
        self.assertEqual(sup.iloc[0]["Lag_7"], 10)
        self.assertTrue(math.isclose(sup.iloc[0]["Rolling_Mean_7"], 40.0))

        gap_dates = [d for i, d in enumerate(pd.date_range("2026-01-01", periods=35, freq="D")) if i not in (10, 11, 20)]
        gap_df = pd.DataFrame({
            "Date": gap_dates,
            "Product": ["GapItem"] * len(gap_dates),
            "Units_Sold": [10 + (i % 7) for i in range(len(gap_dates))],
            "Unit_Price": [100.0] * len(gap_dates),
        })
        ev_def = fp.run_data_aware_forecast(gap_df, fill_missing_dates=False)["forecast_summary"]["product_evaluations"][0]
        self.assertEqual(ev_def["missing_dates_count"], 3)
        self.assertEqual(ev_def["missing_date_policy"], "recorded_dates_only")
        self.assertEqual(ev_def["observations_used"], 32)

        ev_fill = fp.run_data_aware_forecast(gap_df, fill_missing_dates=True)["forecast_summary"]["product_evaluations"][0]
        self.assertEqual(ev_fill["missing_date_policy"], "filled_as_zero")
        self.assertEqual(ev_fill["observations_used"], 35)

    def test_mixed_chronological_evaluation_and_30_day_honesty(self):
        long_dates = pd.date_range("2026-01-01", periods=70, freq="D")
        rows = []
        for d in long_dates:
            rows.append([d.strftime("%Y-%m-%d"), "WeekendItem", 30 if d.day_of_week >= 5 else 8, 500])
            rows.append([d.strftime("%Y-%m-%d"), "SteadyItem", 12, 250])
        for d in long_dates[-10:]:
            rows.append([d.strftime("%Y-%m-%d"), "NewItem", 6, 150])

        mix_bytes = _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price"], rows)
        res = self.client.post("/api/upload", files={"file": ("mix.csv", mix_bytes, "text/csv")})
        self.assertEqual(res.status_code, 200)
        fs = res.json()["forecast_summary"]
        self.assertEqual(fs["forecast_mode"], "mixed")
        self.assertEqual(res.json()["total_predictions"], 14)

        evals = {e["product"]: e for e in fs["product_evaluations"]}
        self.assertLess(evals["WeekendItem"]["train_date_range"]["end"], evals["WeekendItem"]["test_date_range"]["start"])
        self.assertEqual(evals["WeekendItem"]["selected_model"], "random_forest")
        self.assertEqual(evals["SteadyItem"]["selected_model"], "moving_average_7_baseline")
        self.assertEqual(evals["NewItem"]["status"], "insufficient_history")
        self.assertTrue((self.tmp_path / "models" / fs["saved_model_filename"]).exists())

        d30 = pd.date_range("2026-01-01", periods=30, freq="D")
        csv30 = _make_csv_bytes(
            ["Date", "Product", "Units_Sold", "Unit_Price"],
            [[d.strftime("%Y-%m-%d"), "Prod30", 10 + (i % 5), 100] for i, d in enumerate(d30)],
        )
        r30 = self.client.post("/api/upload", files={"file": ("d30.csv", csv30, "text/csv")})
        self.assertEqual(r30.json()["forecast_summary"]["product_evaluations"][0]["confidence_label"], "limited_evidence")


class TestInventoryAndRecommendations(IsolatedApiTestCase):
    def test_inventory_statuses_snapshots_and_missing_fields(self):
        rows = [
            *[{"Date": f"2026-01-0{i}", "Product": "Healthy", "Units_Sold": 10, "Unit_Price": 100,
               "Stock_On_Hand": 100 if i < 7 else 80, "Reorder_Level": 30, "Lead_Time_Days": 4} for i in range(1, 8)],
            *[{"Date": f"2026-01-0{i}", "Product": "Low", "Units_Sold": 10, "Unit_Price": 100,
               "Stock_On_Hand": 15, "Reorder_Level": 30, "Lead_Time_Days": 5} for i in range(1, 8)],
            *[{"Date": f"2026-01-0{i}", "Product": "Out", "Units_Sold": 5, "Unit_Price": 100,
               "Stock_On_Hand": 0, "Reorder_Level": 15, "Lead_Time_Days": 4} for i in range(1, 8)],
            *[{"Date": f"2026-01-0{i}", "Product": "ZeroSales", "Units_Sold": 0, "Unit_Price": 100,
               "Stock_On_Hand": 50, "Reorder_Level": 20, "Lead_Time_Days": 5} for i in range(1, 8)],
            *[{"Date": f"2026-01-0{i}", "Product": "Overstock", "Units_Sold": 2, "Unit_Price": 100,
               "Stock_On_Hand": 500, "Reorder_Level": 20, "Lead_Time_Days": 3} for i in range(1, 8)],
        ]
        res = inv.compute_inventory_intelligence(pd.DataFrame(rows))
        by_p = {p["product"]: p for p in res["products"]}
        self.assertEqual(by_p["Healthy"]["stock_on_hand"], 80)  # latest snapshot, not summed
        self.assertEqual(by_p["Low"]["suggested_reorder_qty"], 48)
        self.assertEqual(by_p["Out"]["stock_status"], "Out of Stock")
        self.assertIsNone(by_p["ZeroSales"]["days_of_stock_remaining"])
        self.assertTrue(by_p["Overstock"]["overstock_warning"])

        no_stock = inv.compute_inventory_intelligence(pd.DataFrame([
            {"Date": f"2026-01-0{i}", "Product": "A", "Units_Sold": 5, "Unit_Price": 100} for i in range(1, 8)
        ]))
        self.assertEqual(no_stock["products"][0]["stock_status"], "Unknown")
        self.assertEqual(no_stock["summary"]["out_of_stock_count"], 0)

    def test_recommendations_dedupe_and_dataset_isolation(self):
        csv_a = _make_csv_bytes(
            ["Date", "Product", "Units_Sold", "Unit_Price", "Stock_On_Hand", "Reorder_Level", "Lead_Time_Days"],
            [[f"2026-01-0{i}", "OnlyInA", 5, 100, 0, 10, 3] for i in range(1, 8)],
        )
        csv_b = _make_csv_bytes(
            ["Date", "Product", "Units_Sold", "Unit_Price"],
            [[f"2026-02-0{i}", "OnlyInB", 4, 200] for i in range(1, 8)],
        )
        id_a = self.client.post("/api/upload", files={"file": ("a.csv", csv_a, "text/csv")}).json()["metadata"]["dataset_id"]
        id_b = self.client.post("/api/upload", files={"file": ("b.csv", csv_b, "text/csv")}).json()["metadata"]["dataset_id"]

        rec_a = self.client.get(f"/api/datasets/{id_a}/recommendations").json()
        rec_b = self.client.get(f"/api/datasets/{id_b}/recommendations").json()
        self.assertEqual({r["product"] for r in rec_a["recommendations"] if r["product"]}, {"OnlyInA"})
        self.assertEqual({r["product"] for r in rec_b["recommendations"] if r["product"]}, {"OnlyInB"})
        keys_a = [(r["issue_key"], r["product"]) for r in rec_a["recommendations"]]
        self.assertEqual(len(keys_a), len(set(keys_a)))
        self.assertEqual(rec_a["summary"]["critical_count"], 1)


class TestReportsFormulaSafetyAndSecurity(IsolatedApiTestCase):
    def test_csv_formula_neutralization_preserves_negative_numbers_and_unicode(self):
        # Unit-level check on _csv_cell
        self.assertEqual(rep._csv_cell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0")
        self.assertEqual(rep._csv_cell("+1+1"), "'+1+1")
        self.assertEqual(rep._csv_cell("-1+1"), "'-1+1")
        self.assertEqual(rep._csv_cell("@SUM(A1:A2)"), "'@SUM(A1:A2)")
        self.assertEqual(rep._csv_cell("  =SUM(A1)"), "'  =SUM(A1)")
        self.assertEqual(rep._csv_cell(-450.25), "-450.25")
        self.assertEqual(rep._csv_cell(-12), "-12")
        self.assertEqual(rep._csv_cell(None), "")
        self.assertEqual(rep._csv_cell("चाय ☕, Café"), "चाय ☕, Café")

        # End-to-end export check: dangerous product name neutralized, negative gross profit kept numeric
        evil_rows = []
        for i in range(1, 8):
            evil_rows.append([f"2026-01-0{i}", "=SUM(1,2)", 5, 100, 150])  # negative profit: -250/day
            evil_rows.append([f"2026-01-0{i}", "चाय & Café, Premium", 4, 200, 120])
        evil_csv = _make_csv_bytes(["Date", "Product", "Units_Sold", "Unit_Price", "Cost_Price"], evil_rows)
        ds_id = self.client.post("/api/upload", files={"file": ("formula.csv", evil_csv, "text/csv")}).json()["metadata"]["dataset_id"]

        prod_res = self.client.get(f"/api/datasets/{ds_id}/exports/products")
        self.assertEqual(prod_res.status_code, 200)
        prod_rows = list(csv.DictReader(io.StringIO(prod_res.text)))
        names = [r["Product"] for r in prod_rows]
        self.assertIn("'=SUM(1,2)", names)
        self.assertIn("चाय & Café, Premium", names)
        neg_row = next(r for r in prod_rows if r["Product"] == "'=SUM(1,2)")
        self.assertEqual(neg_row["Gross_Profit"], "-1750.0")

        # Inventory export when Stock_On_Hand missing -> Overstock_Warning == "Unknown"
        inv_res = self.client.get(f"/api/datasets/{ds_id}/exports/inventory")
        inv_rows = list(csv.DictReader(io.StringIO(inv_res.text)))
        self.assertTrue(all(r["Overstock_Warning"] == "Unknown" for r in inv_rows))

        # PDF generates cleanly with XML special chars & Unicode
        pdf_res = self.client.get(f"/api/datasets/{ds_id}/reports/pdf")
        self.assertEqual(pdf_res.status_code, 200)
        self.assertTrue(pdf_res.content.startswith(b"%PDF-"))

    def test_resolve_safe_upload_path_enforced_across_all_services(self):
        # Malicious stored_filename written into isolated latest_upload_meta.json
        outside_file = self.tmp_path.parent / "outside_secret.csv"
        outside_file.write_text("Date,Product,Units_Sold,Unit_Price\n2026-01-01,X,1,10\n", encoding="utf-8")
        try:
            (self.tmp_path / us.LATEST_FORECAST_FILE).write_text("Date,Product,Predicted_Units\n", encoding="utf-8")
            (self.tmp_path / us.LATEST_META_FILE).write_text(
                json.dumps({"stored_filename": "../outside_secret.csv", "original_filename": "x.csv"}),
                encoding="utf-8",
            )
            with self.assertRaises(us.UploadValidationError):
                ans.get_latest_uploaded_analytics(uploads_dir=self.tmp_path)
            with self.assertRaises(us.UploadValidationError):
                inv.get_latest_uploaded_inventory(uploads_dir=self.tmp_path)
            with self.assertRaises(us.UploadValidationError):
                rec_eng.get_latest_uploaded_recommendations(uploads_dir=self.tmp_path)
            # API maps UploadValidationError to HTTP 400 (or safe rejection)
            with self.assertRaises(us.UploadValidationError):
                us.resolve_safe_upload_path(self.tmp_path, "..\\outside_secret.csv")
            with self.assertRaises(us.UploadValidationError):
                us.resolve_safe_upload_path(self.tmp_path, "sub/file.csv")
            with self.assertRaises(us.UploadValidationError):
                us.resolve_safe_upload_path(self.tmp_path, str(outside_file))
        finally:
            if outside_file.exists():
                outside_file.unlink()

    def test_sqlite_persistence_migration_idempotency_and_sql_injection(self):
        sample = _make_csv_bytes(
            ["Date", "Product", "Units_Sold", "Unit_Price"],
            [[f"2026-01-0{i}", "Item", 5, 100] for i in range(1, 8)],
        )
        r = self.client.post("/api/upload", files={"file": ("../../store'; DROP TABLE datasets;--.csv", sample, "text/csv")})
        self.assertEqual(r.status_code, 200)
        ds_id = r.json()["metadata"]["dataset_id"]

        # Remove JSON index to prove SQLite is authoritative after restart
        idx_file = self.tmp_path / us.DATASETS_INDEX_FILE
        if idx_file.exists():
            idx_file.unlink()

        listed = self.client.get("/api/datasets").json()["datasets"]
        self.assertEqual(len(listed), 1)
        self.assertEqual(listed[0]["dataset_id"], ds_id)

        # Idempotent migration rerun produces 0 duplicates
        iso_db = self.tmp_path / "marketmind_isolated.db"
        res1 = us.sync_existing_uploads_to_db(uploads_dir=self.tmp_path, db_path=iso_db)
        self.assertEqual(res1["migrated_count"], 0)
        self.assertEqual(res1["skipped_existing_count"], 1)

        conn = sqlite3.connect(str(iso_db))
        try:
            count = conn.execute("SELECT COUNT(*) FROM datasets").fetchone()[0]
            self.assertEqual(count, 1)
        finally:
            conn.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
