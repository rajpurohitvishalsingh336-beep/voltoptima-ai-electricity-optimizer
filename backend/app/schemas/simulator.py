from pydantic import BaseModel, Field
from typing import Dict, List, Optional


class SimulatorApplianceAdjustment(BaseModel):
    id: Optional[str] = None
    name: str
    category: str
    rated_wattage: float = Field(..., gt=0)
    original_daily_hours: float = Field(..., ge=0, le=24)
    new_daily_hours: float = Field(..., ge=0, le=24)
    days_used_per_month: int = Field(default=30, ge=1, le=31)
    quantity: int = Field(default=1, ge=1)
    duty_cycle: float = Field(default=1.0, gt=0, le=1.0)


class SimulationRequest(BaseModel):
    adjustments: List[SimulatorApplianceAdjustment]
    provider_name: Optional[str] = "APSPDCL"
    sanctioned_load_kw: Optional[float] = 2.0


class ChatQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    conversation_id: Optional[str] = None
    history: Optional[List[Dict[str, str]]] = []
