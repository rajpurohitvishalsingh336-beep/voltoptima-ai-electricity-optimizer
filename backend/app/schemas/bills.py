from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class BillCreateManual(BaseModel):
    discom_name: Optional[str] = "APSPDCL"
    consumer_service_number: Optional[str] = None
    bill_month: int = Field(..., ge=1, le=12)
    bill_year: int = Field(..., ge=2000, le=2100)
    previous_reading: float = Field(..., ge=0)
    current_reading: float = Field(..., ge=0)
    units_consumed: float = Field(..., ge=0)
    total_amount: float = Field(..., ge=0)
    sanctioned_load_kw: Optional[float] = 2.0
    fixed_charges: Optional[float] = 75.0
    energy_charges: Optional[float] = 0.0
    electricity_duty: Optional[float] = 0.0
    fuel_surcharge_fac: Optional[float] = 0.0
    adjustments: Optional[float] = 0.0
    subsidies: Optional[float] = 0.0
    arrears: Optional[float] = 0.0
    due_date: Optional[str] = None
    billing_days: Optional[int] = 30

class BillExtractionConfirm(BaseModel):
    discom_name: str = "APSPDCL"
    consumer_service_number: Optional[str] = None
    masked_service_number: Optional[str] = None
    bill_month: int
    bill_year: int
    previous_reading: float
    current_reading: float
    units_consumed: float
    total_amount: float
    sanctioned_load_kw: float = 2.0
    fixed_charges: float = 75.0
    energy_charges: float = 0.0
    electricity_duty: float = 0.0
    fuel_surcharge_fac: float = 0.0
    adjustments: float = 0.0
    subsidies: float = 0.0
    arrears: float = 0.0
    due_date: Optional[str] = None
    billing_days: int = 30
    file_name: Optional[str] = "uploaded_bill.pdf"
    storage_path: Optional[str] = None
