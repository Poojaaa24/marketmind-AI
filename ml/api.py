
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
import pandas as pd

logger = logging.getLogger("marketmind.api")

try:
    from .analytics_service import (
        get_dataset_analytics,
        get_latest_uploaded_analytics,
    )
    from .inventory_service import (
        get_dataset_inventory,
        get_latest_uploaded_inventory,
    )
    from .recommendation_engine import (
        get_dataset_recommendations,
        get_latest_uploaded_recommendations,
    )
    from .reports_service import (
        export_forecast_csv,
        export_inventory_csv,
        export_products_csv,
        export_recommendations_csv,
        export_sales_csv,
        generate_pdf_report,
    )
    from .upload_service import (
        DEFAULT_FORECAST_PATH,
        MAX_FILE_SIZE_BYTES,
        UPLOADS_DIR,
        UploadValidationError,
        build_csv_template,
        build_dataset_preview,
        get_dataset_bundle,
        list_datasets,
        load_latest_uploaded_forecast,
        process_csv_upload,
        sync_existing_uploads_to_db,
    )
except ImportError:
    from analytics_service import (
        get_dataset_analytics,
        get_latest_uploaded_analytics,
    )
    from inventory_service import (
        get_dataset_inventory,
        get_latest_uploaded_inventory,
    )
    from recommendation_engine import (
        get_dataset_recommendations,
        get_latest_uploaded_recommendations,
    )
    from reports_service import (
        export_forecast_csv,
        export_inventory_csv,
        export_products_csv,
        export_recommendations_csv,
        export_sales_csv,
        generate_pdf_report,
    )
    from upload_service import (
        DEFAULT_FORECAST_PATH,
        MAX_FILE_SIZE_BYTES,
        UPLOADS_DIR,
        UploadValidationError,
        build_csv_template,
        build_dataset_preview,
        get_dataset_bundle,
        list_datasets,
        load_latest_uploaded_forecast,
        process_csv_upload,
        sync_existing_uploads_to_db,
    )

@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        summary = sync_existing_uploads_to_db(uploads_dir=UPLOADS_DIR)
        logger.info("SQLite dataset sync complete: %s", summary)
    except Exception:
        logger.exception("SQLite initialization/migration encountered an error at startup.")
    yield


# Create FastAPI application
app = FastAPI(
    title="MarketMind AI API",
    description="Sales analytics and demand forecasting API",
    version="1.0.0",
    lifespan=lifespan,
)


@app.exception_handler(Exception)
async def safe_unhandled_exception_handler(_request: Request, _exc: Exception):
    logger.exception("Unhandled server error")
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal server error occurred."},
    )


# Allow only the local React frontend with explicit methods and headers
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)

# Home endpoint
@app.get("/")
def home():
    return {
        "message": "Welcome to MarketMind AI API!",
        "status": "Running"
    }

# Forecast endpoint (preserved behavior using original synthetic forecast)
@app.get("/api/forecast")
def get_forecast():

    try:
        df = pd.read_csv(DEFAULT_FORECAST_PATH)

        return {
            "total_predictions": len(df),
            "forecasts": df.to_dict(orient="records")
        }

    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Forecast file not found. Run predict_demand.py first."
        )


# Upload CSV endpoint (validates, stores separately, evaluates chronologically, and forecasts)
@app.post("/api/upload")
async def upload_sales_csv(
    file: UploadFile = File(...),
    fill_missing_dates: bool = Form(False),
):
    try:
        file_bytes = await file.read(MAX_FILE_SIZE_BYTES + 1)
        result = process_csv_upload(
            file_bytes=file_bytes,
            filename=file.filename,
            uploads_dir=UPLOADS_DIR,
            fill_missing_dates=fill_missing_dates,
        )
        return result
    except UploadValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )
    finally:
        await file.close()


# Forecast endpoint for the latest uploaded CSV dataset
@app.get("/api/upload/forecast")
def get_uploaded_forecast():
    try:
        return load_latest_uploaded_forecast(uploads_dir=UPLOADS_DIR)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Downloadable CSV template showing required and optional columns
@app.get("/api/template/csv")
def download_csv_template():
    return Response(
        content=build_csv_template(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="marketmind_sales_template.csv"'
        },
    )


# Preview and validate a CSV before saving or forecasting
@app.post("/api/datasets/preview")
async def preview_sales_csv(file: UploadFile = File(...)):
    try:
        file_bytes = await file.read(MAX_FILE_SIZE_BYTES + 1)
        return build_dataset_preview(
            file_bytes=file_bytes,
            filename=file.filename,
        )
    except UploadValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
    finally:
        await file.close()


# List previously uploaded datasets (preserving legacy uploads)
@app.get("/api/datasets")
def get_datasets():
    datasets = list_datasets(uploads_dir=UPLOADS_DIR)
    return {
        "total_datasets": len(datasets),
        "datasets": datasets,
    }


# Load metadata, preview rows, and forecast for a specific saved dataset
@app.get("/api/datasets/{dataset_id}")
def get_dataset_detail(dataset_id: str):
    try:
        return get_dataset_bundle(
            dataset_id=dataset_id,
            uploads_dir=UPLOADS_DIR,
        )
    except UploadValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Real historical sales analytics for the latest uploaded dataset
@app.get("/api/upload/analytics")
def get_uploaded_sales_analytics():
    try:
        return get_latest_uploaded_analytics(uploads_dir=UPLOADS_DIR)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Real historical sales analytics for a specific saved dataset
@app.get("/api/datasets/{dataset_id}/analytics")
def get_dataset_sales_analytics(dataset_id: str):
    try:
        return get_dataset_analytics(
            dataset_id=dataset_id,
            uploads_dir=UPLOADS_DIR,
        )
    except UploadValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Detailed chronological model evaluation for a saved dataset
@app.get("/api/datasets/{dataset_id}/forecast-evaluation")
def get_dataset_forecast_evaluation(dataset_id: str):
    try:
        bundle = get_dataset_bundle(
            dataset_id=dataset_id,
            uploads_dir=UPLOADS_DIR,
        )
        return {
            "dataset_id": dataset_id,
            "metadata": bundle.get("metadata"),
            "forecast_summary": bundle.get("forecast_summary"),
        }
    except UploadValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Inventory intelligence summary, product analysis, and reorder recommendations (latest upload)
@app.get("/api/upload/inventory")
def get_uploaded_inventory():
    try:
        return get_latest_uploaded_inventory(uploads_dir=UPLOADS_DIR)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Inventory intelligence for a specific saved dataset
@app.get("/api/datasets/{dataset_id}/inventory")
def get_dataset_inventory_analysis(dataset_id: str):
    try:
        return get_dataset_inventory(
            dataset_id=dataset_id,
            uploads_dir=UPLOADS_DIR,
        )
    except UploadValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Reorder recommendations only for a specific saved dataset
@app.get("/api/datasets/{dataset_id}/inventory/recommendations")
def get_dataset_inventory_recommendations(dataset_id: str):
    try:
        inventory = get_dataset_inventory(
            dataset_id=dataset_id,
            uploads_dir=UPLOADS_DIR,
        )
        return {
            "dataset_id": dataset_id,
            "summary": inventory["summary"],
            "recommendations": inventory["recommendations"],
            "unavailable_data_notes": inventory["unavailable_data_notes"],
        }
    except UploadValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Advanced combined business recommendations for the latest uploaded dataset
@app.get("/api/upload/recommendations")
def get_uploaded_advanced_recommendations():
    try:
        return get_latest_uploaded_recommendations(uploads_dir=UPLOADS_DIR)
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


# Advanced combined business recommendations for a specific saved dataset
@app.get("/api/datasets/{dataset_id}/recommendations")
def get_dataset_advanced_recommendations(dataset_id: str):
    try:
        return get_dataset_recommendations(
            dataset_id=dataset_id,
            uploads_dir=UPLOADS_DIR,
        )
    except UploadValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        )
    except FileNotFoundError as exc:
        raise HTTPException(
            status_code=404,
            detail=str(exc)
        )


def _make_csv_response(csv_text: str, filename: str) -> Response:
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        },
    )


# Downloadable PDF Business Intelligence Report for a selected uploaded dataset
@app.get("/api/datasets/{dataset_id}/reports/pdf")
def download_dataset_pdf_report(dataset_id: str):
    try:
        pdf_bytes, filename = generate_pdf_report(
            dataset_id=dataset_id,
            uploads_dir=UPLOADS_DIR,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"'
            },
        )
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception:
        logger.exception("PDF report generation failed for dataset '%s'", dataset_id)
        raise HTTPException(status_code=500, detail="Unable to generate PDF report.")


# CSV Exports (strictly selected uploaded dataset; no synthetic demo leakage)
@app.get("/api/datasets/{dataset_id}/exports/sales")
def export_dataset_sales(dataset_id: str):
    try:
        csv_text, filename = export_sales_csv(dataset_id=dataset_id, uploads_dir=UPLOADS_DIR)
        return _make_csv_response(csv_text, filename)
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception:
        logger.exception("Sales CSV export failed for dataset '%s'", dataset_id)
        raise HTTPException(status_code=500, detail="Unable to export sales CSV.")


@app.get("/api/datasets/{dataset_id}/exports/products")
def export_dataset_products(dataset_id: str):
    try:
        csv_text, filename = export_products_csv(dataset_id=dataset_id, uploads_dir=UPLOADS_DIR)
        return _make_csv_response(csv_text, filename)
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception:
        logger.exception("Products CSV export failed for dataset '%s'", dataset_id)
        raise HTTPException(status_code=500, detail="Unable to export products CSV.")


@app.get("/api/datasets/{dataset_id}/exports/forecast")
def export_dataset_forecast(dataset_id: str):
    try:
        csv_text, filename = export_forecast_csv(dataset_id=dataset_id, uploads_dir=UPLOADS_DIR)
        return _make_csv_response(csv_text, filename)
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception:
        logger.exception("Forecast CSV export failed for dataset '%s'", dataset_id)
        raise HTTPException(status_code=500, detail="Unable to export forecast CSV.")


@app.get("/api/datasets/{dataset_id}/exports/inventory")
def export_dataset_inventory(dataset_id: str):
    try:
        csv_text, filename = export_inventory_csv(dataset_id=dataset_id, uploads_dir=UPLOADS_DIR)
        return _make_csv_response(csv_text, filename)
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception:
        logger.exception("Inventory CSV export failed for dataset '%s'", dataset_id)
        raise HTTPException(status_code=500, detail="Unable to export inventory CSV.")


@app.get("/api/datasets/{dataset_id}/exports/recommendations")
def export_dataset_recommendations(dataset_id: str):
    try:
        csv_text, filename = export_recommendations_csv(dataset_id=dataset_id, uploads_dir=UPLOADS_DIR)
        return _make_csv_response(csv_text, filename)
    except UploadValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception:
        logger.exception("Recommendations CSV export failed for dataset '%s'", dataset_id)
        raise HTTPException(status_code=500, detail="Unable to export recommendations CSV.")
