"""
OPTIMIZATION PLAN GENERATOR ENGINE
Target: Multi-Tiered Optimization Strategies (Easy, Balanced, Maximum) using DSA

Principles:
1. Employs Greedy Algorithm & Priority Queue to optimize non-essential appliances.
2. Generates 3 distinct tiers:
   - Tier 1: Easy Savings Plan (5-10% reduction, minimal lifestyle shift).
   - Tier 2: Balanced Savings Plan (15-20% reduction, preserves core comfort).
   - Tier 3: Maximum Savings Plan (25-35% reduction, maximum cost conservation).
3. Strictly protects essential appliances (refrigerator, medical, security).
4. Calculates monetary savings using APERC FY 2026-27 telescopic slab rates.
"""

from typing import List, Dict, Any, Optional
from app.dsa_algorithms.greedy_optimizer import GreedyEnergyOptimizer
from app.dsa_algorithms.priority_queue import RecommendationPriorityQueue
from app.services.tariff_engine import TariffEngine

class OptimizationPlanGenerator:
    """
    Synthesizes actionable, multi-tiered optimization plans.
    """

    @classmethod
    def generate_all_plans(
        cls,
        appliances: List[Dict[str, Any]],
        actual_meter_units: float = 300.0,
        sanctioned_load_kw: float = 2.0,
        provider_name: str = "APSPDCL",
        protected_appliances: Optional[List[str]] = None,
        user_target_reduction_pct: Optional[float] = None
    ) -> Dict[str, Any]:
        """
        Generates Easy, Balanced, and Maximum optimization plans.
        """
        initial_app_kwh = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
        baseline_units = actual_meter_units if actual_meter_units > 0 else initial_app_kwh
        
        orig_bill = TariffEngine.calculate_bill(
            units_consumed=baseline_units,
            sanctioned_load_kw=sanctioned_load_kw,
            provider_name=provider_name
        )

        plans_config = [
            {
                "tier": "easy",
                "name": "Easy Savings Plan",
                "target_pct": 0.08,  # ~8% reduction
                "max_shave_fraction": 0.15, # Shave at most 15% of daily hours
                "description": "Small, effortless habit adjustments with virtually zero impact on daily comfort."
            },
            {
                "tier": "balanced",
                "name": "Balanced Savings Plan",
                "target_pct": 0.16, # ~16% reduction
                "max_shave_fraction": 0.28, # Shave at most 28% of daily hours
                "description": "Smart, balanced scheduling that eliminates idle appliance runtimes while maintaining household comfort."
            },
            {
                "tier": "maximum",
                "name": "Maximum Savings Plan",
                "target_pct": 0.26, # ~26% reduction
                "max_shave_fraction": 0.40, # Shave up to 40% of non-essential hours
                "description": "Aggressive energy conservation strategy maximizing monetary savings without compromising safety."
            }
        ]

        # Override balanced target if user provided an explicit goal
        if user_target_reduction_pct:
            plans_config[1]["target_pct"] = user_target_reduction_pct / 100.0

        generated_plans = {}

        for cfg in plans_config:
            target_kwh = initial_app_kwh * cfg["target_pct"]
            
            # Execute Greedy DSA optimizer
            greedy_res = GreedyEnergyOptimizer.optimize_usage(
                appliances=appliances,
                target_reduction_kwh=target_kwh,
                protected_appliance_names=protected_appliances,
                max_reduction_fraction=cfg["max_shave_fraction"]
            )

            # Re-calculate post-optimization bill
            saved_kwh = greedy_res["total_kwh_saved"]
            new_meter_units = max(0.0, baseline_units - saved_kwh)

            optimized_bill = TariffEngine.calculate_bill(
                units_consumed=new_meter_units,
                sanctioned_load_kw=sanctioned_load_kw,
                provider_name=provider_name
            )

            money_saved = max(0.0, round(orig_bill["total_payable"] - optimized_bill["total_payable"], 2))

            # Prioritize recommendation items via Max-Heap Priority Queue
            pq = RecommendationPriorityQueue()
            for s in greedy_res["schedules"]:
                if s["daily_hours_reduced"] > 0:
                    pq.push({
                        "appliance_name": s["name"],
                        "category": s["category"],
                        "current_daily_hours": s["original_daily_hours"],
                        "suggested_daily_hours": s["optimized_daily_hours"],
                        "daily_hours_reduced": s["daily_hours_reduced"],
                        "daily_units_saved": round(s["monthly_kwh_saved"] / 30.0, 2),
                        "monthly_units_saved": s["monthly_kwh_saved"],
                        "estimated_cost_saved_monthly": round(s["monthly_kwh_saved"] * 6.50, 2),
                        "percentage_reduction": round((s["daily_hours_reduced"] / s["original_daily_hours"]) * 100.0, 1) if s["original_daily_hours"] > 0 else 0,
                        "difficulty": "easy" if cfg["tier"] == "easy" else ("moderate" if cfg["tier"] == "balanced" else "hard"),
                        "reason": s["reason"],
                        "aligns_with_user_goal": True
                    })

            recommendation_items = pq.get_all_sorted()

            generated_plans[cfg["tier"]] = {
                "plan_name": cfg["name"],
                "tier": cfg["tier"],
                "description": cfg["description"],
                "baseline_units": round(baseline_units, 1),
                "optimized_units": round(new_meter_units, 1),
                "monthly_kwh_saved": saved_kwh,
                "percentage_saved": round((saved_kwh / baseline_units) * 100.0, 1) if baseline_units > 0 else 0.0,
                "original_bill_amount": orig_bill["total_payable"],
                "optimized_bill_amount": optimized_bill["total_payable"],
                "monthly_money_saved_rs": money_saved,
                "co2_avoided_kg": round(saved_kwh * 0.820, 1),
                "action_items_count": len(recommendation_items),
                "recommendations": recommendation_items,
                "full_appliance_schedule": greedy_res["schedules"]
            }

        return {
            "status": "success",
            "provider": provider_name,
            "sanctioned_load_kw": sanctioned_load_kw,
            "baseline_bill_amount": orig_bill["total_payable"],
            "plans": generated_plans
        }
