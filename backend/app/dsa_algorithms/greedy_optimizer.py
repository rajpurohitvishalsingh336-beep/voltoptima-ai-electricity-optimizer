"""
DATA STRUCTURES AND ALGORITHMS MODULE: GREEDY ALGORITHM
Target: Energy Conservation via Marginal Savings Density

Algorithm Description:
The Greedy Optimizer identifies the most cost-effective and energy-dense usage reductions.
It computes the 'Conservation Efficiency Ratio' (kWh saved per hour of reduced operation)
for each non-essential appliance, sorts candidates, and greedily shaves operating hours
until the user's target reduction percentage (e.g., 10%, 15%, 20%) or budget is satisfied,
strictly respecting safety bounds (e.g., refrigerators never reduced).

Complexity:
- Time Complexity:  O(N log N) dominated by sorting reduction candidates.
- Space Complexity: O(N) auxiliary space to store optimized plan states.
"""

from typing import List, Dict, Any, Optional

class GreedyEnergyOptimizer:
    """
    Greedy strategy: always reduce runtime from the appliance that gives the
    highest kWh reduction per hour of user discomfort, provided it is not an essential appliance.
    """

    ESSENTIAL_CATEGORIES = {
        "refrigerator", 
        "medical_equipment", 
        "security_system", 
        "cctv", 
        "inverter_ups"
    }

    @classmethod
    def optimize_usage(
        cls,
        appliances: List[Dict[str, Any]],
        target_reduction_kwh: float,
        protected_appliance_names: Optional[List[str]] = None,
        max_reduction_fraction: float = 0.35 # Maximum 35% reduction in daily hours for comfort
    ) -> Dict[str, Any]:
        """
        Executes the Greedy Reduction Algorithm.

        Parameters:
        - appliances: List of registered household appliances
        - target_reduction_kwh: Total monthly kWh to conserve
        - protected_appliance_names: Appliances explicitly designated by the user as essential
        - max_reduction_fraction: Maximum allowable reduction fraction for comfort preservation

        Returns:
        - Optimized appliance schedules, daily/monthly kWh saved, and greedy selection traces.
        """
        protected_set = set(name.lower() for name in (protected_appliance_names or []))
        candidates = []

        total_initial_kwh = 0.0

        for a in appliances:
            cat = a.get("category", "").lower()
            name = a.get("name", "").lower()
            orig_kwh = float(a.get("estimated_monthly_kwh", 0.0))
            total_initial_kwh += orig_kwh

            # Essential check: never reduce essential or user-protected appliances
            is_essential = cat in cls.ESSENTIAL_CATEGORIES or name in protected_set or a.get("is_essential", False)
            
            watts = float(a.get("rated_wattage", 100))
            hours = float(a.get("daily_usage_hours", 1.0))
            days = float(a.get("days_used_per_month", 30))
            duty = float(a.get("duty_cycle", 1.0))
            qty = int(a.get("quantity", 1))

            if is_essential or hours <= 0.25:
                continue

            # Marginal conservation rate: kWh saved per 1 hour daily reduction across the month
            kwh_per_daily_hour_reduction = (watts * qty * days * duty) / 1000.0

            # Maximum hours that can be shaved without compromising safety or severe discomfort
            max_shave_hours = round(hours * max_reduction_fraction, 2)
            
            # Category-specific heuristics
            if cat == "water_heater":
                # A geyser needs at most 30-45 mins to heat water
                max_shave_hours = min(max_shave_hours, max(0.0, hours - 0.75))
            elif cat == "air_conditioner":
                max_shave_hours = min(max_shave_hours, max(0.0, hours - 3.0))

            if max_shave_hours > 0 and kwh_per_daily_hour_reduction > 0:
                candidates.append({
                    "raw": a,
                    "name": a.get("name"),
                    "category": cat,
                    "watts": watts,
                    "orig_hours": hours,
                    "kwh_per_hour": kwh_per_daily_hour_reduction,
                    "max_shave_hours": max_shave_hours,
                    "max_possible_kwh_saving": kwh_per_daily_hour_reduction * max_shave_hours
                })

        # GREEDY STEP: Sort candidates by marginal conservation density (kwh_per_hour) descending
        candidates.sort(key=lambda x: x["kwh_per_hour"], reverse=True)

        accumulated_saved_kwh = 0.0
        optimized_schedule = []
        greedy_traces = []

        remaining_target = max(0.0, target_reduction_kwh)

        for c in candidates:
            if remaining_target <= 0.001:
                # Target already reached; keep remaining appliances at original hours
                optimized_schedule.append({
                    "id": c["raw"].get("id"),
                    "name": c["name"],
                    "category": c["category"],
                    "original_daily_hours": c["orig_hours"],
                    "optimized_daily_hours": c["orig_hours"],
                    "daily_hours_reduced": 0.0,
                    "monthly_kwh_saved": 0.0,
                    "reason": "Target already satisfied by higher-density appliances."
                })
                continue

            # Determine how many hours to shave from this candidate
            # Needed hours = remaining_target / kwh_per_hour
            hours_needed = remaining_target / c["kwh_per_hour"]
            hours_shaved = min(c["max_shave_hours"], hours_needed)
            hours_shaved = round(hours_shaved, 2)

            kwh_saved = round(hours_shaved * c["kwh_per_hour"], 2)
            accumulated_saved_kwh += kwh_saved
            remaining_target -= kwh_saved

            new_hours = round(c["orig_hours"] - hours_shaved, 2)

            optimized_schedule.append({
                "id": c["raw"].get("id"),
                "name": c["name"],
                "category": c["category"],
                "original_daily_hours": c["orig_hours"],
                "optimized_daily_hours": new_hours,
                "daily_hours_reduced": hours_shaved,
                "monthly_kwh_saved": kwh_saved,
                "conservation_efficiency": round(c["kwh_per_hour"], 2),
                "reason": f"Greedy choice: High energy density ({c['kwh_per_hour']:.2f} kWh/hr). Shaved {hours_shaved}h/day."
            })

            greedy_traces.append({
                "appliance": c["name"],
                "efficiency_metric": round(c["kwh_per_hour"], 2),
                "hours_shaved": hours_shaved,
                "kwh_yield": kwh_saved
            })

        # Add back essential or untouched appliances
        for a in appliances:
            a_id = a.get("id")
            a_name = a.get("name")
            already_in = False
            for s in optimized_schedule:
                if a_id is not None and s.get("id") == a_id:
                    already_in = True
                    break
                if a_name and s.get("name") == a_name:
                    already_in = True
                    break

            if not already_in:
                optimized_schedule.append({
                    "id": a_id,
                    "name": a.get("name"),
                    "category": a.get("category"),
                    "original_daily_hours": float(a.get("daily_usage_hours", 0.0)),
                    "optimized_daily_hours": float(a.get("daily_usage_hours", 0.0)),
                    "daily_hours_reduced": 0.0,
                    "monthly_kwh_saved": 0.0,
                    "reason": "Essential or protected appliance; exempt from usage reduction."
                })

        new_total_kwh = max(0.0, round(total_initial_kwh - accumulated_saved_kwh, 2))
        pct_reduced = round((accumulated_saved_kwh / total_initial_kwh) * 100.0, 1) if total_initial_kwh > 0 else 0.0

        return {
            "algorithm": "Greedy Marginal Conservation Optimizer",
            "time_complexity": "O(N log N)",
            "space_complexity": "O(N)",
            "initial_total_kwh": round(total_initial_kwh, 2),
            "optimized_total_kwh": new_total_kwh,
            "total_kwh_saved": round(accumulated_saved_kwh, 2),
            "percentage_saved": pct_reduced,
            "target_met": accumulated_saved_kwh >= target_reduction_kwh * 0.95,
            "greedy_selection_steps": greedy_traces,
            "schedules": optimized_schedule
        }
