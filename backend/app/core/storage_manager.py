import os
import json
import uuid
from pathlib import Path
from typing import Dict, List, Any, Optional
from datetime import datetime, timezone

LOCAL_DATA_FILE = Path(__file__).resolve().parents[2] / ".local_data.json"
DEMO_SANDBOX_UID = "00000000-0000-0000-0000-000000000001"

class LocalStorageFallback:
    _instance = None
    
    def __init__(self):
        self.data: Dict[str, List[Dict[str, Any]]] = {
            "electricity_bills": [
                {
                    "id": "b1111111-1111-1111-1111-111111111111",
                    "user_id": "00000000-0000-0000-0000-000000000001",
                    "bill_month": 8,
                    "bill_year": 2026,
                    "previous_reading": 2100.0,
                    "current_reading": 2290.0,
                    "units_consumed": 190.0,
                    "fixed_charges": 55.0,
                    "energy_charges": 945.0,
                    "electricity_duty_tax": 11.4,
                    "fuel_adjustment_charges": 47.5,
                    "other_charges": 0.0,
                    "subsidies_adjustments": 0.0,
                    "total_amount": 1058.90,
                    "due_date": "2026-09-15",
                    "billing_days": 30,
                    "is_verified": True,
                    "discom_name": "APSPDCL",
                    "consumer_service_number": "10239847582",
                    "masked_service_number": "1023****582"
                },
                {
                    "id": "b2222222-2222-2222-2222-222222222222",
                    "user_id": "00000000-0000-0000-0000-000000000001",
                    "bill_month": 9,
                    "bill_year": 2026,
                    "previous_reading": 2290.0,
                    "current_reading": 2505.0,
                    "units_consumed": 215.0,
                    "fixed_charges": 65.0,
                    "energy_charges": 1095.0,
                    "electricity_duty_tax": 12.9,
                    "fuel_adjustment_charges": 53.75,
                    "other_charges": 0.0,
                    "subsidies_adjustments": 0.0,
                    "total_amount": 1226.65,
                    "due_date": "2026-10-15",
                    "billing_days": 30,
                    "is_verified": True,
                    "discom_name": "APSPDCL",
                    "consumer_service_number": "10239847582",
                    "masked_service_number": "1023****582"
                },
                {
                    "id": "b3333333-3333-3333-3333-333333333333",
                    "user_id": "00000000-0000-0000-0000-000000000001",
                    "bill_month": 10,
                    "bill_year": 2026,
                    "previous_reading": 2505.0,
                    "current_reading": 2745.0,
                    "units_consumed": 240.0,
                    "fixed_charges": 65.0,
                    "energy_charges": 1313.75,
                    "electricity_duty_tax": 14.4,
                    "fuel_adjustment_charges": 60.0,
                    "other_charges": 0.0,
                    "subsidies_adjustments": 0.0,
                    "total_amount": 1453.15,
                    "due_date": "2026-11-15",
                    "billing_days": 30,
                    "is_verified": True,
                    "discom_name": "APSPDCL",
                    "consumer_service_number": "10239847582",
                    "masked_service_number": "1023****582"
                },
                {
                    "id": "b4444444-4444-4444-4444-444444444444",
                    "user_id": "00000000-0000-0000-0000-000000000001",
                    "bill_month": 11,
                    "bill_year": 2026,
                    "previous_reading": 2745.0,
                    "current_reading": 3045.0,
                    "units_consumed": 300.0,
                    "fixed_charges": 75.0,
                    "energy_charges": 1838.75,
                    "electricity_duty_tax": 18.0,
                    "fuel_adjustment_charges": 75.0,
                    "other_charges": 0.0,
                    "subsidies_adjustments": 0.0,
                    "total_amount": 2006.75,
                    "due_date": "2026-12-15",
                    "billing_days": 30,
                    "is_verified": True,
                    "discom_name": "APSPDCL",
                    "consumer_service_number": "10239847582",
                    "masked_service_number": "1023****582"
                }
            ],
            "appliances": [
                {
                    "id": "a1111111-1111-1111-1111-111111111111",
                    "user_id": "00000000-0000-0000-0000-000000000001",
                    "name": "1.5 Ton 5-Star Inverter AC",
                    "category": "air_conditioner",
                    "brand_model": "LG DUALCOOL Inverter",
                    "quantity": 1,
                    "rated_wattage": 1450.0,
                    "daily_usage_hours": 6.0,
                    "days_used_per_month": 30,
                    "duty_cycle": 0.60,
                    "efficiency_rating": "5 Star BEE",
                    "is_inverter": True,
                    "estimated_daily_kwh": 5.22,
                    "estimated_monthly_kwh": 156.6,
                    "estimated_monthly_cost": 939.6
                },
                {
                    "id": "a2222222-2222-2222-2222-222222222222",
                    "user_id": "00000000-0000-0000-0000-000000000001",
                    "name": "260L Double Door Refrigerator",
                    "category": "refrigerator",
                    "brand_model": "Samsung Digital Inverter",
                    "quantity": 1,
                    "rated_wattage": 210.0,
                    "daily_usage_hours": 24.0,
                    "days_used_per_month": 30,
                    "duty_cycle": 0.40,
                    "efficiency_rating": "4 Star",
                    "is_inverter": True,
                    "estimated_daily_kwh": 2.016,
                    "estimated_monthly_kwh": 60.48,
                    "estimated_monthly_cost": 362.88
                },
                {
                    "id": "a3333333-3333-3333-3333-333333333333",
                    "user_id": "00000000-0000-0000-0000-000000000001",
                    "name": "3x 28W BLDC Ceiling Fans",
                    "category": "ceiling_fan",
                    "brand_model": "Atomberg Renesa BLDC",
                    "quantity": 3,
                    "rated_wattage": 28.0,
                    "daily_usage_hours": 14.0,
                    "days_used_per_month": 30,
                    "duty_cycle": 1.0,
                    "efficiency_rating": "5 Star",
                    "is_inverter": False,
                    "estimated_daily_kwh": 1.176,
                    "estimated_monthly_kwh": 35.28,
                    "estimated_monthly_cost": 211.68
                },
                {
                    "id": "a4444444-4444-4444-4444-444444444444",
                    "user_id": "00000000-0000-0000-0000-000000000001",
                    "name": "15L Storage Water Geyser",
                    "category": "water_heater",
                    "brand_model": "Havells Monza",
                    "quantity": 1,
                    "rated_wattage": 2000.0,
                    "daily_usage_hours": 1.0,
                    "days_used_per_month": 30,
                    "duty_cycle": 1.0,
                    "efficiency_rating": "4 Star",
                    "is_inverter": False,
                    "estimated_daily_kwh": 2.0,
                    "estimated_monthly_kwh": 60.0,
                    "estimated_monthly_cost": 360.0
                }
            ],
            "consumption_anomalies": [],
            "households": []
        }
        self._load_persisted_user_data()

    def _load_persisted_user_data(self) -> None:
        if os.getenv("PYTEST_CURRENT_TEST") or not LOCAL_DATA_FILE.exists():
            return
        try:
            saved = json.loads(LOCAL_DATA_FILE.read_text(encoding="utf-8"))
            if not isinstance(saved, dict):
                return
            for table, rows in saved.items():
                if not isinstance(rows, list):
                    continue
                existing = self.data.setdefault(table, [])
                existing_ids = {r.get("id") for r in existing}
                for row in rows:
                    if isinstance(row, dict) and row.get("id") not in existing_ids:
                        existing.append(row)
        except Exception:
            pass

    def _persist_user_data(self) -> None:
        if os.getenv("PYTEST_CURRENT_TEST"):
            return
        try:
            filtered = {
                table: [r for r in rows if r.get("user_id") != DEMO_SANDBOX_UID]
                for table, rows in self.data.items()
            }
            LOCAL_DATA_FILE.write_text(json.dumps(filtered, indent=2), encoding="utf-8")
        except Exception:
            pass

    @classmethod
    def get_instance(cls):
        if cls._instance is None:
            cls._instance = LocalStorageFallback()
        return cls._instance

    def get_records(self, table: str, user_id: Optional[str] = None) -> List[Dict[str, Any]]:
        records = self.data.get(table, [])
        if user_id:
            # Allow fallback records for demo or matching user
            return [r for r in records if r.get("user_id") == user_id]
        return records

    def insert_record(self, table: str, record: Dict[str, Any]) -> Dict[str, Any]:
        if table not in self.data:
            self.data[table] = []
        if "id" not in record:
            record["id"] = str(uuid.uuid4())
        if "created_at" not in record:
            record["created_at"] = datetime.now(timezone.utc).isoformat()
        self.data[table].append(record)
        self._persist_user_data()
        return record

    def update_record(
        self,
        table: str,
        record_id: str,
        updates: Dict[str, Any],
        user_id: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        records = self.data.get(table, [])
        for r in records:
            if r.get("id") == record_id and (user_id is None or r.get("user_id") == user_id):
                r.update(updates)
                r["updated_at"] = datetime.now(timezone.utc).isoformat()
                self._persist_user_data()
                return r
        return None

    def delete_record(
        self,
        table: str,
        record_id: str,
        user_id: Optional[str] = None,
    ) -> bool:
        if table not in self.data:
            return False
        initial_len = len(self.data[table])
        self.data[table] = [
            r
            for r in self.data[table]
            if not (r.get("id") == record_id and (user_id is None or r.get("user_id") == user_id))
        ]
        changed = len(self.data[table]) < initial_len
        if changed:
            self._persist_user_data()
        return changed

storage_fallback = LocalStorageFallback.get_instance()
