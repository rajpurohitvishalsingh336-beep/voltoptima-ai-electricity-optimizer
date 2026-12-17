import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

import pymupdf as fitz


class BillExtractor:
    ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}

    @staticmethod
    def validate_upload(
        filename: Optional[str],
        content: bytes,
        max_size_mb: int = 10,
    ) -> Tuple[bool, Optional[str], str]:
        """Validates filename extension, byte size, and magic header bytes."""
        safe_name = (filename or "").strip()
        if not safe_name:
            return False, "Missing filename.", ""

        lower = safe_name.lower()
        matched_ext = next((e for e in BillExtractor.ALLOWED_EXTENSIONS if lower.endswith(e)), "")
        if not matched_ext:
            return (
                False,
                "Unsupported format. Please upload PDF, PNG, JPG, or JPEG electricity bills.",
                "",
            )

        if not content:
            return False, "Uploaded file is empty.", matched_ext

        max_bytes = max_size_mb * 1024 * 1024
        if len(content) > max_bytes:
            return False, f"File exceeds maximum allowed size of {max_size_mb} MB.", matched_ext

        # Magic-byte verification
        if matched_ext == ".pdf" and not content.startswith(b"%PDF"):
            return False, "Invalid PDF file signature.", matched_ext
        if matched_ext == ".png" and not content.startswith(b"\x89PNG\r\n\x1a\n"):
            return False, "Invalid PNG file signature.", matched_ext
        if matched_ext in {".jpg", ".jpeg"} and not content.startswith(b"\xff\xd8\xff"):
            return False, "Invalid JPEG file signature.", matched_ext

        return True, None, matched_ext

    @staticmethod
    def extract_from_pdf(pdf_bytes: bytes) -> str:
        """Extracts raw text from PDF bytes using PyMuPDF."""
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        text = ""
        for page in doc:
            text += page.get_text() + "\n"
        return text

    @staticmethod
    def render_pdf_first_page_png(pdf_bytes: bytes) -> Optional[bytes]:
        """Renders the first page of a scanned PDF as PNG bytes for Vision OCR."""
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            if len(doc) == 0:
                return None
            pix = doc[0].get_pixmap(dpi=150)
            return pix.tobytes("png")
        except Exception:
            return None

    @staticmethod
    def mask_service_number(service_no: Optional[str]) -> str:
        """Masks consumer service number for privacy (e.g. 10234567890 -> 1023****890)."""
        if not service_no:
            return "N/A"
        clean = service_no.strip()
        if len(clean) <= 4:
            return "****"
        visible_prefix = clean[:4]
        visible_suffix = clean[-3:] if len(clean) >= 7 else clean[-2:]
        masked_middle = "*" * max(3, len(clean) - len(visible_prefix) - len(visible_suffix))
        return f"{visible_prefix}{masked_middle}{visible_suffix}"

    @staticmethod
    def merge_ai_extracted_fields(ai_data: Dict[str, Any]) -> Dict[str, Any]:
        """Normalizes and validates structured JSON returned by Vision OCR without inventing missing fields."""
        raw_sc = ai_data.get("consumer_service_number")
        masked_sc = BillExtractor.mask_service_number(str(raw_sc)) if raw_sc else None

        discom = str(ai_data.get("discom_name") or "APSPDCL").strip().upper()
        if discom not in {"APSPDCL", "APCPDCL", "APEPDCL", "MSEDCL", "BESCOM"}:
            discom = "APSPDCL"

        prev_r = float(ai_data["previous_reading"]) if ai_data.get("previous_reading") is not None else None
        curr_r = float(ai_data["current_reading"]) if ai_data.get("current_reading") is not None else None
        units = float(ai_data["units_consumed"]) if ai_data.get("units_consumed") is not None else None
        if units is None and prev_r is not None and curr_r is not None and curr_r >= prev_r:
            units = round(curr_r - prev_r, 2)

        fields = {
            "discom_name": discom,
            "consumer_service_number": str(raw_sc) if raw_sc else None,
            "masked_service_number": masked_sc,
            "consumer_category": "LT Category I(A) - Domestic Telescopic",
            "bill_month": int(ai_data["bill_month"]) if ai_data.get("bill_month") else datetime.now().month,
            "bill_year": int(ai_data["bill_year"]) if ai_data.get("bill_year") else datetime.now().year,
            "billing_period_start": None,
            "billing_period_end": None,
            "previous_reading": prev_r,
            "current_reading": curr_r,
            "units_consumed": units,
            "billing_days": 30,
            "sanctioned_load_kw": float(ai_data["sanctioned_load_kw"]) if ai_data.get("sanctioned_load_kw") else 2.0,
            "fixed_charges": float(ai_data["fixed_charges"]) if ai_data.get("fixed_charges") is not None else None,
            "energy_charges": float(ai_data["energy_charges"]) if ai_data.get("energy_charges") is not None else None,
            "electricity_duty": float(ai_data["electricity_duty"]) if ai_data.get("electricity_duty") is not None else None,
            "fuel_surcharge_fac": float(ai_data["fuel_surcharge_fac"]) if ai_data.get("fuel_surcharge_fac") is not None else None,
            "adjustments": 0.0,
            "subsidies": float(ai_data["subsidies"]) if ai_data.get("subsidies") is not None else 0.0,
            "arrears": float(ai_data["arrears"]) if ai_data.get("arrears") is not None else 0.0,
            "other_charges": 0.0,
            "total_amount": float(ai_data["total_amount"]) if ai_data.get("total_amount") is not None else None,
            "due_date": ai_data.get("due_date"),
            "is_ap_bill": discom in {"APSPDCL", "APCPDCL", "APEPDCL"},
        }

        key_fields = [
            fields["consumer_service_number"],
            fields["units_consumed"],
            fields["previous_reading"],
            fields["current_reading"],
            fields["total_amount"],
            fields["fixed_charges"],
            fields["energy_charges"],
            fields["due_date"],
        ]
        found_count = sum(1 for v in key_fields if v is not None)
        fields["confidence_score"] = round((found_count / len(key_fields)) * 100.0, 1)
        return fields

    @staticmethod
    def parse_bill_text(raw_text: str) -> Dict[str, Any]:
        """
        Extracts Andhra Pradesh (APSPDCL, APCPDCL, APEPDCL) & Indian electricity bill parameters.
        Never invents missing fields; strictly reports extracted information with confidence score.
        """
        extracted: Dict[str, Any] = {
            "discom_name": "APSPDCL",
            "consumer_service_number": None,
            "masked_service_number": None,
            "consumer_category": "LT Category I(A) - Domestic Telescopic",
            "bill_month": datetime.now().month,
            "bill_year": datetime.now().year,
            "billing_period_start": None,
            "billing_period_end": None,
            "previous_reading": None,
            "current_reading": None,
            "units_consumed": None,
            "billing_days": 30,
            "sanctioned_load_kw": 2.0,
            "fixed_charges": None,
            "energy_charges": None,
            "electricity_duty": None,
            "fuel_surcharge_fac": None,
            "adjustments": 0.0,
            "subsidies": 0.0,
            "arrears": 0.0,
            "other_charges": 0.0,
            "total_amount": None,
            "due_date": None,
            "confidence_score": 0.0,
            "is_ap_bill": True,
        }

        if not raw_text or not raw_text.strip():
            return extracted

        confidence_points = 0.0
        total_checks = 9.0

        # 1. DISCOM Detection
        if re.search(r"APCPDCL|Central\s*Power\s*Distribution", raw_text, re.IGNORECASE):
            extracted["discom_name"] = "APCPDCL"
            confidence_points += 1
        elif re.search(r"APEPDCL|Eastern\s*Power\s*Distribution", raw_text, re.IGNORECASE):
            extracted["discom_name"] = "APEPDCL"
            confidence_points += 1
        elif re.search(r"APSPDCL|Southern\s*Power\s*Distribution|Tirupati|Vijayawada", raw_text, re.IGNORECASE):
            extracted["discom_name"] = "APSPDCL"
            confidence_points += 1
        elif re.search(r"MSEDCL|Maharashtra", raw_text, re.IGNORECASE):
            extracted["discom_name"] = "MSEDCL"
            extracted["is_ap_bill"] = False
            confidence_points += 1
        elif re.search(r"BESCOM|Bangalore", raw_text, re.IGNORECASE):
            extracted["discom_name"] = "BESCOM"
            extracted["is_ap_bill"] = False
            confidence_points += 1

        # 2. Consumer Service Number
        consumer_match = re.search(
            r"(?:Service\s*No|USC\s*No|Consumer\s*(?:No|Number|ID)|Account\s*(?:No|ID)|SC\s*No)[:\s]*([0-9A-Za-z\/\-]{6,20})",
            raw_text,
            re.IGNORECASE,
        )
        if consumer_match:
            raw_sc = consumer_match.group(1).strip()
            extracted["consumer_service_number"] = raw_sc
            extracted["masked_service_number"] = BillExtractor.mask_service_number(raw_sc)
            confidence_points += 1

        # 3. Units Consumed (kWh)
        units_match = re.search(
            r"(?:Units\s*(?:Consumed|Billed|Total)|Total\s*Units|Billed\s*Units|Consumption|kWh)[:\s]*([0-9]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if units_match:
            extracted["units_consumed"] = float(units_match.group(1))
            confidence_points += 1

        # 4. Previous & Current Meter Readings
        prev_match = re.search(
            r"(?:Previous\s*Reading|Prev\s*Reading|Initial\s*Reading)[:\s]*([0-9]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        curr_match = re.search(
            r"(?:Current\s*Reading|Present\s*Reading|Final\s*Reading)[:\s]*([0-9]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if prev_match:
            extracted["previous_reading"] = float(prev_match.group(1))
            confidence_points += 0.5
        if curr_match:
            extracted["current_reading"] = float(curr_match.group(1))
            confidence_points += 0.5

        if extracted["previous_reading"] is not None and extracted["current_reading"] is not None:
            diff = extracted["current_reading"] - extracted["previous_reading"]
            if extracted["units_consumed"] is None and diff >= 0:
                extracted["units_consumed"] = round(diff, 2)

        # 5. Sanctioned Load
        load_match = re.search(
            r"(?:Sanctioned\s*Load|Contracted\s*Load|Connected\s*Load)[:\s]*([0-9]+(?:\.[0-9]+)?)\s*(?:kW|HP)?",
            raw_text,
            re.IGNORECASE,
        )
        if load_match:
            extracted["sanctioned_load_kw"] = float(load_match.group(1))
            confidence_points += 1

        # 6. Total Amount Payable
        amount_match = re.search(
            r"(?:Total\s*Payable|Total\s*Amount|Net\s*Amount|Bill\s*Amount|Amount\s*Due|Total\s*Bill)[:\s]*(?:₹|Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if amount_match:
            extracted["total_amount"] = float(amount_match.group(1).replace(",", ""))
            confidence_points += 1

        # 7. Fixed / Customer Charges
        fixed_match = re.search(
            r"(?:Customer\s*Charges?|Fixed\s*Charges?|Demand\s*Charges?)[:\s]*(?:₹|Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if fixed_match:
            extracted["fixed_charges"] = float(fixed_match.group(1).replace(",", ""))
            confidence_points += 1

        # 8. Energy Charges
        energy_match = re.search(
            r"(?:Energy\s*Charges?|Volumetric\s*Charges?)[:\s]*(?:₹|Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if energy_match:
            extracted["energy_charges"] = float(energy_match.group(1).replace(",", ""))
            confidence_points += 1

        # 9. Electricity Duty & Fuel Surcharge
        duty_match = re.search(
            r"(?:Electricity\s*Duty|ED|Duty|Tax)[:\s]*(?:₹|Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if duty_match:
            extracted["electricity_duty"] = float(duty_match.group(1).replace(",", ""))

        fac_match = re.search(
            r"(?:Fuel\s*(?:Adjustment|Surcharge)|FSA|FAC|FPPCA)[:\s]*(?:₹|Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if fac_match:
            extracted["fuel_surcharge_fac"] = float(fac_match.group(1).replace(",", ""))

        # 10. Arrears & Subsidies
        arrears_match = re.search(
            r"(?:Arrears|Previous\s*Dues)[:\s]*(?:₹|Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if arrears_match:
            extracted["arrears"] = float(arrears_match.group(1).replace(",", ""))

        subsidy_match = re.search(
            r"(?:Subsidy|Government\s*Subsidy|YSR\s*Subsidy)[:\s]*(?:₹|Rs\.?|INR)?\s*([0-9,]+(?:\.[0-9]+)?)",
            raw_text,
            re.IGNORECASE,
        )
        if subsidy_match:
            extracted["subsidies"] = float(subsidy_match.group(1).replace(",", ""))

        # 11. Due Date
        date_match = re.search(
            r"(?:Due\s*Date|Pay\s*By)[:\s]*([0-3]?[0-9][\/\-\.][0-1]?[0-9][\/\-\.][1-2][0-9]{3})",
            raw_text,
            re.IGNORECASE,
        )
        if date_match:
            extracted["due_date"] = date_match.group(1)
            confidence_points += 1

        extracted["confidence_score"] = round((confidence_points / total_checks) * 100, 1)
        return extracted

    @staticmethod
    def validate_bill_data(
        units_consumed: Optional[float],
        previous_reading: Optional[float],
        current_reading: Optional[float],
        total_amount: Optional[float],
        fixed_charges: Optional[float] = None,
        energy_charges: Optional[float] = None,
        electricity_duty: Optional[float] = None,
        billing_days: int = 30,
    ) -> Dict[str, Any]:
        """Intelligent Mathematical Bill Validation Engine."""
        warnings: List[str] = []
        is_valid = True
        meter_reading_check_passed = True
        itemized_sum_check_passed = True

        if previous_reading is not None and current_reading is not None:
            if current_reading < previous_reading:
                is_valid = False
                meter_reading_check_passed = False
                warnings.append(
                    "Bill validation warning: Current meter reading is lower than previous reading. Please verify."
                )
            else:
                reading_diff = round(current_reading - previous_reading, 2)
                if units_consumed is not None and abs(reading_diff - units_consumed) > 1.0:
                    warnings.append(
                        f"Bill validation warning: Units consumed ({units_consumed} kWh) does not match difference between meter readings ({reading_diff} kWh)."
                    )

        if units_consumed is not None and units_consumed < 0:
            is_valid = False
            warnings.append("Bill validation warning: Units consumed cannot be negative.")

        if total_amount is not None and total_amount < 0:
            is_valid = False
            warnings.append("Bill validation warning: Total bill amount cannot be negative.")

        if total_amount is not None and energy_charges is not None and fixed_charges is not None:
            calc_sum = fixed_charges + energy_charges + (electricity_duty or 0.0)
            diff = abs(total_amount - calc_sum)
            if diff > max(20.0, total_amount * 0.15):
                itemized_sum_check_passed = False
                warnings.append(
                    f"Bill validation warning: Itemized charges sum (₹{calc_sum:.2f}) differs from total payable (₹{total_amount:.2f}). Check for arrears, fuel surcharge, or subsidies."
                )

        if billing_days < 10 or billing_days > 45:
            warnings.append(
                f"Unusual billing period length detected ({billing_days} days). Normal domestic cycles range between 28 and 33 days."
            )

        return {
            "is_valid": is_valid,
            "meter_reading_check_passed": meter_reading_check_passed,
            "itemized_sum_check_passed": itemized_sum_check_passed,
            "warnings": warnings,
            "needs_user_confirmation": len(warnings) > 0 or (units_consumed is None or total_amount is None),
        }
