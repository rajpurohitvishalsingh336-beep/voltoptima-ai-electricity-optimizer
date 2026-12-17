from typing import List, Dict, Any, Optional
from app.services.tariff_engine import TariffEngine

class ReconciliationService:
    @staticmethod
    def reconcile_bill_and_appliances(
        actual_meter_units: float,
        appliances: List[Dict[str, Any]],
        provider_name: str = "APSPDCL",
        sanctioned_load_kw: float = 2.0
    ) -> Dict[str, Any]:
        """
        Reconciles actual electricity bill meter consumption against registered household appliances.
        Calculates unallocated consumption, explains discrepancies, and attributes telescopic AP tariff costs.
        """
        # 1. Total estimated appliance units
        total_app_kwh = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
        unallocated_kwh = round(actual_meter_units - total_app_kwh, 2)
        unallocated_pct = round((abs(unallocated_kwh) / max(actual_meter_units, 1.0)) * 100.0, 1)

        # 2. Bill cost breakdown under AP tariff
        bill_calc = TariffEngine.calculate_bill(
            units_consumed=actual_meter_units,
            sanctioned_load_kw=sanctioned_load_kw,
            provider_name=provider_name
        )
        total_energy_charges = bill_calc["energy_charges"]

        # 3. Proportional cost attribution
        denom = max(total_app_kwh, 1.0)
        attributed_appliances = []
        for app in appliances:
            kwh = float(app.get("estimated_monthly_kwh", 0.0))
            share_pct = round((kwh / denom) * 100.0, 1) if denom > 0 else 0.0
            attributed_cost = round(total_energy_charges * (kwh / denom), 2)
            
            # Identify high consuming & inefficient patterns
            is_high_consumer = share_pct >= 25.0
            has_long_hours = float(app.get("daily_usage_hours", 0.0)) >= 8.0 and app.get("category") not in ["refrigerator"]
            
            suggested_reduction_hours = 0.0
            potential_savings_rs = 0.0
            if app.get("category") == "air_conditioner" and float(app.get("daily_usage_hours", 0.0)) > 4.0:
                suggested_reduction_hours = 1.5
                saved_kwh = (float(app.get("rated_wattage", 1500)) * suggested_reduction_hours * float(app.get("duty_cycle", 0.70)) * 30) / 1000.0
                potential_savings_rs = round(saved_kwh * 6.50, 0)
            elif app.get("category") == "water_heater" and float(app.get("daily_usage_hours", 0.0)) > 1.0:
                suggested_reduction_hours = 0.5
                saved_kwh = (float(app.get("rated_wattage", 2000)) * suggested_reduction_hours * 30) / 1000.0
                potential_savings_rs = round(saved_kwh * 6.00, 0)

            attributed_appliances.append({
                "id": app.get("id"),
                "name": app.get("name"),
                "category": app.get("category"),
                "brand_model": app.get("brand_model", "Generic / Unspecified"),
                "rated_wattage": app.get("rated_wattage"),
                "quantity": app.get("quantity", 1),
                "daily_usage_hours": app.get("daily_usage_hours"),
                "days_used_per_month": app.get("days_used_per_month", 30),
                "duty_cycle": app.get("duty_cycle", 1.0),
                "is_inverter": app.get("is_inverter", True if "inverter" in str(app.get("name", "")).lower() else False),
                "estimated_daily_kwh": app.get("estimated_daily_kwh"),
                "estimated_monthly_kwh": kwh,
                "attributed_energy_cost": attributed_cost,
                "share_of_appliances_percent": share_pct,
                "is_high_consumer": is_high_consumer,
                "has_long_hours": has_long_hours,
                "suggested_reduction_hours": suggested_reduction_hours,
                "potential_monthly_savings_rs": potential_savings_rs,
            })

        # Sort ranked from highest to lowest consumption
        attributed_appliances.sort(key=lambda x: x["estimated_monthly_kwh"], reverse=True)

        # 4. Determine discrepancy reasons & explanation
        discrepancy_reasons = []
        if unallocated_kwh > 10.0:
            status = "unallocated_units"
            explanation = (
                f"Actual meter recorded {actual_meter_units:.1f} kWh, while registered appliances account for {total_app_kwh:.1f} kWh. "
                f"There is an unallocated consumption of {unallocated_kwh:.1f} kWh ({unallocated_pct}% of total bill)."
            )
            discrepancy_reasons.append({
                "title": "Standby / Vampire Phantom Load",
                "description": "Smart TVs, set-top boxes, Wi-Fi routers, microwave clocks, and plugged phone chargers continuously draw power in standby mode (~15-35 kWh/month)."
            })
            discrepancy_reasons.append({
                "title": "Unregistered Secondary Appliances",
                "description": "Check if electric irons, mixer grinders, kitchen chimneys, immersion rods, or extra LED lighting fixtures were omitted."
            })
            discrepancy_reasons.append({
                "title": "Seasonal Duty Factor Fluctuations",
                "description": "During peak summer months, refrigerators and air conditioners run compressors for extended periods due to higher ambient temperatures in Andhra Pradesh."
            })
        elif unallocated_kwh < -10.0:
            status = "overestimated_appliances"
            explanation = (
                f"Estimated appliance consumption ({total_app_kwh:.1f} kWh) exceeds actual meter consumption ({actual_meter_units:.1f} kWh) "
                f"by {abs(unallocated_kwh):.1f} kWh. Your household operated more efficiently than baseline wattage assumptions."
            )
            discrepancy_reasons.append({
                "title": "Fewer Operating Days or Hours",
                "description": "Some registered appliances may have been turned off when family members were away from home."
            })
            discrepancy_reasons.append({
                "title": "High Energy Star / Inverter Efficiency",
                "description": "Modern 5-star inverter appliances consume substantially less than their rated maximum wattage."
            })
        else:
            status = "closely_matched"
            explanation = (
                f"Appliance estimates ({total_app_kwh:.1f} kWh) match verified meter consumption ({actual_meter_units:.1f} kWh) "
                f"within an exceptional precision margin of {abs(unallocated_kwh):.1f} kWh ({unallocated_pct}%)."
            )

        top_app = attributed_appliances[0] if attributed_appliances else None

        return {
            "actual_meter_units": actual_meter_units,
            "total_estimated_appliance_kwh": total_app_kwh,
            "unallocated_units_kwh": unallocated_kwh,
            "unallocated_cost_inr": round(total_energy_charges * (max(0.0, unallocated_kwh) / max(actual_meter_units, 1.0)), 2),
            "unallocated_percentage": unallocated_pct,
            "reconciliation_status": status,
            "explanation": explanation,
            "discrepancy_reasons": discrepancy_reasons,
            "total_bill_amount": bill_calc["total_payable"],
            "total_energy_charges": total_energy_charges,
            "discom": provider_name,
            "state": "Andhra Pradesh",
            "top_consumer_appliance": top_app["name"] if top_app else "None",
            "top_consumer_cost": top_app["attributed_energy_cost"] if top_app else 0.0,
            "ranked_appliances": attributed_appliances
        }
