from typing import Any, Dict
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.core.config import settings
from app.core.data_repo import is_demo_user
from app.core.storage_manager import storage_fallback
from app.core.supabase_client import get_current_user, get_supabase_client
from app.dataset_processing.csv_processor import DatasetProcessor

router = APIRouter(prefix="/datasets", tags=["Dataset Upload & Ingestion"])


def _validate_csv_upload(file: UploadFile, content: bytes) -> None:
    name = (file.filename or "").lower()
    if not name.endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only CSV files (.csv) are supported.",
        )
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded CSV file is empty.",
        )
    if len(content) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"CSV file exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )


@router.post("/upload-consumption", response_model=Dict[str, Any])
async def upload_consumption_dataset(
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    """Ingests and validates historical monthly electricity consumption CSV."""
    content = await file.read()
    _validate_csv_upload(file, content)

    result = DatasetProcessor.process_consumption_csv(content, file.filename or "consumption.csv")
    if not result.get("valid"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=result.get("error"),
        )

    saved_count = 0
    for rec in result.get("records", []):
        bill_row = {
            "user_id": user["id"],
            "bill_month": rec["bill_month"],
            "bill_year": rec["bill_year"],
            "previous_reading": rec.get("previous_reading") if rec.get("previous_reading") is not None else 0.0,
            "current_reading": rec.get("current_reading") if rec.get("current_reading") is not None else rec["units_consumed"],
            "units_consumed": rec["units_consumed"],
            "total_amount": rec["total_amount"],
            "discom_name": rec.get("discom_name", "APSPDCL"),
            "is_verified": False,
        }
        if not is_demo_user(user):
            try:
                client = get_supabase_client(user.get("token"))
                client.table("electricity_bills").upsert(
                    bill_row, on_conflict="user_id,bill_month,bill_year"
                ).execute()
                saved_count += 1
                continue
            except Exception:
                pass
        storage_fallback.insert_record("electricity_bills", {**bill_row, "source": "csv_upload"})
        saved_count += 1

    result["persisted_count"] = saved_count
    return result


@router.post("/upload-appliances", response_model=Dict[str, Any])
async def upload_appliances_dataset(
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    """Ingests and validates appliance inventory CSV datasets."""
    content = await file.read()
    _validate_csv_upload(file, content)

    result = DatasetProcessor.process_appliance_csv(content, file.filename or "appliances.csv")
    if not result.get("valid"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=result.get("error"),
        )

    saved_count = 0
    for app in result.get("appliances", []):
        watts = float(app["rated_wattage"])
        hours = float(app["daily_usage_hours"])
        qty = int(app.get("quantity", 1))
        duty = float(app.get("duty_cycle", 1.0))
        daily_kwh = round((watts * hours * qty * duty) / 1000.0, 3)

        row = {
            "user_id": user["id"],
            "name": app["name"],
            "category": app.get("category", "other"),
            "rated_wattage": watts,
            "daily_usage_hours": hours,
            "quantity": qty,
            "days_used_per_month": int(app.get("days_used_per_month", 30)),
            "duty_cycle": duty,
            "is_inverter": bool(app.get("is_inverter", False)),
            "estimated_daily_kwh": daily_kwh,
            "estimated_monthly_kwh": app["estimated_monthly_kwh"],
            "estimated_monthly_cost": app["estimated_monthly_cost"],
        }
        if not is_demo_user(user):
            try:
                client = get_supabase_client(user.get("token"))
                client.table("appliances").insert(row).execute()
                saved_count += 1
                continue
            except Exception:
                pass
        storage_fallback.insert_record("appliances", row)
        saved_count += 1

    result["persisted_count"] = saved_count
    return result
