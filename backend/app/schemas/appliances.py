from pydantic import BaseModel, Field
from typing import Optional

APPLIANCE_DUTY_CYCLES = {
    "refrigerator": 0.40,      # Compressor runs ~40% of the time (cycling)
    "air_conditioner": 0.70,   # Inverter modulation or thermostat cycling
    "water_heater": 1.00,      # Continuous while switched on
    "ceiling_fan": 1.00,
    "television": 1.00,
    "washing_machine": 0.60,   # Motor cycle agitation and spin
    "water_pump": 1.00,
    "electric_iron": 0.60,     # Thermostat cycling during pressing
    "microwave": 1.00,
    "lighting": 1.00,
    "led_lights": 1.00,
    "computer": 0.85,
    "other": 1.00
}

DEFAULT_WATTAGE_SUGGESTIONS = {
    "air_conditioner": 1500.0,
    "refrigerator": 220.0,
    "ceiling_fan": 75.0,
    "television": 100.0,
    "washing_machine": 500.0,
    "water_heater": 2000.0,
    "water_pump": 750.0,
    "electric_iron": 1000.0,
    "microwave": 1200.0,
    "lighting": 12.0,
    "computer": 150.0,
    "other": 100.0
}

class ApplianceCreate(BaseModel):
    name: str
    category: str
    brand_model: Optional[str] = "Generic / Standard"
    quantity: int = Field(default=1, ge=1)
    rated_wattage: float = Field(..., gt=0)
    daily_usage_hours: float = Field(..., ge=0, le=24)
    days_used_per_month: int = Field(default=30, ge=1, le=31)
    efficiency_rating: Optional[str] = "3_star"
    is_inverter: Optional[bool] = False
    appliance_type: Optional[str] = "standard"
    duty_cycle: Optional[float] = None

class ApplianceResponse(BaseModel):
    id: str
    name: str
    category: str
    brand_model: Optional[str]
    quantity: int
    rated_wattage: float
    daily_usage_hours: float
    days_used_per_month: int
    duty_cycle: float
    efficiency_rating: Optional[str]
    is_inverter: Optional[bool]
    estimated_daily_kwh: float
    estimated_monthly_kwh: float
    estimated_monthly_cost: float
