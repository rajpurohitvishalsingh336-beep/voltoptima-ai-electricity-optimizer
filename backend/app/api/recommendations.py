from typing import Any, Dict, List
from fastapi import APIRouter, Depends

from app.core.data_repo import (
    fetch_user_appliances,
    fetch_user_bills,
    fetch_user_household,
)
from app.core.supabase_client import get_current_user
from app.optimization_engine.plan_generator import OptimizationPlanGenerator
from app.services.ai_service import OpenAIService
from app.services.tariff_engine import TariffEngine

router = APIRouter(prefix="/recommendations", tags=["Personalized Recommendations"])


def _estimate_marginal_saving(
    current_units: float,
    saved_kwh: float,
    sanctioned_load_kw: float,
    provider_name: str,
) -> float:
    """Computes exact INR reduction using the official APERC / DISCOM tariff engine."""
    if saved_kwh <= 0:
        return 0.0
    base_units = max(current_units, saved_kwh)
    before = TariffEngine.calculate_bill(base_units, sanctioned_load_kw, provider_name)
    after = TariffEngine.calculate_bill(max(0.0, base_units - saved_kwh), sanctioned_load_kw, provider_name)
    return max(0.0, round(before["total_payable"] - after["total_payable"], 2))


@router.get("", response_model=List[Dict[str, Any]])
async def get_personalized_recommendations(user: dict = Depends(get_current_user)):
    """
    Synthesizes deterministic, tariff-accurate electricity saving recommendations
    strictly derived from the user's verified bills, appliances, and DISCOM tariff.
    """
    appliances = fetch_user_appliances(user)
    bills = fetch_user_bills(user, ascending=False, limit=2)
    household = fetch_user_household(user)

    provider = household.get("electricity_provider", "APSPDCL")
    sanctioned_load = float(household.get("sanctioned_load_kw", 2.0))
    app_total = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
    current_units = float(bills[0].get("units_consumed", app_total)) if bills else app_total

    recommendations: List[Dict[str, Any]] = []

    # 1. Air Conditioner Optimization
    ac_list = [a for a in appliances if a.get("category") == "air_conditioner"]
    if ac_list:
        total_ac_kwh = sum(float(a.get("estimated_monthly_kwh", 0)) for a in ac_list)
        saved_kwh = round(total_ac_kwh * 0.20, 1)
        saved_rs = _estimate_marginal_saving(current_units, saved_kwh, sanctioned_load, provider)
        recommendations.append(
            {
                "title": "Set AC Thermostat to 24°C Standard",
                "finding": f"Your air conditioners contribute {total_ac_kwh:.1f} kWh/month to your electricity load.",
                "evidence": f"Registered {len(ac_list)} AC unit(s) running ~{ac_list[0].get('daily_usage_hours')} hrs/day.",
                "recommended_action": "Set thermostat to 24°C instead of 18–21°C and pair with a ceiling fan. Each degree higher saves ~6% energy.",
                "appliance_category": "air_conditioner",
                "estimated_units_saved_monthly": saved_kwh,
                "estimated_cost_saved_monthly": saved_rs,
                "difficulty": "easy",
                "priority": "high",
                "confidence_level": "high",
            }
        )

    # 2. Water Heater / Geyser Optimization
    geyser_list = [a for a in appliances if a.get("category") == "water_heater"]
    if geyser_list:
        g = geyser_list[0]
        w = float(g.get("rated_wattage", 2000))
        hrs = float(g.get("daily_usage_hours", 1.0))
        if hrs >= 0.75:
            saved_kwh = round((w * 0.33 * 30) / 1000.0, 1)
            saved_rs = _estimate_marginal_saving(current_units, saved_kwh, sanctioned_load, provider)
            recommendations.append(
                {
                    "title": "Turn Off Water Heater Promptly After Heating",
                    "finding": f"Water heater runs {hrs} hrs/day at {w:.0f}W.",
                    "evidence": f"Estimated consumption: {g.get('estimated_monthly_kwh')} kWh/month.",
                    "recommended_action": "Switch off immediately once heated or install a timer switch to eliminate standby reheating cycles.",
                    "appliance_category": "water_heater",
                    "estimated_units_saved_monthly": saved_kwh,
                    "estimated_cost_saved_monthly": saved_rs,
                    "difficulty": "easy",
                    "priority": "medium",
                    "confidence_level": "high",
                }
            )

    # 3. BLDC Fan Upgrade (only when induction fans >= 60W are present)
    fans = [a for a in appliances if a.get("category") == "ceiling_fan"]
    if fans:
        f = fans[0]
        w = float(f.get("rated_wattage", 75))
        qty = int(f.get("quantity", 1))
        hrs = float(f.get("daily_usage_hours", 10))
        if w >= 60:
            saved_kwh = round(((w - 28) * hrs * qty * 30) / 1000.0, 1)
            saved_rs = _estimate_marginal_saving(current_units, saved_kwh, sanctioned_load, provider)
            recommendations.append(
                {
                    "title": f"Upgrade {qty} Ceiling Fan(s) to 28W BLDC Motors",
                    "finding": f"Conventional {w:.0f}W ceiling fans operate {hrs} hrs/day.",
                    "evidence": f"Current fan load is {f.get('estimated_monthly_kwh')} kWh/month.",
                    "recommended_action": "Replace induction fans with 5-star 28W BLDC fans to cut fan power draw by over 60%.",
                    "appliance_category": "ceiling_fan",
                    "estimated_units_saved_monthly": saved_kwh,
                    "estimated_cost_saved_monthly": saved_rs,
                    "difficulty": "medium",
                    "priority": "medium",
                    "confidence_level": "high",
                }
            )

    # 4. Rooftop Solar Net Metering for higher-slab households (>= 200 kWh/mo)
    if current_units >= 200:
        solar_offset = round(current_units * 0.80, 1)
        saved_rs = _estimate_marginal_saving(current_units, solar_offset, sanctioned_load, provider)
        recommendations.append(
            {
                "title": "Evaluate 2–3 kW Rooftop Solar Net Metering",
                "finding": f"Monthly usage (~{current_units:.0f} kWh) enters higher {provider} telescopic tariff slabs.",
                "evidence": f"Units above 225 kWh incur ₹8.75/unit under APERC Category I(A).",
                "recommended_action": "Assess PM Surya Ghar rooftop solar net metering to offset 80% of daytime grid consumption.",
                "appliance_category": "other",
                "estimated_units_saved_monthly": solar_offset,
                "estimated_cost_saved_monthly": saved_rs,
                "difficulty": "hard",
                "priority": "high",
                "confidence_level": "high",
            }
        )

    if not recommendations:
        recommendations.append(
            {
                "title": "Register Household Appliances for Tailored Savings",
                "finding": "Insufficient appliance data to compute device-specific savings.",
                "evidence": f"Currently {len(appliances)} appliance(s) registered.",
                "recommended_action": "Add AC, refrigerator, geyser, and ceiling fans under Select Appliances to unlock APERC-verified savings.",
                "appliance_category": "other",
                "estimated_units_saved_monthly": 0.0,
                "estimated_cost_saved_monthly": 0.0,
                "difficulty": "easy",
                "priority": "high",
                "confidence_level": "medium",
            }
        )

    return recommendations


@router.get("/ai-insights", response_model=Dict[str, Any])
async def get_ai_recommendation_insights(user: dict = Depends(get_current_user)):
    """Uses OpenAI Responses API (or deterministic fallback) to explain and prioritize savings."""
    appliances = fetch_user_appliances(user)
    bills = fetch_user_bills(user, ascending=True)
    household = fetch_user_household(user)
    provider = household.get("electricity_provider", "APSPDCL")
    sanctioned_load = float(household.get("sanctioned_load_kw", 2.0))
    app_sum = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
    actual_units = float(bills[-1].get("units_consumed", app_sum)) if bills else app_sum

    plans = OptimizationPlanGenerator.generate_all_plans(
        appliances=appliances,
        actual_meter_units=actual_units,
        sanctioned_load_kw=sanctioned_load,
        provider_name=provider,
    )
    ai_res = OpenAIService.explain_and_prioritize_optimization(
        plans_result=plans,
        appliances=appliances,
        household_meta=household,
    )

    if ai_res.get("ok"):
        return {"ai_powered": True, "summary": ai_res["text"], "plans": plans["plans"]}

    balanced = plans["plans"]["balanced"]
    return {
        "ai_powered": False,
        "summary": (
            f"Deterministic Priority Summary ({provider}): Implementing the Balanced Plan saves "
            f"{balanced['monthly_kwh_saved']} kWh/month (₹{balanced['monthly_money_saved_rs']:.2f}/mo)."
        ),
        "plans": plans["plans"],
    }
