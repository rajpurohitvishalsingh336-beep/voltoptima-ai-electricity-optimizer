from typing import Any, Dict
from fastapi import APIRouter, Depends

from app.core.data_repo import fetch_user_household
from app.core.supabase_client import get_current_user
from app.schemas.simulator import SimulationRequest
from app.services.environmental_calculator import EnvironmentalCalculator
from app.services.tariff_engine import TariffEngine

router = APIRouter(prefix="/simulator", tags=["Energy Savings Simulator"])


@router.post("/simulate", response_model=Dict[str, Any])
async def run_simulation(
    payload: SimulationRequest,
    user: dict = Depends(get_current_user),
):
    """
    Simulates the exact impact of adjusting appliance usage hours using
    deterministic physics + authoritative APERC FY 2026-27 tariff slabs.
    """
    household = fetch_user_household(user)
    provider = payload.provider_name or household.get("electricity_provider", "APSPDCL")
    sanctioned_load = payload.sanctioned_load_kw or float(household.get("sanctioned_load_kw", 2.0))

    orig_total_kwh = 0.0
    new_total_kwh = 0.0
    comparison_items = []

    for adj in payload.adjustments:
        w = float(adj.rated_wattage)
        qty = int(adj.quantity)
        days = int(adj.days_used_per_month)
        duty = float(adj.duty_cycle)

        orig_kwh = (w * float(adj.original_daily_hours) * qty * days * duty) / 1000.0
        new_kwh = (w * float(adj.new_daily_hours) * qty * days * duty) / 1000.0

        orig_total_kwh += orig_kwh
        new_total_kwh += new_kwh

        comparison_items.append(
            {
                "name": adj.name,
                "category": adj.category,
                "original_hours": adj.original_daily_hours,
                "new_hours": adj.new_daily_hours,
                "original_kwh": round(orig_kwh, 2),
                "new_kwh": round(new_kwh, 2),
                "units_saved": round(orig_kwh - new_kwh, 2),
            }
        )

    units_saved = max(0.0, round(orig_total_kwh - new_total_kwh, 2))
    pct_reduction = round((units_saved / orig_total_kwh) * 100.0, 1) if orig_total_kwh > 0 else 0.0

    orig_bill = TariffEngine.calculate_bill(
        units_consumed=orig_total_kwh,
        sanctioned_load_kw=sanctioned_load,
        provider_name=provider,
    )
    new_bill = TariffEngine.calculate_bill(
        units_consumed=new_total_kwh,
        sanctioned_load_kw=sanctioned_load,
        provider_name=provider,
    )

    money_saved = max(0.0, round(orig_bill["total_payable"] - new_bill["total_payable"], 2))
    env = EnvironmentalCalculator.calculate_impact(
        units_saved, grid_emission_factor=float(household.get("grid_emission_factor", 0.8200))
    )

    return {
        "provider_name": orig_bill["provider_name"],
        "original_monthly_kwh": round(orig_total_kwh, 2),
        "new_monthly_kwh": round(new_total_kwh, 2),
        "units_saved_monthly": units_saved,
        "percentage_reduction": pct_reduction,
        "original_estimated_bill": orig_bill["total_payable"],
        "new_estimated_bill": new_bill["total_payable"],
        "money_saved_monthly": money_saved,
        "co2_avoided_kg": env["co2_avoided_kg"],
        "trees_equivalent": env["trees_equivalent"],
        "appliance_breakdown": comparison_items,
        "note": "Calculations reflect deterministic engineering estimates using official APERC FY 2026-27 tariff slabs.",
    }
