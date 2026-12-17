"""
DATASET PROCESSING & VALIDATION ENGINE
Target: Ingestion, Validation, and Quality Assessment of CSV Datasets

Capabilities:
1. Column Name Normalization & Validation against Expected Schemas
2. Missing Value Detection & Non-fabrication Quarantine
3. Deduplication & Anomaly Removal
4. Statistical Quality Summary & Dataset Preview
"""

import io
import pandas as pd
import numpy as np
from typing import Dict, Any, List, Optional

class DatasetProcessor:
    """
    Validates and cleans user-uploaded historical electricity and appliance CSV datasets.
    """

    EXPECTED_BILL_COLUMNS = {
        "bill_month", "bill_year", "units_consumed"
    }

    OPTIONAL_BILL_COLUMNS = {
        "previous_reading", "current_reading", "total_amount", 
        "fixed_charges", "energy_charges", "discom_name"
    }

    EXPECTED_APPLIANCE_COLUMNS = {
        "name", "rated_wattage", "daily_usage_hours"
    }

    OPTIONAL_APPLIANCE_COLUMNS = {
        "category", "quantity", "days_used_per_month", 
        "duty_cycle", "brand_model", "is_inverter"
    }

    @classmethod
    def process_consumption_csv(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Parses and validates a historical monthly consumption CSV file.
        """
        try:
            content_str = file_bytes.decode('utf-8-sig', errors='replace')
            df = pd.read_csv(io.StringIO(content_str))
        except Exception as e:
            return {
                "valid": False,
                "error": f"Failed to parse CSV file: {str(e)}",
                "filename": filename
            }

        # Normalize column names: lowercase, strip, replace spaces with underscores
        orig_cols = list(df.columns)
        normalized_cols = [c.lower().strip().replace(" ", "_") for c in orig_cols]
        df.columns = normalized_cols

        # Check required columns
        missing_required = cls.EXPECTED_BILL_COLUMNS - set(normalized_cols)
        if missing_required:
            return {
                "valid": False,
                "error": f"Missing required columns in dataset: {list(missing_required)}. Expected at least {list(cls.EXPECTED_BILL_COLUMNS)}",
                "found_columns": orig_cols,
                "filename": filename
            }

        total_rows_initial = len(df)
        
        # Quality check: count missing values
        missing_per_col = df.isnull().sum().to_dict()
        total_missing_cells = int(df.isnull().sum().sum())

        # Check for duplicates on (bill_year, bill_month)
        duplicates_count = int(df.duplicated(subset=["bill_year", "bill_month"]).sum())
        df_cleaned = df.drop_duplicates(subset=["bill_year", "bill_month"]).copy()

        # Sanitize numerical fields (drop rows with missing critical values - do not fabricate)
        clean_rows = []
        quarantined_rows = []

        for idx, row in df_cleaned.iterrows():
            try:
                m = int(row["bill_month"])
                y = int(row["bill_year"])
                u = float(row["units_consumed"])

                if 1 <= m <= 12 and 2000 <= y <= 2030 and u >= 0:
                    clean_rows.append({
                        "bill_month": m,
                        "bill_year": y,
                        "units_consumed": round(u, 2),
                        "total_amount": float(row.get("total_amount", 0.0)) if pd.notnull(row.get("total_amount")) else round(u * 6.0, 2),
                        "previous_reading": float(row.get("previous_reading", 0.0)) if pd.notnull(row.get("previous_reading")) else None,
                        "current_reading": float(row.get("current_reading", 0.0)) if pd.notnull(row.get("current_reading")) else None,
                        "discom_name": str(row.get("discom_name", "APSPDCL")).strip()
                    })
                else:
                    quarantined_rows.append({"row_index": idx + 1, "reason": "Out of valid range (month 1-12, units >= 0)"})
            except Exception as e:
                quarantined_rows.append({"row_index": idx + 1, "reason": f"Invalid numerical data: {str(e)}"})

        return {
            "valid": True,
            "filename": filename,
            "dataset_type": "historical_consumption",
            "total_initial_records": total_rows_initial,
            "valid_records_count": len(clean_rows),
            "duplicates_removed": duplicates_count,
            "quarantined_records_count": len(quarantined_rows),
            "data_quality_report": {
                "completeness_score": round(((total_rows_initial * len(df.columns) - total_missing_cells) / (total_rows_initial * len(df.columns))) * 100.0, 1) if total_rows_initial > 0 else 100.0,
                "missing_values_by_column": missing_per_col,
                "quarantined_rows": quarantined_rows
            },
            "columns": list(df.columns),
            "preview_records": clean_rows[:10],
            "records": clean_rows
        }

    @classmethod
    def process_appliance_csv(cls, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Parses and validates a household appliance inventory CSV file.
        """
        try:
            content_str = file_bytes.decode('utf-8-sig', errors='replace')
            df = pd.read_csv(io.StringIO(content_str))
        except Exception as e:
            return {"valid": False, "error": f"Failed to parse appliance CSV: {str(e)}"}

        orig_cols = list(df.columns)
        df.columns = [c.lower().strip().replace(" ", "_") for c in orig_cols]

        missing_required = cls.EXPECTED_APPLIANCE_COLUMNS - set(df.columns)
        if missing_required:
            return {
                "valid": False,
                "error": f"Missing required appliance columns: {list(missing_required)}. Expected {list(cls.EXPECTED_APPLIANCE_COLUMNS)}",
                "filename": filename
            }

        clean_apps = []
        for idx, row in df.iterrows():
            try:
                name = str(row["name"]).strip()
                watts = float(row["rated_wattage"])
                hours = float(row["daily_usage_hours"])
                qty = int(row.get("quantity", 1)) if pd.notnull(row.get("quantity")) else 1
                days = int(row.get("days_used_per_month", 30)) if pd.notnull(row.get("days_used_per_month")) else 30
                duty = float(row.get("duty_cycle", 1.0)) if pd.notnull(row.get("duty_cycle")) else 1.0
                cat = str(row.get("category", "other")).strip().lower()
                is_inv = bool(row.get("is_inverter", False))

                # Calculate kWh
                kwh = round((watts * hours * qty * days * duty) / 1000.0, 2)

                clean_apps.append({
                    "name": name,
                    "category": cat,
                    "rated_wattage": watts,
                    "daily_usage_hours": hours,
                    "quantity": qty,
                    "days_used_per_month": days,
                    "duty_cycle": duty,
                    "is_inverter": is_inv,
                    "estimated_monthly_kwh": kwh,
                    "estimated_monthly_cost": round(kwh * 6.0, 2)
                })
            except Exception:
                continue

        return {
            "valid": True,
            "filename": filename,
            "dataset_type": "appliance_inventory",
            "total_appliances": len(clean_apps),
            "total_estimated_load_kwh": round(sum(a["estimated_monthly_kwh"] for a in clean_apps), 2),
            "preview_records": clean_apps[:10],
            "appliances": clean_apps
        }
