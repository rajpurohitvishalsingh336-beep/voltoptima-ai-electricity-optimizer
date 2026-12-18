from typing import Any, Dict
from fastapi import APIRouter, Depends

from app.core.data_repo import fetch_user_bills, fetch_user_household
from app.core.supabase_client import get_current_user
from app.services.environmental_calculator import EnvironmentalCalculator

router = APIRouter(prefix="/environmental", tags=["Environmental Impact"])


@router.get("/impact", response_model=Dict[str, Any])
async def get_user_environmental_impact(user: dict = Depends(get_current_user)):
    """
    Computes cumulative CO2 emissions avoided and tree equivalents based on
    the user's verified historical energy reductions (comparing consecutive billing cycles).
    """
    bills = fetch_user_bills(user, ascending=True)
    household = fetch_user_household(user)
    grid_factor = float(household.get("grid_emission_factor", 0.8200))

    cumulative_units_saved = 0.0
    if len(bills) >= 2:
        prev_units = float(bills[0].get("units_consumed", 0.0))
        for b in bills[1:]:
            curr = float(b.get("units_consumed", 0.0))
            if curr < prev_units:
                cumulative_units_saved += prev_units - curr
            prev_units = curr

    impact = EnvironmentalCalculator.calculate_impact(
        cumulative_units_saved, grid_emission_factor=grid_factor
    )

    return {
        "user_id": user["id"],
        "bills_analyzed": len(bills),
        "cumulative_units_saved_kwh": impact["units_saved_kwh"],
        "co2_avoided_kg": impact["co2_avoided_kg"],
        "trees_equivalent": impact["trees_equivalent"],
        "coal_avoided_kg": impact["coal_avoided_kg"],
        "car_km_avoided": impact["car_km_avoided"],
        "grid_emission_factor": impact["grid_emission_factor"],
        "emission_factor_source": impact["emission_factor_source"],
        "methodology": impact["methodology"],
    }
