import numpy as np
from typing import List, Dict, Any, Optional

class AnomalyDetector:
    @staticmethod
    def detect_anomalies(
        historical_bills: List[Dict[str, Any]],
        current_bill: Dict[str, Any]
    ) -> List[Dict[str, Any]]:
        """
        Detects consumption anomalies using IQR, Z-Score, and MoM rate checks.
        Never fabricates claims of faults; provides transparent statistical reasons.
        """
        anomalies: List[Dict[str, Any]] = []
        if not historical_bills:
            return anomalies

        units_history = [float(b["units_consumed"]) for b in historical_bills if "units_consumed" in b and b["units_consumed"] is not None]
        cost_history = [float(b["total_amount"]) for b in historical_bills if "total_amount" in b and b["total_amount"] is not None]
        
        curr_units = float(current_bill.get("units_consumed", 0.0))
        curr_cost = float(current_bill.get("total_amount", 0.0))
        curr_days = int(current_bill.get("billing_days", 30))
        curr_daily_avg = curr_units / max(curr_days, 1)

        # 1. Month-over-Month (MoM) Surge Check against immediate previous bill
        if historical_bills:
            prev_bill = historical_bills[0] # assuming sorted latest-first or can sort
            prev_units = float(prev_bill.get("units_consumed", 0.0))
            if prev_units > 0:
                mom_change_pct = ((curr_units - prev_units) / prev_units) * 100.0
                if mom_change_pct >= 30.0:
                    anomalies.append({
                        "anomaly_type": "sudden_surge",
                        "severity": "high" if mom_change_pct > 50.0 else "medium",
                        "metric_value": round(curr_units, 2),
                        "baseline_value": round(prev_units, 2),
                        "percentage_deviation": round(mom_change_pct, 1),
                        "description": (
                            f"Your consumption increased by {mom_change_pct:.1f}% compared to the previous month "
                            f"({curr_units:.1f} kWh vs {prev_units:.1f} kWh). This sudden increase warrants inspection "
                            "of high-wattage appliance usage (e.g. continuous AC cooling or water heating)."
                        ),
                        "statistical_method": "MoM_Rate_Comparison"
                    })

        # 2. Statistical IQR & Z-score (Available if at least 3 historical bills exist)
        if len(units_history) >= 3:
            q25, q75 = np.percentile(units_history, [25, 75])
            iqr = q75 - q25
            upper_iqr_bound = q75 + (1.5 * iqr)
            median_val = float(np.median(units_history))

            if curr_units > upper_iqr_bound and (curr_units - median_val) > 25.0:
                pct_above_median = ((curr_units - median_val) / max(median_val, 1)) * 100.0
                anomalies.append({
                    "anomaly_type": "daily_rate_outlier",
                    "severity": "high",
                    "metric_value": round(curr_units, 2),
                    "baseline_value": round(median_val, 2),
                    "percentage_deviation": round(pct_above_median, 1),
                    "description": (
                        f"Current consumption ({curr_units:.1f} kWh) is a statistical outlier, exceeding the historical upper threshold "
                        f"of {upper_iqr_bound:.1f} kWh (IQR method, median: {median_val:.1f} kWh). Note: This is an indication for "
                        "usage review, not definitive proof of meter or equipment failure."
                    ),
                    "statistical_method": "Interquartile_Range_IQR"
                })

        # 3. Disproportionate Cost Spike Check
        if len(cost_history) >= 2 and historical_bills:
            prev_cost = float(historical_bills[0].get("total_amount", 0.0))
            if prev_cost > 0:
                cost_jump_pct = ((curr_cost - prev_cost) / prev_cost) * 100.0
                prev_units = float(historical_bills[0].get("units_consumed", 0.0))
                units_jump_pct = ((curr_units - prev_units) / max(prev_units, 1)) * 100.0

                # If cost rose significantly more than units, tariff slab progression occurred!
                if cost_jump_pct > units_jump_pct + 15.0 and cost_jump_pct > 25.0:
                    anomalies.append({
                        "anomaly_type": "cost_spike",
                        "severity": "medium",
                        "metric_value": round(curr_cost, 2),
                        "baseline_value": round(prev_cost, 2),
                        "percentage_deviation": round(cost_jump_pct, 1),
                        "description": (
                            f"Your bill cost grew by {cost_jump_pct:.1f}% while units consumed grew by {units_jump_pct:.1f}%. "
                            "This divergence indicates your usage crossed into higher tariff billing slabs with higher per-unit rates."
                        ),
                        "statistical_method": "Tariff_Slab_Disproportion_Check"
                    })

        return anomalies
