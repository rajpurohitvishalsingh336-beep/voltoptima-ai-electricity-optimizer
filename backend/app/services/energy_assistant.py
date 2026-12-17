from typing import Any, Dict, List, Optional

from app.services.ai_service import OpenAIService
from app.services.ml_forecaster import MLForecaster
from app.services.reconciliation_service import ReconciliationService
from app.services.tariff_engine import TariffEngine


class EnergyAssistantService:
    @staticmethod
    def answer_query(
        query: str,
        user_context: Dict[str, Any],
        conversation_history: Optional[List[Dict[str, str]]] = None,
    ) -> Dict[str, Any]:
        """
        Answers user energy queries grounded strictly in their actual Andhra Pradesh billing,
        appliance inventory, ML forecast, and APERC FY 2026-27 tariff data.
        Uses OpenAI Responses API when configured, with a full deterministic fallback.
        """
        cleaned_query = (query or "").strip()
        if not cleaned_query:
            raise ValueError("Query cannot be empty.")

        history = conversation_history or []
        raw_bills = list(user_context.get("bills", []))
        bills = sorted(
            raw_bills,
            key=lambda b: (int(b.get("bill_year", 2026)), int(b.get("bill_month", 1))),
            reverse=True,
        )
        appliances = list(user_context.get("appliances", []))
        household = dict(user_context.get("household", {}))
        budget = float(household.get("monthly_budget", 2500.0))
        provider = household.get("electricity_provider", "APSPDCL")
        sanctioned_load = float(household.get("sanctioned_load_kw", 2.0))

        latest_bill = bills[0] if bills else None
        prev_bill = bills[1] if len(bills) > 1 else None

        app_total_kwh = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
        actual_units = (
            float(latest_bill.get("units_consumed", 0.0))
            if latest_bill and latest_bill.get("units_consumed") is not None
            else app_total_kwh
        )

        reconciliation = ReconciliationService.reconcile_bill_and_appliances(
            actual_meter_units=actual_units,
            appliances=appliances,
            provider_name=provider,
            sanctioned_load_kw=sanctioned_load,
        )
        sorted_appliances = reconciliation.get("ranked_appliances", [])

        forecast = user_context.get("forecast") or MLForecaster.forecast_next_month(
            historical_bills=bills,
            household_budget=budget,
            sanctioned_load_kw=sanctioned_load,
            provider_name=provider,
            appliances_monthly_kwh=app_total_kwh,
        )

        latest_tariff_calc = (
            TariffEngine.calculate_bill(
                units_consumed=actual_units,
                sanctioned_load_kw=sanctioned_load,
                provider_name=provider,
                subsidies=float(latest_bill.get("subsidies_adjustments", 0.0)) if latest_bill else 0.0,
                arrears=float(latest_bill.get("other_charges", 0.0)) if latest_bill else 0.0,
            )
            if actual_units > 0
            else None
        )

        evidence_payload = {
            "discom": provider,
            "state": household.get("state", "Andhra Pradesh"),
            "bills_count": len(bills),
            "latest_bill_units": latest_bill.get("units_consumed") if latest_bill else None,
            "latest_bill_amount": latest_bill.get("total_amount") if latest_bill else None,
            "total_appliance_kwh": reconciliation.get("total_estimated_appliance_kwh"),
            "unallocated_units_kwh": reconciliation.get("unallocated_units_kwh"),
            "top_appliance": sorted_appliances[0].get("name") if sorted_appliances else None,
            "top_appliance_kwh": sorted_appliances[0].get("estimated_monthly_kwh") if sorted_appliances else None,
            "top_appliance_cost": sorted_appliances[0].get("attributed_energy_cost") if sorted_appliances else None,
            "forecasted_units": forecast.get("predicted_units"),
            "forecasted_cost": forecast.get("predicted_bill_amount"),
        }

        ai_context = {
            "household": household,
            "recent_bills_newest_first": bills[:6],
            "latest_bill_aperc_breakdown": latest_tariff_calc,
            "appliance_reconciliation": reconciliation,
            "next_month_forecast": forecast,
        }

        ai_res = OpenAIService.generate_assistant_reply(
            query=cleaned_query,
            user_context=ai_context,
            conversation_history=history,
        )
        if ai_res.get("ok"):
            return {
                "role": "assistant",
                "content": ai_res["text"],
                "evidence_data": evidence_payload,
                "ai_engine": f"OpenAI Responses API ({ai_res['model']})",
                "is_fallback": False,
            }

        # Deterministic APERC-grounded fallback covering all 8 core user questions
        q_lower = cleaned_query.lower()

        if any(w in q_lower for w in ["last three", "last 3", "compare", "three bills", "3 bills"]):
            if len(bills) >= 2:
                sample = bills[:3]
                rows = "\n".join(
                    f"| {b.get('bill_month')}/{b.get('bill_year')} | {float(b.get('units_consumed', 0)):.1f} kWh | ₹{float(b.get('total_amount', 0)):,.2f} | ₹{float(b.get('energy_charges', 0)):,.2f} |"
                    for b in sample
                )
                oldest = sample[-1]
                newest = sample[0]
                delta_u = float(newest.get("units_consumed", 0)) - float(oldest.get("units_consumed", 0))
                delta_c = float(newest.get("total_amount", 0)) - float(oldest.get("total_amount", 0))
                explanation = (
                    f"### Comparison of Your Last {len(sample)} Electricity Bills ({provider})\n\n"
                    f"| Billing Cycle | Units Consumed | Total Payable | Energy Charges |\n"
                    f"| :--- | :--- | :--- | :--- |\n"
                    f"{rows}\n\n"
                    f"**Net Trend ({oldest.get('bill_month')}/{oldest.get('bill_year')} → {newest.get('bill_month')}/{newest.get('bill_year')}):** "
                    f"**{delta_u:+.1f} kWh** ({delta_c:+,.2f} INR)."
                )
            else:
                explanation = f"You currently have {len(bills)} bill(s) recorded. Upload at least 2–3 monthly bills to compare billing cycles."

        elif any(w in q_lower for w in ["ac ", "air conditioner", "ac consume", "cooling"]):
            ac_items = [a for a in sorted_appliances if a.get("category") == "air_conditioner"]
            if ac_items:
                total_ac_kwh = sum(float(a.get("estimated_monthly_kwh", 0)) for a in ac_items)
                total_ac_cost = sum(float(a.get("attributed_energy_cost", 0)) for a in ac_items)
                details = "\n".join(
                    f"- **{a.get('name')}**: {a.get('estimated_monthly_kwh')} kWh/mo (₹{a.get('attributed_energy_cost'):,.2f}) — {a.get('daily_usage_hours')} hrs/day at {a.get('rated_wattage')}W"
                    for a in ac_items
                )
                explanation = (
                    f"### Air Conditioner Consumption ({provider})\n\n"
                    f"{details}\n\n"
                    f"**Total AC Load:** **{total_ac_kwh:.1f} kWh/month** (~**₹{total_ac_cost:,.2f}** under APERC telescopic slabs).\n"
                    f"Reducing runtime by 1.5 hrs/day or setting the thermostat to 24°C saves ~**{total_ac_kwh * 0.20:.1f} kWh/month**."
                )
            else:
                explanation = "No Air Conditioner is currently registered in your Appliances inventory."

        elif any(w in q_lower for w in ["next month", "forecast", "predict", "upcoming bill"]):
            explanation = (
                f"### Next Month's Electricity Forecast ({provider})\n\n"
                f"- **Model Used:** {forecast.get('model_name')}\n"
                f"- **Predicted Consumption:** **{forecast.get('predicted_units')} kWh** "
                f"(Range: {forecast.get('lower_bound_units')} – {forecast.get('upper_bound_units')} kWh)\n"
                f"- **Estimated APERC Bill:** **₹{float(forecast.get('predicted_bill_amount', 0)):,.2f}**\n"
                f"- **Monthly Budget (₹{budget:,.2f}):** "
                f"{'⚠️ Exceeds budget' if forecast.get('budget_exceed_risk') else '✅ Within budget'}\n\n"
                f"*{forecast.get('explanation', '')}*"
            )

        elif any(w in q_lower for w in ["explain my electricity bill", "explain my bill", "breakdown", "slab", "tariff", "aperc"]):
            if latest_bill and latest_tariff_calc:
                slabs_md = "\n".join(
                    f"| {s['slab_range']} u | {s['units']} kWh | ₹{s['rate']:.2f} | ₹{s['cost']:.2f} |"
                    for s in latest_tariff_calc["slab_breakdown"]
                )
                explanation = (
                    f"### Verified Bill Breakdown ({provider} — {latest_bill.get('bill_month')}/{latest_bill.get('bill_year')})\n\n"
                    f"- **Units Consumed:** {actual_units:.1f} kWh\n"
                    f"- **Recorded Total Payable:** ₹{float(latest_bill.get('total_amount', 0)):,.2f}\n\n"
                    f"#### Official APERC FY 2026-27 Telescopic Slab Calculation\n"
                    f"| Slab | Units | Rate | Cost |\n| :--- | :--- | :--- | :--- |\n"
                    f"{slabs_md}\n\n"
                    f"- **Energy Charges:** ₹{latest_tariff_calc['energy_charges']:.2f}\n"
                    f"- **Customer/Fixed Charges:** ₹{latest_tariff_calc['fixed_charges']:.2f}\n"
                    f"- **Electricity Duty (₹0.06/u):** ₹{latest_tariff_calc['electricity_duty_tax']:.2f}\n"
                    f"- **Fuel Surcharge (₹0.25/u):** ₹{latest_tariff_calc['fuel_adjustment_charges']:.2f}\n"
                    f"- **APERC Computed Total:** **₹{latest_tariff_calc['total_payable']:.2f}**"
                )
            else:
                explanation = (
                    "### Official APERC FY 2026-27 Domestic Telescopic Slabs\n\n"
                    "0–30 u: ₹1.90 | 31–75 u: ₹3.00 | 76–125 u: ₹4.50 | 126–225 u: ₹6.00 | 226–400 u: ₹8.75 | >400 u: ₹9.75.\n"
                    "Upload a bill to see a personalized itemized breakdown."
                )

        elif any(w in q_lower for w in ["most", "highest", "which appliance", "consuming the most"]):
            if sorted_appliances:
                top = sorted_appliances[0]
                share = top.get("share_of_appliances_percent", 0)
                explanation = (
                    f"### Highest Electricity-Consuming Appliance ({provider})\n\n"
                    f"- **Top Consumer:** **{top.get('name')}** ({top.get('brand_model')})\n"
                    f"- **Estimated Monthly Energy:** **{top.get('estimated_monthly_kwh')} kWh** ({share}% of appliance load)\n"
                    f"- **Attributed Energy Cost:** **₹{top.get('attributed_energy_cost'):,.2f}**\n"
                    f"- **Usage Profile:** {top.get('daily_usage_hours')} hrs/day at {top.get('rated_wattage')}W"
                )
            else:
                explanation = "You have not registered any appliances yet. Add devices under **Select Appliances**."

        elif any(w in q_lower for w in ["increase", "higher", "why did my bill", "spike"]):
            if latest_bill and prev_bill:
                curr_u = float(latest_bill.get("units_consumed", 0))
                prev_u = float(prev_bill.get("units_consumed", 0))
                curr_c = float(latest_bill.get("total_amount", 0))
                prev_c = float(prev_bill.get("total_amount", 0))
                diff_u = curr_u - prev_u
                diff_c = curr_c - prev_c
                explanation = (
                    f"### Bill Change Analysis ({provider})\n\n"
                    f"- **Latest ({latest_bill.get('bill_month')}/{latest_bill.get('bill_year')}):** {curr_u:.1f} kWh (₹{curr_c:,.2f})\n"
                    f"- **Previous ({prev_bill.get('bill_month')}/{prev_bill.get('bill_year')}):** {prev_u:.1f} kWh (₹{prev_c:,.2f})\n"
                    f"- **Net Change:** **{diff_u:+.1f} kWh** (**{diff_c:+,.2f} INR**)\n\n"
                    f"Under APERC Category I(A) telescopic slabs, crossing 125 kWh enters ₹6.00/unit and crossing 225 kWh enters ₹8.75/unit, "
                    f"which amplifies cost jumps whenever cooling/heating hours rise."
                )
            else:
                explanation = "Upload at least two monthly electricity bills to analyze month-over-month bill changes."

        elif any(w in q_lower for w in ["reduce", "save", "saving", "how much can i save"]):
            if sorted_appliances:
                tips = []
                total_save_kwh = 0.0
                for a in sorted_appliances[:3]:
                    cat = a.get("category")
                    hrs = float(a.get("daily_usage_hours", 0))
                    w = float(a.get("rated_wattage", 0))
                    duty = float(a.get("duty_cycle", 1.0))
                    if hrs >= 1.0 and cat != "refrigerator":
                        shave = min(1.5, round(hrs * 0.25, 2))
                        skwh = round((w * shave * 30 * duty) / 1000.0, 1)
                        total_save_kwh += skwh
                        tips.append(f"- **{a.get('name')}**: reduce by {shave} hrs/day → save ~**{skwh} kWh/mo**")
                if total_save_kwh > 0 and actual_units > 0:
                    b_before = TariffEngine.calculate_bill(actual_units, sanctioned_load, provider)
                    b_after = TariffEngine.calculate_bill(max(0.0, actual_units - total_save_kwh), sanctioned_load, provider)
                    saved_rs = round(b_before["total_payable"] - b_after["total_payable"], 2)
                else:
                    saved_rs = 0.0
                tips_md = "\n".join(tips) if tips else "- Adjust high-wattage thermal/cooling runtime in the Savings Simulator."
                explanation = (
                    f"### Personalized Savings Potential ({provider})\n\n"
                    f"{tips_md}\n\n"
                    f"- **Total Potential Reduction:** **{total_save_kwh:.1f} kWh/month**\n"
                    f"- **Estimated APERC Bill Savings:** **₹{saved_rs:,.2f}/month**"
                )
            else:
                explanation = "Register your appliances first so I can compute exact savings under APERC slabs."

        elif any(w in q_lower for w in ["reconcil", "difference", "unallocated", "match"]):
            u_meter = reconciliation.get("actual_meter_units", 0)
            u_app = reconciliation.get("total_estimated_appliance_kwh", 0)
            u_diff = reconciliation.get("unallocated_units_kwh", 0)
            explanation = (
                f"### Bill vs. Appliance Reconciliation ({provider})\n\n"
                f"- **Actual Meter Reading:** {u_meter:.1f} kWh\n"
                f"- **Registered Appliances Sum:** {u_app:.1f} kWh\n"
                f"- **Unallocated Variance:** {u_diff:.1f} kWh ({reconciliation.get('unallocated_percentage')}%)\n\n"
                f"{reconciliation.get('explanation', '')}"
            )
        else:
            explanation = (
                f"Hello! I am your **VoltOptima AI Energy Assistant** ({provider}, Andhra Pradesh).\n\n"
                f"- **Latest Billed Units:** {latest_bill.get('units_consumed') if latest_bill else 'No bill uploaded'} kWh\n"
                f"- **Modeled Appliance Load:** {reconciliation.get('total_estimated_appliance_kwh')} kWh/month\n"
                f"- **Top Consumer:** {sorted_appliances[0].get('name') if sorted_appliances else 'None registered'}\n"
                f"- **Next Month Forecast:** {forecast.get('predicted_units')} kWh (₹{float(forecast.get('predicted_bill_amount', 0)):,.2f})\n\n"
                f"Ask me about bill increases, your top appliance, AC usage, next-month forecast, APERC slab breakdown, or comparing your last 3 bills."
            )

        return {
            "role": "assistant",
            "content": explanation,
            "evidence_data": evidence_payload,
            "ai_engine": "APERC Deterministic Analytics Fallback",
            "is_fallback": True,
            "note": ai_res.get("error") or "Serving verified APERC deterministic response.",
        }
