from typing import Any, Dict
from fastapi import APIRouter, Depends

from app.core.data_repo import (
    fetch_user_appliances,
    fetch_user_bills,
    fetch_user_household,
    is_demo_user,
)
from app.core.supabase_client import get_current_user, get_supabase_client
from app.services.ml_forecaster import MLForecaster

router = APIRouter(prefix="/forecasting", tags=["Machine Learning Forecasting"])


@router.get("/predict", response_model=Dict[str, Any])
async def get_forecast(user: dict = Depends(get_current_user)):
    """
    Executes ML forecasting pipeline using Random Forest Regressor or transparent baseline
    models trained on the user's verified historical billing time-series.
    """
    bills = fetch_user_bills(user, ascending=True)
    appliances = fetch_user_appliances(user)
    household = fetch_user_household(user)

    app_kwh = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
    provider = household.get("electricity_provider", "APSPDCL")
    sanctioned_load = float(household.get("sanctioned_load_kw", 2.0))
    budget = float(household.get("monthly_budget", 2500.0))

    forecast = MLForecaster.forecast_next_month(
        historical_bills=bills,
        household_budget=budget,
        sanctioned_load_kw=sanctioned_load,
        provider_name=provider,
        appliances_monthly_kwh=app_kwh,
    )

    if bills:
        last_b = bills[-1]
        target_month = (int(last_b.get("bill_month", 11)) % 12) + 1
        target_year = int(last_b.get("bill_year", 2026)) + (1 if target_month == 1 else 0)
    else:
        target_month = 12
        target_year = 2026

    forecast["target_month"] = target_month
    forecast["target_year"] = target_year

    if not is_demo_user(user) and bills:
        try:
            client = get_supabase_client(user.get("token"))
            client.table("consumption_forecasts").insert(
                {
                    "user_id": user["id"],
                    "target_month": target_month,
                    "target_year": target_year,
                    "model_name": forecast["model_name"],
                    "predicted_units": forecast["predicted_units"],
                    "predicted_bill_amount": forecast["predicted_bill_amount"],
                    "lower_bound_units": forecast["lower_bound_units"],
                    "upper_bound_units": forecast["upper_bound_units"],
                    "budget_exceed_risk": forecast["budget_exceed_risk"],
                    "eval_mae": forecast["eval_mae"],
                    "eval_rmse": forecast["eval_rmse"],
                    "training_samples_count": forecast["training_samples_count"],
                    "features_used": forecast["features_used"],
                }
            ).execute()
        except Exception:
            pass

    return forecast
