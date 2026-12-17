from typing import Any, Dict
from fastapi import APIRouter, Depends

from app.core.data_repo import (
    fetch_user_appliances,
    fetch_user_bills,
    fetch_user_household,
)
from app.core.supabase_client import get_current_user
from app.dsa_algorithms.sorting import ApplianceSorter
from app.ml_models.ml_pipeline import ElectricityMLEngine
from app.optimization_engine.plan_generator import OptimizationPlanGenerator

router = APIRouter(prefix="/reports", tags=["Final Analysis Report Generation"])


@router.get("/summary", response_model=Dict[str, Any])
async def get_comprehensive_report_data(user: dict = Depends(get_current_user)):
    """
    Assembles complete final-year project analysis dossier using the authenticated
    user's real verified bills, appliance roster, ML evaluations, and DSA optimization plans.
    """
    user_id = user["id"]
    bills = fetch_user_bills(user, ascending=True)
    appliances = fetch_user_appliances(user)
    household = fetch_user_household(user)

    provider = household.get("electricity_provider", "APSPDCL")
    sanctioned_load = float(household.get("sanctioned_load_kw", 2.0))
    latest_bill = bills[-1] if bills else None
    total_app_kwh = round(sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances), 2)
    actual_units = float(latest_bill.get("units_consumed", 0.0)) if latest_bill else total_app_kwh

    sorted_appliances = ApplianceSorter.merge_sort(appliances, key="estimated_monthly_kwh", descending=True)

    plans = OptimizationPlanGenerator.generate_all_plans(
        appliances=appliances,
        actual_meter_units=actual_units,
        sanctioned_load_kw=sanctioned_load,
        provider_name=provider,
    )

    lr = ElectricityMLEngine.run_linear_regression(bills)
    rf = ElectricityMLEngine.train_and_forecast_random_forest(
        bills, appliances, sanctioned_load_kw=sanctioned_load
    )
    iso = ElectricityMLEngine.detect_consumption_anomalies(bills)
    km = ElectricityMLEngine.cluster_consumption_profiles(actual_units)
    seasonal = ElectricityMLEngine.analyze_seasonal_consumption(bills)

    unallocated = round(max(0.0, actual_units - total_app_kwh), 2)

    return {
        "project_title": "VoltOptima – AI & ML Electricity Consumption Optimizer using DSA",
        "academic_context": "B.Tech Computer Science & Engineering Final-Year Project",
        "household_id": user_id,
        "has_data": bool(bills or appliances),
        "electricity_provider": f"{provider} ({household.get('state', 'Andhra Pradesh')})",
        "tariff_schedule": "APERC FY 2026-27 Category I(A) Domestic Telescopic",
        "bill_summary": {
            "bills_count": len(bills),
            "latest_bill_month": latest_bill.get("bill_month") if latest_bill else None,
            "latest_bill_year": latest_bill.get("bill_year") if latest_bill else None,
            "actual_meter_units": round(actual_units, 1),
            "total_payable_inr": float(latest_bill.get("total_amount", 0.0)) if latest_bill else 0.0,
            "total_appliance_kwh": total_app_kwh,
            "unallocated_standby_units": unallocated,
            "unallocated_percentage": round((unallocated / actual_units) * 100.0, 1) if actual_units > 0 else 0.0,
        },
        "appliances_roster": sorted_appliances,
        "dsa_optimization_plans": plans["plans"],
        "ml_engine_results": {
            "linear_regression": lr,
            "random_forest": rf,
            "isolation_forest": iso,
            "kmeans_clustering": km,
            "seasonal_analysis": seasonal,
        },
        "environmental_impact": {
            "grid_emission_factor": 0.820,
            "source": "Central Electricity Authority (CEA) India Database v19",
            "potential_co2_avoided_kg_monthly": plans["plans"]["balanced"]["co2_avoided_kg"],
        },
    }
