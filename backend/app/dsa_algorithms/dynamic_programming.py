"""
DATA STRUCTURES AND ALGORITHMS MODULE: DYNAMIC PROGRAMMING
Target: Optimal Appliance Time-Slot & Energy Quota Allocation (Knapsack DP Formulation)

Algorithm Description:
Solves the Multi-Choice Bounded Knapsack Problem for Electrical Appliances:
Given a maximum allowable daily consumption budget/quota W (in discretized Watt-hours or kWh * 100),
we select the optimal operating hours for each flexible appliance to MAXIMIZE total utility/comfort
while STRICTLY STAYING WITHIN the energy budget.

Mathematical Formulation:
State:
  dp[i][w] = Maximum utility achievable considering appliances 1..i with an energy budget of w.
Recurrence Relation:
  dp[i][w] = max(
      dp[i-1][w],                                        # Option 0: Do not run / minimal baseline
      dp[i-1][w - energy(i, h)] + utility(i, h)          # Option h: Run appliance i for h hours
  ) for all allowable hour configurations h.

Complexity:
- Time Complexity:  O(N * W * H) where N = appliances, W = energy quota, H = hour choices.
- Space Complexity: O(N * W) for matrix recovery of optimal schedule choices.
"""

from typing import List, Dict, Any, Tuple

class DynamicProgrammingScheduler:
    """
    DP Knapsack-based optimizer for constrained energy scheduling.
    """

    SCALE_FACTOR = 100  # Discretize 0.01 kWh as 1 integer unit for DP indexing

    @classmethod
    def optimize_energy_allocation(
        cls,
        appliances: List[Dict[str, Any]],
        max_daily_budget_kwh: float,
        priority_weights: Dict[str, float] = None
    ) -> Dict[str, Any]:
        """
        Executes Dynamic Programming Knapsack optimization.

        Parameters:
        - appliances: List of appliances with wattage, duty cycle, and original hours.
        - max_daily_budget_kwh: Maximum allowable daily household consumption (kWh).
        - priority_weights: Category priority weights (higher = more essential to retain).

        Returns:
        - Optimal appliance hour allocations, total utility score, energy consumed, and DP matrix stats.
        """
        weights_map = priority_weights or {
            "refrigerator": 10.0,
            "air_conditioner": 7.0,
            "ceiling_fan": 8.0,
            "water_heater": 6.0,
            "washing_machine": 5.0,
            "lighting": 9.0,
            "laptop": 7.5,
            "television": 4.0,
            "water_pump": 8.5,
            "electric_iron": 3.0,
            "microwave": 3.5,
            "other": 4.0
        }

        # Discrete budget
        W = int(round(max_daily_budget_kwh * cls.SCALE_FACTOR))
        if W <= 0:
            W = 500  # Default 5.0 kWh minimum baseline

        # Prepare discrete candidate states for each appliance
        # For each appliance, candidate choices: [1h, 2h, ... original_hours]
        item_options: List[Dict[str, Any]] = []

        for app in appliances:
            cat = app.get("category", "other").lower()
            w_watts = float(app.get("rated_wattage", 100))
            duty = float(app.get("duty_cycle", 1.0))
            qty = int(app.get("quantity", 1))
            orig_h = float(app.get("daily_usage_hours", 2.0))
            base_priority = weights_map.get(cat, 5.0)

            # Essential appliances must have a non-zero minimum floor
            min_h = orig_h if cat == "refrigerator" else max(0.5, orig_h * 0.4)
            
            # Generate discretized hour choices (step by 0.5 hours)
            choices = []
            h = min_h
            while h <= orig_h + 0.01:
                # Energy in scaled units: (Watts * hours * qty * duty / 1000) * SCALE_FACTOR
                energy_kwh = (w_watts * h * qty * duty) / 1000.0
                scaled_cost = int(round(energy_kwh * cls.SCALE_FACTOR))
                
                # Utility = priority * hours (diminishing return log function)
                utility = base_priority * (h ** 0.8)

                choices.append({
                    "hours": round(h, 2),
                    "scaled_cost": scaled_cost,
                    "kwh": round(energy_kwh, 3),
                    "utility": round(utility, 2)
                })
                h += 0.5

            item_options.append({
                "appliance": app,
                "name": app.get("name"),
                "category": cat,
                "orig_hours": orig_h,
                "orig_kwh": (w_watts * orig_h * qty * duty) / 1000.0,
                "choices": choices
            })

        n = len(item_options)
        if n == 0:
            return {"status": "no_appliances", "allocated": []}

        # Initialize DP table: dp[i][w] = max utility
        # choice_table[i][w] = index of chosen option for backtracking
        dp = [[0.0] * (W + 1) for _ in range(n + 1)]
        choice_table = [[-1] * (W + 1) for _ in range(n + 1)]

        for i in range(1, n + 1):
            curr_item = item_options[i - 1]
            for w in range(W + 1):
                best_util = dp[i - 1][w]
                best_choice_idx = -1

                for c_idx, opt in enumerate(curr_item["choices"]):
                    cost = opt["scaled_cost"]
                    if cost <= w:
                        potential_util = dp[i - 1][w - cost] + opt["utility"]
                        if potential_util > best_util:
                            best_util = potential_util
                            best_choice_idx = c_idx

                dp[i][w] = best_util
                choice_table[i][w] = best_choice_idx

        # Backtrack from (n, W) to recover optimal allocation
        allocated_results = []
        curr_w = W
        total_allocated_kwh = 0.0
        total_utility = dp[n][W]

        for i in range(n, 0, -1):
            curr_item = item_options[i - 1]
            chosen_idx = choice_table[i][curr_w]
            
            if chosen_idx != -1:
                chosen_opt = curr_item["choices"][chosen_idx]
                allocated_results.append({
                    "name": curr_item["name"],
                    "category": curr_item["category"],
                    "original_hours": curr_item["orig_hours"],
                    "optimal_allocated_hours": chosen_opt["hours"],
                    "daily_kwh": chosen_opt["kwh"],
                    "utility_yield": chosen_opt["utility"],
                    "status": "scheduled"
                })
                total_allocated_kwh += chosen_opt["kwh"]
                curr_w -= chosen_opt["scaled_cost"]
            else:
                # Fallback to minimal option
                min_opt = curr_item["choices"][0]
                allocated_results.append({
                    "name": curr_item["name"],
                    "category": curr_item["category"],
                    "original_hours": curr_item["orig_hours"],
                    "optimal_allocated_hours": min_opt["hours"],
                    "daily_kwh": min_opt["kwh"],
                    "utility_yield": min_opt["utility"],
                    "status": "constrained_to_minimum"
                })
                total_allocated_kwh += min_opt["kwh"]
                curr_w = max(0, curr_w - min_opt["scaled_cost"])

        allocated_results.reverse()

        return {
            "algorithm": "Dynamic Programming (Multi-Choice Bounded Knapsack)",
            "time_complexity": "O(N * W * Choices)",
            "space_complexity": "O(N * W)",
            "dp_table_dimensions": f"{n} appliances x {W} energy units",
            "max_daily_budget_kwh": max_daily_budget_kwh,
            "total_allocated_daily_kwh": round(total_allocated_kwh, 2),
            "total_allocated_monthly_kwh": round(total_allocated_kwh * 30, 2),
            "total_utility_score": round(total_utility, 2),
            "budget_utilized_percent": round((total_allocated_kwh / max_daily_budget_kwh) * 100.0, 1) if max_daily_budget_kwh > 0 else 100.0,
            "allocations": allocated_results
        }
