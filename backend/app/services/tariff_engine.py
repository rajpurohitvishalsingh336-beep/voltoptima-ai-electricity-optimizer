from typing import Dict, List, Any, Optional

# Official APERC FY 2026-27 (1 April 2026 - 31 March 2027) & Multi-State Tariff Presets
DEFAULT_TARIFFS = {
    # 1. Andhra Pradesh Southern Power Distribution Company Limited (APSPDCL)
    "APSPDCL": {
        "provider_name": "APSPDCL",
        "state": "Andhra Pradesh",
        "category": "Category I(A) - Domestic Telescopic",
        "effective_from": "2026-04-01",
        "effective_to": "2027-03-31",
        "order_reference": "APERC Tariff Order FY 2026-27",
        "fixed_charge_per_kw": 75.00,
        "duty_tax_per_kwh": 0.06,  # AP Electricity Duty: 6 paise per unit
        "fuel_adjustment_charge_per_kwh": 0.25, # AP Fuel Surcharge / True-up
        "customer_charges_slabs": [
            {"max_units": 50, "charge": 25.00},
            {"max_units": 100, "charge": 35.00},
            {"max_units": 200, "charge": 55.00},
            {"max_units": 300, "charge": 65.00},
            {"max_units": 400, "charge": 75.00},
            {"max_units": None, "charge": 85.00}
        ],
        "slabs": [
            {"start": 0, "end": 30, "rate": 1.90},
            {"start": 30, "end": 75, "rate": 3.00},
            {"start": 75, "end": 125, "rate": 4.50},
            {"start": 125, "end": 225, "rate": 6.00},
            {"start": 225, "end": 400, "rate": 8.75},
            {"start": 400, "end": None, "rate": 9.75}
        ]
    },

    # 2. Andhra Pradesh Central Power Distribution Corporation Limited (APCPDCL)
    "APCPDCL": {
        "provider_name": "APCPDCL",
        "state": "Andhra Pradesh",
        "category": "Category I(A) - Domestic Telescopic",
        "effective_from": "2026-04-01",
        "effective_to": "2027-03-31",
        "order_reference": "APERC Tariff Order FY 2026-27",
        "fixed_charge_per_kw": 75.00,
        "duty_tax_per_kwh": 0.06,
        "fuel_adjustment_charge_per_kwh": 0.25,
        "customer_charges_slabs": [
            {"max_units": 50, "charge": 25.00},
            {"max_units": 100, "charge": 35.00},
            {"max_units": 200, "charge": 55.00},
            {"max_units": 300, "charge": 65.00},
            {"max_units": 400, "charge": 75.00},
            {"max_units": None, "charge": 85.00}
        ],
        "slabs": [
            {"start": 0, "end": 30, "rate": 1.90},
            {"start": 30, "end": 75, "rate": 3.00},
            {"start": 75, "end": 125, "rate": 4.50},
            {"start": 125, "end": 225, "rate": 6.00},
            {"start": 225, "end": 400, "rate": 8.75},
            {"start": 400, "end": None, "rate": 9.75}
        ]
    },

    # 3. Andhra Pradesh Eastern Power Distribution Company Limited (APEPDCL)
    "APEPDCL": {
        "provider_name": "APEPDCL",
        "state": "Andhra Pradesh",
        "category": "Category I(A) - Domestic Telescopic",
        "effective_from": "2026-04-01",
        "effective_to": "2027-03-31",
        "order_reference": "APERC Tariff Order FY 2026-27",
        "fixed_charge_per_kw": 75.00,
        "duty_tax_per_kwh": 0.06,
        "fuel_adjustment_charge_per_kwh": 0.25,
        "customer_charges_slabs": [
            {"max_units": 50, "charge": 25.00},
            {"max_units": 100, "charge": 35.00},
            {"max_units": 200, "charge": 55.00},
            {"max_units": 300, "charge": 65.00},
            {"max_units": 400, "charge": 75.00},
            {"max_units": None, "charge": 85.00}
        ],
        "slabs": [
            {"start": 0, "end": 30, "rate": 1.90},
            {"start": 30, "end": 75, "rate": 3.00},
            {"start": 75, "end": 125, "rate": 4.50},
            {"start": 125, "end": 225, "rate": 6.00},
            {"start": 225, "end": 400, "rate": 8.75},
            {"start": 400, "end": None, "rate": 9.75}
        ]
    },

    # Other States (Preserved)
    "MSEDCL": {
        "provider_name": "MSEDCL",
        "state": "Maharashtra",
        "category": "LT-I Domestic",
        "effective_from": "2026-04-01",
        "fixed_charge_per_kw": 128.00,
        "duty_tax_percent": 16.00,
        "fuel_adjustment_charge_per_kwh": 0.65,
        "slabs": [
            {"start": 0, "end": 100, "rate": 4.71},
            {"start": 100, "end": 300, "rate": 10.29},
            {"start": 300, "end": 500, "rate": 14.55},
            {"start": 500, "end": None, "rate": 16.64}
        ]
    },
    "BESCOM": {
        "provider_name": "BESCOM",
        "state": "Karnataka",
        "category": "LT-2(a) Domestic",
        "effective_from": "2026-04-01",
        "fixed_charge_per_kw": 110.00,
        "duty_tax_percent": 9.00,
        "fuel_adjustment_charge_per_kwh": 0.43,
        "slabs": [
            {"start": 0, "end": 50, "rate": 4.15},
            {"start": 50, "end": 100, "rate": 5.60},
            {"start": 100, "end": None, "rate": 7.15}
        ]
    },
    "Tata Power Mumbai": {
        "provider_name": "Tata Power Mumbai",
        "state": "Maharashtra",
        "category": "LT-I Residential",
        "effective_from": "2026-04-01",
        "fixed_charge_per_kw": 140.00,
        "duty_tax_percent": 16.00,
        "fuel_adjustment_charge_per_kwh": 0.55,
        "slabs": [
            {"start": 0, "end": 100, "rate": 4.96},
            {"start": 100, "end": 300, "rate": 8.12},
            {"start": 300, "end": None, "rate": 11.24}
        ]
    }
}

class TariffEngine:
    @staticmethod
    def get_tariff(provider_name: str = "APSPDCL", custom_tariff: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Resolves tariff configuration by DISCOM name, defaulting to APSPDCL."""
        if custom_tariff:
            return custom_tariff
        normalized = provider_name.strip().upper()
        for k, v in DEFAULT_TARIFFS.items():
            if k.upper() == normalized:
                return v
        return DEFAULT_TARIFFS["APSPDCL"]

    @staticmethod
    def calculate_bill(
        units_consumed: float,
        sanctioned_load_kw: float = 2.0,
        provider_name: str = "APSPDCL",
        custom_tariff: Optional[Dict[str, Any]] = None,
        subsidies: float = 0.0,
        arrears: float = 0.0,
        other_charges: float = 0.0
    ) -> Dict[str, Any]:
        """
        Calculates itemized electricity bill with exact telescopic slab breakdown
        strictly following APERC tariff rules for AP DISCOMs.
        """
        if units_consumed < 0:
            raise ValueError("Units consumed cannot be negative")
        if sanctioned_load_kw <= 0:
            sanctioned_load_kw = 1.0

        tariff = TariffEngine.get_tariff(provider_name, custom_tariff)
        is_ap = tariff.get("state") == "Andhra Pradesh"
        slabs = tariff.get("slabs", [])

        # 1. Telescopic Energy Charges Calculation
        remaining_units = units_consumed
        slab_breakdown = []
        total_energy_charges = 0.0

        for slab in slabs:
            s_start = slab["start"]
            s_end = slab["end"]
            rate = float(slab["rate"])

            if remaining_units <= 0:
                break

            if s_end is None:
                consumed_in_slab = remaining_units
            else:
                capacity = s_end - s_start
                consumed_in_slab = min(remaining_units, capacity)

            cost_in_slab = round(consumed_in_slab * rate, 2)
            total_energy_charges += cost_in_slab
            remaining_units -= consumed_in_slab

            slab_breakdown.append({
                "slab_range": f"{int(s_start)}-{int(s_end) if s_end is not None else '+'}",
                "units": round(consumed_in_slab, 2),
                "rate": rate,
                "cost": cost_in_slab
            })

        total_energy_charges = round(total_energy_charges, 2)

        # 2. Fixed & Customer Charges
        if is_ap and "customer_charges_slabs" in tariff:
            customer_charge = 85.00
            for cs in tariff["customer_charges_slabs"]:
                if cs["max_units"] is not None:
                    if units_consumed <= cs["max_units"]:
                        customer_charge = cs["charge"]
                        break
                else:
                    customer_charge = cs["charge"]
            fixed_charges = round(customer_charge, 2)
        else:
            fixed_charge_rate = float(tariff.get("fixed_charge_per_kw", 75.00))
            fixed_charges = round(sanctioned_load_kw * fixed_charge_rate, 2)

        # 3. Fuel Adjustment / Surcharge Charges (FAC)
        fac_rate = float(tariff.get("fuel_adjustment_charge_per_kwh", 0.25))
        fuel_adjustment = round(units_consumed * fac_rate, 2)

        # 4. Electricity Duty
        if "duty_tax_per_kwh" in tariff:
            electricity_duty = round(units_consumed * float(tariff["duty_tax_per_kwh"]), 2)
        else:
            duty_tax_rate = float(tariff.get("duty_tax_percent", 16.00))
            taxable_base = total_energy_charges + fixed_charges + fuel_adjustment
            electricity_duty = round(taxable_base * (duty_tax_rate / 100.0), 2)

        # 5. Total Payable Breakdown
        gross_total = total_energy_charges + fixed_charges + fuel_adjustment + electricity_duty + other_charges + arrears
        total_payable = max(0.0, round(gross_total - subsidies, 2))
        effective_rate = round(total_payable / units_consumed, 2) if units_consumed > 0 else 0.0

        return {
            "units_consumed": round(units_consumed, 2),
            "sanctioned_load_kw": round(sanctioned_load_kw, 2),
            "provider_name": tariff.get("provider_name", provider_name),
            "state": tariff.get("state", "Andhra Pradesh"),
            "category": tariff.get("category", "Domestic Telescopic"),
            "tariff_order_ref": tariff.get("order_reference", "APERC FY 2026-27"),
            "effective_period": f"{tariff.get('effective_from', '2026-04-01')} to {tariff.get('effective_to', '2027-03-31')}",
            "energy_charges": total_energy_charges,
            "slab_breakdown": slab_breakdown,
            "fixed_charges": fixed_charges,
            "fuel_adjustment_charges": fuel_adjustment,
            "electricity_duty_tax": electricity_duty,
            "arrears": round(arrears, 2),
            "other_charges": round(other_charges, 2),
            "subsidies": round(subsidies, 2),
            "total_payable": total_payable,
            "effective_rate_per_kwh": effective_rate,
            "is_ap_discom": is_ap
        }

    @staticmethod
    def attribute_appliance_costs(
        appliances: List[Dict[str, Any]],
        actual_meter_units: float,
        provider_name: str = "APSPDCL",
        sanctioned_load_kw: float = 2.0
    ) -> Dict[str, Any]:
        """
        Accurately attributes telescopic energy costs to individual appliances.
        Uses proportional volumetric attribution of verified energy charges,
        keeping fixed charges, arrears, and subsidies distinct.
        """
        bill_calc = TariffEngine.calculate_bill(
            units_consumed=actual_meter_units,
            sanctioned_load_kw=sanctioned_load_kw,
            provider_name=provider_name
        )
        total_energy_charges = bill_calc["energy_charges"]

        total_app_kwh = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
        attribution_denominator = max(total_app_kwh, 1.0)

        attributed_list = []
        for app in appliances:
            app_kwh = float(app.get("estimated_monthly_kwh", 0.0))
            app_share_pct = round((app_kwh / attribution_denominator) * 100.0, 1) if attribution_denominator > 0 else 0.0
            
            # Proportional share of variable energy charges under AP telescopic slabs
            app_cost = round(total_energy_charges * (app_kwh / attribution_denominator), 2)
            
            attributed_list.append({
                **app,
                "appliance_share_percent": app_share_pct,
                "attributed_energy_cost": app_cost,
                "effective_rate_per_kwh": round(app_cost / app_kwh, 2) if app_kwh > 0 else 0.0
            })

        # Calculate reconciliation between meter and appliances
        unallocated_kwh = round(actual_meter_units - total_app_kwh, 2)
        unallocated_cost = round(total_energy_charges * (max(0.0, unallocated_kwh) / max(actual_meter_units, 1.0)), 2)

        return {
            "actual_meter_units": round(actual_meter_units, 2),
            "total_estimated_appliance_kwh": round(total_app_kwh, 2),
            "unallocated_units_kwh": unallocated_kwh,
            "unallocated_cost": unallocated_cost,
            "total_energy_charges": total_energy_charges,
            "total_bill_amount": bill_calc["total_payable"],
            "discom": provider_name,
            "attributed_appliances": attributed_list,
            "reconciliation_status": "matched" if abs(unallocated_kwh) <= 5.0 else ("under_allocated" if unallocated_kwh > 0 else "over_allocated"),
            "explanation": (
                f"Actual meter recorded {actual_meter_units} kWh. Registered appliances account for {total_app_kwh:.1f} kWh. "
                f"Remaining {unallocated_kwh:.1f} kWh represents unallocated load (standby phantom load, unlisted lights, or duty cycle variations)."
                if unallocated_kwh > 0 else
                f"Appliance estimates ({total_app_kwh:.1f} kWh) exceed actual billed consumption ({actual_meter_units} kWh) by {abs(unallocated_kwh):.1f} kWh. "
                "Some appliances may be used fewer days or operate with higher inverter efficiency."
            )
        }
