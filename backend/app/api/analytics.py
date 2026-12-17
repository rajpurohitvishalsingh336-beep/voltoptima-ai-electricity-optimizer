from typing import Any, Dict
from fastapi import APIRouter, Depends

from app.core.data_repo import (
    fetch_user_anomalies,
    fetch_user_bills,
    fetch_user_household,
)
from app.core.supabase_client import get_current_user

router = APIRouter(prefix="/analytics", tags=["Analytics & Anomaly Detection"])


@router.get("/overview", response_model=Dict[str, Any])
async def get_analytics_overview(user: dict = Depends(get_current_user)):
    """
    Returns verified historical consumption analytics, MoM trends,
    budget comparisons, and active anomaly alerts for the authenticated user.
    """
    bills = fetch_user_bills(user, ascending=True)
    household = fetch_user_household(user)
    anomalies = fetch_user_anomalies(user)

    budget = float(household.get("monthly_budget", 2500.0))
    currency = household.get("currency", "INR")
    provider = household.get("electricity_provider", "APSPDCL")

    if not bills:
        return {
            "has_data": False,
            "message": "No electricity bills uploaded yet. Upload your monthly bills to view analytics.",
            "monthly_budget": budget,
            "currency": currency,
            "provider_name": provider,
            "anomalies": anomalies,
            "chart_data": [],
        }

    units_list = [float(b["units_consumed"]) for b in bills]
    cost_list = [float(b["total_amount"]) for b in bills]

    latest_bill = bills[-1]
    prev_bill = bills[-2] if len(bills) >= 2 else None

    mom_units_pct = 0.0
    mom_cost_pct = 0.0
    if prev_bill and float(prev_bill["units_consumed"]) > 0:
        mom_units_pct = round(
            ((float(latest_bill["units_consumed"]) - float(prev_bill["units_consumed"])) / float(prev_bill["units_consumed"])) * 100.0,
            1,
        )
    if prev_bill and float(prev_bill["total_amount"]) > 0:
        mom_cost_pct = round(
            ((float(latest_bill["total_amount"]) - float(prev_bill["total_amount"])) / float(prev_bill["total_amount"])) * 100.0,
            1,
        )

    avg_monthly_units = round(sum(units_list) / len(units_list), 1)
    avg_monthly_cost = round(sum(cost_list) / len(cost_list), 2)
    max_bill = max(bills, key=lambda b: float(b["units_consumed"]))
    min_bill = min(bills, key=lambda b: float(b["units_consumed"]))

    chart_data = [
        {
            "month_label": f"{b['bill_month']}/{str(b['bill_year'])[-2:]}",
            "units": float(b["units_consumed"]),
            "cost": float(b["total_amount"]),
            "budget": budget,
        }
        for b in bills
    ]

    latest_cost = float(latest_bill["total_amount"])
    budget_variance = round(latest_cost - budget, 2)

    return {
        "has_data": True,
        "provider_name": provider,
        "sanctioned_load_kw": float(household.get("sanctioned_load_kw", 2.0)),
        "latest_bill": latest_bill,
        "mom_units_change_percent": mom_units_pct,
        "mom_cost_change_percent": mom_cost_pct,
        "avg_monthly_units": avg_monthly_units,
        "avg_monthly_cost": avg_monthly_cost,
        "highest_consumption_month": f"{max_bill['bill_month']}/{max_bill['bill_year']} ({max_bill['units_consumed']} kWh)",
        "lowest_consumption_month": f"{min_bill['bill_month']}/{min_bill['bill_year']} ({min_bill['units_consumed']} kWh)",
        "monthly_budget": budget,
        "budget_variance": budget_variance,
        "is_over_budget": budget_variance > 0,
        "chart_data": chart_data,
        "anomalies": anomalies,
    }
