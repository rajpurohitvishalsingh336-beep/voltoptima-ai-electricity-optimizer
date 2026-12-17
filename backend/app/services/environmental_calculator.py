from typing import Dict, Any
from app.core.config import settings

class EnvironmentalCalculator:
    @staticmethod
    def calculate_impact(
        units_saved_kwh: float,
        grid_emission_factor: float = settings.DEFAULT_GRID_EMISSION_FACTOR
    ) -> Dict[str, Any]:
        """
        Calculates verified environmental impact of electricity conservation.
        Standard: Central Electricity Authority (CEA) of India Baseline Database v19 (0.820 kg CO2/kWh).
        Tree absorption factor: 21.77 kg CO2/year/tree.
        """
        if units_saved_kwh < 0:
            units_saved_kwh = 0.0

        # CO2 Avoided (kg) = kWh saved * emission factor (kg CO2/kWh)
        co2_avoided_kg = round(units_saved_kwh * grid_emission_factor, 2)

        # Trees equivalent = co2_avoided_kg / annual absorption per tree
        trees_equivalent = round(co2_avoided_kg / settings.TREE_CO2_ABSORPTION_KG_YEAR, 2)

        # Coal avoided (approx 0.55 kg coal burned per kWh generated in thermal plants)
        coal_avoided_kg = round(units_saved_kwh * 0.55, 2)

        # Passenger vehicle km equivalent (approx 0.17 kg CO2 per km for average petrol car)
        car_km_avoided = round(co2_avoided_kg / 0.17, 1)

        return {
            "units_saved_kwh": round(units_saved_kwh, 2),
            "co2_avoided_kg": co2_avoided_kg,
            "trees_equivalent": trees_equivalent,
            "coal_avoided_kg": coal_avoided_kg,
            "car_km_avoided": car_km_avoided,
            "grid_emission_factor": grid_emission_factor,
            "emission_factor_source": "Central Electricity Authority (CEA) India Baseline v19 (2024)",
            "methodology": "CO2 Avoided = kWh * Grid Factor; Tree Equivalent based on 21.77 kg CO2/yr/mature urban tree."
        }
