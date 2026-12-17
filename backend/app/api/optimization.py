from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from app.core.data_repo import (
    fetch_user_appliances,
    fetch_user_bills,
    fetch_user_goals,
    fetch_user_household,
    save_user_goals,
)
from app.core.supabase_client import get_current_user
from app.dsa_algorithms.dynamic_programming import DynamicProgrammingScheduler
from app.dsa_algorithms.graph_scheduler import ApplianceDependencyGraph
from app.dsa_algorithms.sorting import ApplianceSorter
from app.ml_models.ml_pipeline import ElectricityMLEngine
from app.optimization_engine.plan_generator import OptimizationPlanGenerator
from app.services.ai_service import OpenAIService

router = APIRouter(prefix="/optimization", tags=["ML & DSA Optimization Engine"])


class OptimizationGoalRequest(BaseModel):
    goals: List[str] = Field(..., description="Selected optimization objectives")
    target_reduction_percent: Optional[float] = Field(15.0, ge=5.0, le=40.0)
    desired_monthly_budget: Optional[float] = Field(2500.0, ge=500.0)
    protected_appliances: Optional[List[str]] = Field(default_factory=list)
    preference_priority: Optional[str] = Field("minimum_cost")
    comfort_priority_level: Optional[str] = Field("balanced")


@router.post("/goals", response_model=Dict[str, Any])
async def save_user_optimization_goals(
    payload: OptimizationGoalRequest,
    user: dict = Depends(get_current_user),
):
    """Saves the consumer's chosen optimization objectives and constraints."""
    record = {
        "user_id": user["id"],
        "goals": payload.goals,
        "target_reduction_percent": payload.target_reduction_percent,
        "desired_monthly_budget": payload.desired_monthly_budget,
        "protected_appliances": payload.protected_appliances or [],
        "preference_priority": payload.preference_priority,
        "comfort_priority_level": payload.comfort_priority_level,
    }
    saved = save_user_goals(user, record)
    return {"status": "saved", "goals": saved}


@router.get("/goals", response_model=Dict[str, Any])
async def get_user_optimization_goals(user: dict = Depends(get_current_user)):
    """Returns saved optimization goals for the authenticated user."""
    return fetch_user_goals(user)


@router.post("/generate-plans", response_model=Dict[str, Any])
async def generate_optimization_plans(
    include_ai: bool = Query(True, description="Include OpenAI prioritized summary when configured"),
    user: dict = Depends(get_current_user),
):
    """
    Core Optimization API (Module D):
    Executes DSA Greedy Algorithm & Priority Queue with APERC FY 2026-27 tariff slabs
    to produce deterministic savings plans, plus AI explanation & prioritization.
    """
    appliances = fetch_user_appliances(user)
    bills = fetch_user_bills(user, ascending=True)
    household = fetch_user_household(user)
    goals = fetch_user_goals(user)

    provider = household.get("electricity_provider", "APSPDCL")
    sanctioned_load = float(household.get("sanctioned_load_kw", 2.0))
    app_sum = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
    actual_meter_units = float(bills[-1].get("units_consumed", app_sum)) if bills else app_sum

    protected = goals.get("protected_appliances", ["refrigerator"])
    target_pct = float(goals.get("target_reduction_percent", 15.0))

    plans_res = OptimizationPlanGenerator.generate_all_plans(
        appliances=appliances,
        actual_meter_units=actual_meter_units,
        sanctioned_load_kw=sanctioned_load,
        provider_name=provider,
        protected_appliances=protected,
        user_target_reduction_pct=target_pct,
    )

    ai_summary = None
    ai_powered = False
    if include_ai and appliances:
        ai_res = OpenAIService.explain_and_prioritize_optimization(
            plans_result=plans_res,
            appliances=appliances,
            household_meta=household,
        )
        if ai_res.get("ok"):
            ai_summary = ai_res["text"]
            ai_powered = True

    if not ai_summary:
        balanced = plans_res["plans"]["balanced"]
        top_items = balanced.get("recommendations", [])[:3]
        if top_items:
            bullets = "; ".join(
                f"{r['appliance_name']} (-{r['daily_hours_reduced']}h/day, save ₹{r['estimated_cost_saved_monthly']}/mo)"
                for r in top_items
            )
            ai_summary = (
                f"Balanced Plan ({provider}) targets {balanced['monthly_kwh_saved']} kWh/mo savings "
                f"(₹{balanced['monthly_money_saved_rs']:.2f}/mo, {balanced['co2_avoided_kg']} kg CO₂ avoided). "
                f"Top priorities: {bullets}."
            )
        else:
            ai_summary = "Add household appliances to generate personalized optimization steps."

    plans_res["ai_summary"] = ai_summary
    plans_res["ai_powered"] = ai_powered
    return plans_res


@router.get("/ml-analysis", response_model=Dict[str, Any])
async def get_ml_analytics_summary(
    include_ai: bool = Query(True, description="Include OpenAI ML narrative when configured"),
    user: dict = Depends(get_current_user),
):
    """
    Executes complete Machine Learning pipeline (Module A):
    1. Linear Regression (OLS Trendline)
    2. Random Forest Regressor (Multivariate prediction with honest metrics)
    3. Isolation Forest (Anomaly Outliers)
    4. K-Means Clustering (Household Consumption Cohort)
    5. Seasonal Consumption Analysis (Summer / Monsoon / Winter)
    6. Appliance-Wise Tariff-Attributed Analysis + DSA Algorithms
    """
    bills = fetch_user_bills(user, ascending=True)
    appliances = fetch_user_appliances(user)
    household = fetch_user_household(user)

    provider = household.get("electricity_provider", "APSPDCL")
    sanctioned_load = float(household.get("sanctioned_load_kw", 2.0))

    lr_res = ElectricityMLEngine.run_linear_regression(bills)
    rf_res = ElectricityMLEngine.train_and_forecast_random_forest(
        bills, appliances, sanctioned_load_kw=sanctioned_load
    )
    iso_res = ElectricityMLEngine.detect_consumption_anomalies(bills)
    seasonal_res = ElectricityMLEngine.analyze_seasonal_consumption(bills)

    app_sum = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
    latest_units = float(bills[-1].get("units_consumed", app_sum)) if bills else app_sum

    km_res = ElectricityMLEngine.cluster_consumption_profiles(latest_units)
    app_analysis = ElectricityMLEngine.analyze_appliance_consumption(
        appliances=appliances,
        actual_meter_units=latest_units,
        provider_name=provider,
        sanctioned_load_kw=sanctioned_load,
    )

    ranked_merge = ApplianceSorter.merge_sort(appliances, key="estimated_monthly_kwh", descending=True)
    ranked_heap = ApplianceSorter.heap_sort(appliances, key="estimated_monthly_kwh", descending=True)

    max_daily_budget = round(max(latest_units, 30.0) / 30.0, 2)
    dp_res = DynamicProgrammingScheduler.optimize_energy_allocation(
        appliances, max_daily_budget_kwh=max_daily_budget
    )

    graph = ApplianceDependencyGraph()
    for a in appliances:
        graph.add_appliance(a.get("name"), float(a.get("rated_wattage", 100)), a.get("category", "general"))
    if any("pump" in str(a.get("name", "")).lower() for a in appliances) and any(
        "geyser" in str(a.get("name", "")).lower() for a in appliances
    ):
        pump = next(a["name"] for a in appliances if "pump" in str(a.get("name", "")).lower())
        geyser = next(a["name"] for a in appliances if "geyser" in str(a.get("name", "")).lower())
        graph.add_dependency(pump, geyser)
    topo_res = graph.topological_sort_kahns()
    conflicts = graph.check_peak_load_conflicts(sanctioned_load_kw=sanctioned_load)

    ml_payload = {
        "status": "success",
        "bills_count": len(bills),
        "appliances_count": len(appliances),
        "latest_meter_units": round(latest_units, 1),
        "provider_name": provider,
        "linear_regression": lr_res,
        "random_forest": rf_res,
        "isolation_forest": iso_res,
        "kmeans_clustering": km_res,
        "seasonal_analysis": seasonal_res,
        "appliance_analysis": app_analysis,
        "dsa_merge_sort_ranking": ranked_merge,
        "dsa_heap_sort_ranking": ranked_heap,
        "dsa_dynamic_programming": dp_res,
        "dsa_graph_scheduling": {
            "topological_sequence": topo_res,
            "peak_load_conflicts": conflicts,
        },
    }

    ai_explanation = None
    ai_powered = False
    if include_ai:
        ai_res = OpenAIService.explain_ml_insights(
            ml_summary={
                "linear_regression": lr_res,
                "random_forest": rf_res,
                "isolation_forest": iso_res,
                "seasonal_analysis": seasonal_res,
                "kmeans_clustering": km_res,
            },
            household_meta=household,
        )
        if ai_res.get("ok"):
            ai_explanation = ai_res["text"]
            ai_powered = True

    if not ai_explanation:
        if rf_res.get("is_ml_trained"):
            m = rf_res.get("evaluation_metrics", {})
            ai_explanation = (
                f"Random Forest predicted {rf_res['predicted_units']} kWh next month "
                f"(MAE: {m.get('mae')} kWh, RMSE: {m.get('rmse')} kWh). "
                f"Trend is {lr_res.get('trend_direction', 'stable')}; "
                f"Isolation Forest flagged {iso_res.get('anomaly_count', 0)} anomaly cycle(s)."
            )
        else:
            ai_explanation = rf_res.get("limitation") or "Upload at least 3 bills to activate ML predictions."

    ml_payload["ai_explanation"] = ai_explanation
    ml_payload["ai_powered"] = ai_powered
    return ml_payload
