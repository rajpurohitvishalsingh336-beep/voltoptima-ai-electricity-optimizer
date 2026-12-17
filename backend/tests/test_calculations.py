import pytest
from app.services.tariff_engine import TariffEngine
from app.services.bill_extractor import BillExtractor
from app.services.anomaly_detector import AnomalyDetector
from app.services.environmental_calculator import EnvironmentalCalculator
from app.services.ml_forecaster import MLForecaster
from app.services.reconciliation_service import ReconciliationService

def test_aperc_fy2627_telescopic_tariff():
    """
    Verifies Official APERC FY 2026-27 Domestic Category I(A) telescopic tariff:
    - 0–30 units: ₹1.90
    - 31–75 units (45U): ₹3.00
    - 76–125 units (50U): ₹4.50
    - 126–225 units (100U): ₹6.00
    - 226–400 units (175U): ₹8.75
    - Above 400 units: ₹9.75
    """
    # Test case: 150 units consumed in APSPDCL
    calc = TariffEngine.calculate_bill(
        units_consumed=150.0,
        sanctioned_load_kw=2.0,
        provider_name="APSPDCL"
    )
    # Energy charges:
    # 30 * 1.90 = 57.0
    # 45 * 3.00 = 135.0
    # 50 * 4.50 = 225.0
    # 25 * 6.00 = 150.0
    # Total energy charges = 567.0
    assert calc["energy_charges"] == 567.00
    assert len(calc["slab_breakdown"]) == 4
    # Monthly customer charges for 150 units (in <= 200 bracket): ₹55.00
    assert calc["fixed_charges"] == 55.00
    # AP Electricity duty (6 paise/unit): 150 * 0.06 = 9.00
    assert calc["electricity_duty_tax"] == 9.00
    # Fuel adjustment charge (25 paise/unit): 150 * 0.25 = 37.50
    assert calc["fuel_adjustment_charges"] == 37.50
    # Total payable: 567.0 + 55.0 + 9.0 + 37.50 = 668.50
    assert calc["total_payable"] == 668.50
    assert calc["is_ap_discom"] is True

def test_ap_high_consumption_slab():
    """
    Verifies APERC Category I(A) for consumption crossing 400 units (e.g. 450 units)
    """
    calc = TariffEngine.calculate_bill(
        units_consumed=450.0,
        provider_name="APCPDCL"
    )
    # 30 * 1.90 = 57.0
    # 45 * 3.00 = 135.0
    # 50 * 4.50 = 225.0
    # 100 * 6.00 = 600.0
    # 175 * 8.75 = 1531.25
    # 50 * 9.75 = 487.50
    # Total energy charges = 57 + 135 + 225 + 600 + 1531.25 + 487.50 = 3035.75
    assert calc["energy_charges"] == 3035.75
    assert calc["fixed_charges"] == 85.00 # >400 customer charge bracket

def test_bill_and_appliances_reconciliation():
    """
    Verifies mandatory feature: comparing actual meter reading vs appliance sum
    and explaining unallocated discrepancy.
    """
    actual_units = 300.0
    appliances = [
        {"id": "a1", "name": "1.5 Ton AC", "category": "air_conditioner", "estimated_monthly_kwh": 180.0, "rated_wattage": 1450, "daily_usage_hours": 6.0, "duty_cycle": 0.70},
        {"id": "a2", "name": "Refrigerator", "category": "refrigerator", "estimated_monthly_kwh": 60.0, "rated_wattage": 210, "daily_usage_hours": 24.0, "duty_cycle": 0.40},
        {"id": "a3", "name": "BLDC Fans", "category": "ceiling_fan", "estimated_monthly_kwh": 30.0, "rated_wattage": 28, "daily_usage_hours": 14.0, "duty_cycle": 1.0}
    ]
    # Sum of appliances = 180 + 60 + 30 = 270 kWh
    recon = ReconciliationService.reconcile_bill_and_appliances(
        actual_meter_units=actual_units,
        appliances=appliances,
        provider_name="APSPDCL"
    )
    assert recon["actual_meter_units"] == 300.0
    assert recon["total_estimated_appliance_kwh"] == 270.0
    assert recon["unallocated_units_kwh"] == 30.0
    assert recon["reconciliation_status"] == "unallocated_units"
    assert len(recon["discrepancy_reasons"]) > 0

def test_service_number_masking():
    """
    Verifies consumer privacy: masks service numbers in UI (e.g. 10234567890 -> 1023****890).
    """
    masked = BillExtractor.mask_service_number("10234567890")
    assert masked == "1023****890"
    assert "456" not in masked

def test_bill_validation_math_consistency():
    """
    Tests mathematical bill validation engine.
    """
    val1 = BillExtractor.validate_bill_data(
        units_consumed=150.0,
        previous_reading=1000.0,
        current_reading=1150.0,
        total_amount=668.50,
        fixed_charges=55.0,
        energy_charges=567.0,
        electricity_duty=9.0
    )
    assert val1["is_valid"] is True
    assert val1["meter_reading_check_passed"] is True

    # Inconsistent meter readings
    val2 = BillExtractor.validate_bill_data(
        units_consumed=100.0,
        previous_reading=1200.0,
        current_reading=1100.0,
        total_amount=1200.0
    )
    assert val2["is_valid"] is False
    assert val2["meter_reading_check_passed"] is False

def test_environmental_carbon_metrics():
    """
    Tests CEA India grid emission factor (0.820 kg CO2/kWh).
    """
    impact = EnvironmentalCalculator.calculate_impact(units_saved_kwh=100.0)
    assert impact["units_saved_kwh"] == 100.0
    assert impact["co2_avoided_kg"] == 82.00
    assert impact["trees_equivalent"] == round(82.00 / 21.77, 2)

def test_ml_forecaster():
    """
    Verifies machine learning forecasting fallback and Random Forest outputs.
    """
    history = [
        {"bill_year": 2026, "bill_month": 6, "units_consumed": 180.0, "billing_days": 30},
        {"bill_year": 2026, "bill_month": 7, "units_consumed": 190.0, "billing_days": 30},
        {"bill_year": 2026, "bill_month": 8, "units_consumed": 185.0, "billing_days": 30},
        {"bill_year": 2026, "bill_month": 9, "units_consumed": 195.0, "billing_days": 30}
    ]
    forecast = MLForecaster.forecast_next_month(
        historical_bills=history,
        household_budget=2500.0,
        sanctioned_load_kw=2.0,
        provider_name="APSPDCL"
    )
    assert forecast["predicted_units"] > 0
    assert forecast["predicted_bill_amount"] > 0
