from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException

from app.core.data_repo import (
    fetch_user_appliances,
    fetch_user_bills,
    fetch_user_household,
    is_demo_user,
)
from app.core.storage_manager import storage_fallback
from app.core.supabase_client import get_current_user, get_supabase_client
from app.schemas.appliances import APPLIANCE_DUTY_CYCLES, ApplianceCreate
from app.services.reconciliation_service import ReconciliationService

router = APIRouter(prefix="/appliances", tags=["Smart Appliances & Reconciliation"])


@router.post("", response_model=Dict[str, Any])
async def add_appliance(
    payload: ApplianceCreate,
    user: dict = Depends(get_current_user),
):
    """Registers an appliance with duty cycling, brand model, and inverter technology."""
    duty_cycle = payload.duty_cycle
    if duty_cycle is None or duty_cycle <= 0:
        duty_cycle = APPLIANCE_DUTY_CYCLES.get(payload.category.lower(), 1.00)

    if payload.is_inverter and duty_cycle > 0.5:
        duty_cycle = round(duty_cycle * 0.85, 2)

    daily_kwh = round((payload.rated_wattage * payload.daily_usage_hours * payload.quantity * duty_cycle) / 1000.0, 3)
    monthly_kwh = round(daily_kwh * payload.days_used_per_month, 2)
    approx_cost = round(monthly_kwh * 6.00, 2)

    record = {
        "user_id": user["id"],
        "name": payload.name,
        "category": payload.category.lower(),
        "brand_model": payload.brand_model,
        "is_inverter": bool(payload.is_inverter),
        "appliance_type": payload.appliance_type or "standard",
        "quantity": payload.quantity,
        "rated_wattage": payload.rated_wattage,
        "daily_usage_hours": payload.daily_usage_hours,
        "days_used_per_month": payload.days_used_per_month,
        "duty_cycle": duty_cycle,
        "efficiency_rating": payload.efficiency_rating,
        "estimated_daily_kwh": daily_kwh,
        "estimated_monthly_kwh": monthly_kwh,
        "estimated_monthly_cost": approx_cost,
    }

    saved = None
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = client.table("appliances").insert(record).execute()
            if res and res.data:
                saved = res.data[0]
        except Exception:
            pass

    if not saved:
        saved = storage_fallback.insert_record("appliances", record)
    return saved


@router.put("/{appliance_id}", response_model=Dict[str, Any])
async def update_appliance(
    appliance_id: str,
    payload: ApplianceCreate,
    user: dict = Depends(get_current_user),
):
    """Updates an existing appliance's wattage, hours, or quantity."""
    duty_cycle = payload.duty_cycle or APPLIANCE_DUTY_CYCLES.get(payload.category.lower(), 1.00)
    if payload.is_inverter and duty_cycle > 0.5:
        duty_cycle = round(duty_cycle * 0.85, 2)

    daily_kwh = round((payload.rated_wattage * payload.daily_usage_hours * payload.quantity * duty_cycle) / 1000.0, 3)
    monthly_kwh = round(daily_kwh * payload.days_used_per_month, 2)
    approx_cost = round(monthly_kwh * 6.00, 2)

    update_data = {
        "name": payload.name,
        "category": payload.category.lower(),
        "brand_model": payload.brand_model,
        "is_inverter": bool(payload.is_inverter),
        "appliance_type": payload.appliance_type or "standard",
        "quantity": payload.quantity,
        "rated_wattage": payload.rated_wattage,
        "daily_usage_hours": payload.daily_usage_hours,
        "days_used_per_month": payload.days_used_per_month,
        "duty_cycle": duty_cycle,
        "efficiency_rating": payload.efficiency_rating,
        "estimated_daily_kwh": daily_kwh,
        "estimated_monthly_kwh": monthly_kwh,
        "estimated_monthly_cost": approx_cost,
    }

    updated = None
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = (
                client.table("appliances")
                .update(update_data)
                .eq("id", appliance_id)
                .eq("user_id", user["id"])
                .execute()
            )
            if res and res.data:
                updated = res.data[0]
        except Exception:
            pass
    else:
        updated = storage_fallback.update_record("appliances", appliance_id, update_data, user_id=user["id"])

    if not updated:
        raise HTTPException(status_code=404, detail="Appliance not found")
    return updated


@router.get("", response_model=List[Dict[str, Any]])
async def list_appliances(user: dict = Depends(get_current_user)):
    """Lists user appliances ranked from highest to lowest monthly consumption."""
    return fetch_user_appliances(user)


@router.get("/reconciliation", response_model=Dict[str, Any])
async def reconcile_appliances_with_bill(user: dict = Depends(get_current_user)):
    """
    Reconciles actual verified meter consumption from latest electricity bill
    with sum of estimated appliance consumption.
    """
    bills = fetch_user_bills(user, ascending=False, limit=1)
    appliances = fetch_user_appliances(user)
    household = fetch_user_household(user)

    latest_bill = bills[0] if bills else None
    app_sum = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
    actual_units = float(latest_bill["units_consumed"]) if latest_bill else app_sum

    provider = household.get("electricity_provider", "APSPDCL")
    sanctioned_load = float(household.get("sanctioned_load_kw", 2.0))

    result = ReconciliationService.reconcile_bill_and_appliances(
        actual_meter_units=actual_units,
        appliances=appliances,
        provider_name=provider,
        sanctioned_load_kw=sanctioned_load,
    )
    result["has_verified_bill"] = latest_bill is not None
    return result


@router.delete("/{appliance_id}")
async def delete_appliance(appliance_id: str, user: dict = Depends(get_current_user)):
    """Deletes an appliance record."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            client.table("appliances").delete().eq("id", appliance_id).eq("user_id", user["id"]).execute()
        except Exception:
            pass
    else:
        storage_fallback.delete_record("appliances", appliance_id, user_id=user["id"])
    return {"status": "deleted", "id": appliance_id}
