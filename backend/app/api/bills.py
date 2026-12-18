import os
import re
import uuid
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.core.config import settings
from app.core.data_repo import fetch_user_bills, fetch_user_household, is_demo_user
from app.core.storage_manager import storage_fallback
from app.core.supabase_client import get_current_user, get_supabase_client
from app.schemas.bills import BillCreateManual, BillExtractionConfirm
from app.services.ai_service import OpenAIService
from app.services.anomaly_detector import AnomalyDetector
from app.services.bill_extractor import BillExtractor
from app.services.tariff_engine import TariffEngine

router = APIRouter(prefix="/bills", tags=["Electricity Bills"])

MIME_MAP = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def _safe_filename(name: str) -> str:
    base = os.path.basename(name or "bill")
    return re.sub(r"[^A-Za-z0-9._-]", "_", base)[:80]


@router.post("/upload", response_model=Dict[str, Any])
async def upload_and_extract_bill(
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    """
    Step 1: Upload AP Electricity Bill (PDF, PNG, JPG, JPEG).
    Validates file type/size/signature, runs PyMuPDF or OpenAI Vision OCR,
    masks consumer service number, compares against authoritative APERC FY 2026-27 slabs,
    and returns extracted data for user review before committing.
    """
    content = await file.read()
    is_valid_file, err_msg, ext = BillExtractor.validate_upload(
        file.filename, content, max_size_mb=settings.MAX_UPLOAD_SIZE_MB
    )
    if not is_valid_file:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=err_msg,
        )

    raw_text = ""
    extracted: Dict[str, Any]
    ocr_method = "pymupdf_text"
    ocr_status = "extracted"

    if ext == ".pdf":
        try:
            raw_text = BillExtractor.extract_from_pdf(content)
        except Exception:
            raw_text = ""

        if len(raw_text.strip()) >= 40:
            extracted = BillExtractor.parse_bill_text(raw_text)
        else:
            # Scanned PDF fallback -> render page 1 and run Vision OCR if available
            png_bytes = BillExtractor.render_pdf_first_page_png(content)
            vision_res = (
                OpenAIService.extract_bill_fields_from_image(png_bytes, mime_type="image/png")
                if png_bytes
                else {"ok": False}
            )
            if vision_res.get("ok"):
                extracted = BillExtractor.merge_ai_extracted_fields(vision_res["data"])
                raw_text = str(vision_res["data"].get("raw_text_summary") or "")
                ocr_method = f"openai_vision_pdf ({vision_res['model']})"
            else:
                extracted = BillExtractor.parse_bill_text(raw_text)
                ocr_method = "manual_review_required"
                ocr_status = "manual_review_required"
    else:
        mime = MIME_MAP.get(ext, "image/jpeg")
        vision_res = OpenAIService.extract_bill_fields_from_image(content, mime_type=mime)
        if vision_res.get("ok"):
            extracted = BillExtractor.merge_ai_extracted_fields(vision_res["data"])
            raw_text = str(vision_res["data"].get("raw_text_summary") or "")
            ocr_method = f"openai_vision_image ({vision_res['model']})"
        else:
            extracted = BillExtractor.parse_bill_text("")
            ocr_method = "manual_review_required"
            ocr_status = "manual_review_required"

    # Store private bill file in Supabase Storage for authenticated users (never public)
    storage_object_path = None
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            obj_path = f"{user['id']}/{uuid.uuid4().hex}_{_safe_filename(file.filename or 'bill')}"
            client.storage.from_(settings.SUPABASE_STORAGE_BUCKET).upload(
                path=obj_path,
                file=content,
                file_options={"content-type": MIME_MAP.get(ext, "application/octet-stream")},
            )
            storage_object_path = obj_path
        except Exception:
            storage_object_path = None

    validation = BillExtractor.validate_bill_data(
        units_consumed=extracted.get("units_consumed"),
        previous_reading=extracted.get("previous_reading"),
        current_reading=extracted.get("current_reading"),
        total_amount=extracted.get("total_amount"),
        fixed_charges=extracted.get("fixed_charges"),
        energy_charges=extracted.get("energy_charges"),
        electricity_duty=extracted.get("electricity_duty"),
        billing_days=extracted.get("billing_days", 30),
    )

    household = fetch_user_household(user)
    provider = extracted.get("discom_name") or household.get("electricity_provider", "APSPDCL")
    units_for_calc = extracted.get("units_consumed")

    if units_for_calc is not None and units_for_calc >= 0:
        ap_calc = TariffEngine.calculate_bill(
            units_consumed=float(units_for_calc),
            sanctioned_load_kw=float(extracted.get("sanctioned_load_kw") or household.get("sanctioned_load_kw", 2.0)),
            provider_name=provider,
            subsidies=float(extracted.get("subsidies") or 0.0),
            arrears=float(extracted.get("arrears") or 0.0),
        )
    else:
        ap_calc = None

    # Record extraction in Supabase `bill_extractions` (best-effort)
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            client.table("bill_extractions").insert(
                {
                    "user_id": user["id"],
                    "file_name": _safe_filename(file.filename or "bill"),
                    "file_size_bytes": len(content),
                    "extracted_data": {k: v for k, v in extracted.items() if k != "consumer_service_number"},
                    "confidence_score": extracted.get("confidence_score", 0.0),
                    "status": "pending",
                }
            ).execute()
        except Exception:
            pass

    # Optional AI explanation grounded on extracted fields & APERC tariff comparison
    previous_bills = fetch_user_bills(user, ascending=False, limit=1)
    prev_bill = previous_bills[0] if previous_bills else None
    ai_expl_res = (
        OpenAIService.explain_bill_intelligence(
            extracted_data=extracted,
            tariff_comparison=ap_calc or {},
            validation=validation,
            previous_bill=prev_bill,
        )
        if ap_calc is not None
        else {"ok": False}
    )

    if ai_expl_res.get("ok"):
        ai_explanation = ai_expl_res["text"]
    elif ap_calc is not None:
        ai_explanation = (
            f"Authoritative APERC FY 2026-27 calculation for {ap_calc['units_consumed']} kWh ({provider}): "
            f"Energy charges ₹{ap_calc['energy_charges']:.2f}, Customer charges ₹{ap_calc['fixed_charges']:.2f}, "
            f"Electricity duty ₹{ap_calc['electricity_duty_tax']:.2f}, FAC ₹{ap_calc['fuel_adjustment_charges']:.2f}, "
            f"Total ₹{ap_calc['total_payable']:.2f}."
        )
    else:
        ai_explanation = (
            "Image/scanned OCR could not automatically read units or total amount (no Vision API key configured or blurry scan). "
            "Please enter or verify the bill values below before saving."
        )

    return {
        "file_name": file.filename,
        "file_size": len(content),
        "storage_path": storage_object_path,
        "ocr_method": ocr_method,
        "ocr_status": ocr_status,
        "discom_identified": provider,
        "masked_service_number": extracted.get("masked_service_number") or "****",
        "extracted_data": extracted,
        "tariff_comparison": (
            {
                "calculated_ap_bill": ap_calc["total_payable"],
                "energy_charges": ap_calc["energy_charges"],
                "fixed_charges": ap_calc["fixed_charges"],
                "electricity_duty_tax": ap_calc["electricity_duty_tax"],
                "fuel_adjustment_charges": ap_calc["fuel_adjustment_charges"],
                "slab_breakdown": ap_calc["slab_breakdown"],
                "difference_explanation": "Official APERC FY 2026-27 telescopic slabs applied. Differences may stem from arrears, subsidies, or fuel surcharge adjustments.",
            }
            if ap_calc
            else None
        ),
        "validation": validation,
        "ai_explanation": ai_explanation,
        "requires_verification": True,
    }


@router.post("/confirm", response_model=Dict[str, Any])
async def confirm_and_save_bill(
    payload: BillExtractionConfirm,
    user: dict = Depends(get_current_user),
):
    """Step 2: Commit user-reviewed/corrected AP bill to database and evaluate consumption anomalies."""
    if payload.current_reading < payload.previous_reading:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current meter reading cannot be less than previous meter reading.",
        )

    historical_bills = fetch_user_bills(user, ascending=False)

    duplicate = any(
        b.get("bill_month") == payload.bill_month and b.get("bill_year") == payload.bill_year
        for b in historical_bills
    )
    if duplicate:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"A bill for {payload.bill_month}/{payload.bill_year} already exists in your records. Please edit or delete the existing record first.",
        )

    masked_sc = payload.masked_service_number or BillExtractor.mask_service_number(payload.consumer_service_number)

    # Calculate APERC reference if user omitted itemized energy charges
    ap_ref = TariffEngine.calculate_bill(
        units_consumed=payload.units_consumed,
        sanctioned_load_kw=payload.sanctioned_load_kw,
        provider_name=payload.discom_name,
        subsidies=payload.subsidies,
        arrears=payload.arrears,
    )

    bill_record = {
        "user_id": user["id"],
        "bill_month": payload.bill_month,
        "bill_year": payload.bill_year,
        "previous_reading": payload.previous_reading,
        "current_reading": payload.current_reading,
        "units_consumed": payload.units_consumed,
        "fixed_charges": payload.fixed_charges if payload.fixed_charges is not None else ap_ref["fixed_charges"],
        "energy_charges": payload.energy_charges if payload.energy_charges else ap_ref["energy_charges"],
        "electricity_duty_tax": payload.electricity_duty if payload.electricity_duty else ap_ref["electricity_duty_tax"],
        "fuel_adjustment_charges": payload.fuel_surcharge_fac if payload.fuel_surcharge_fac else ap_ref["fuel_adjustment_charges"],
        "other_charges": payload.arrears + payload.adjustments,
        "subsidies_adjustments": payload.subsidies,
        "total_amount": payload.total_amount,
        "due_date": payload.due_date,
        "billing_days": payload.billing_days,
        "bill_file_url": payload.storage_path,
        "is_verified": True,
        "discom_name": payload.discom_name,
        "consumer_service_number": payload.consumer_service_number,
        "masked_service_number": masked_sc,
    }

    saved_bill = None
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            insert_res = client.table("electricity_bills").insert(bill_record).execute()
            if insert_res and insert_res.data:
                saved_bill = insert_res.data[0]
        except Exception:
            pass

    if not saved_bill:
        saved_bill = storage_fallback.insert_record("electricity_bills", bill_record)

    validation = BillExtractor.validate_bill_data(
        units_consumed=payload.units_consumed,
        previous_reading=payload.previous_reading,
        current_reading=payload.current_reading,
        total_amount=payload.total_amount,
        fixed_charges=bill_record["fixed_charges"],
        energy_charges=bill_record["energy_charges"],
        electricity_duty=bill_record["electricity_duty_tax"],
        billing_days=payload.billing_days,
    )

    anomalies = AnomalyDetector.detect_anomalies(historical_bills, saved_bill)
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            client.table("bill_validation_results").insert(
                {
                    "bill_id": saved_bill["id"],
                    "user_id": user["id"],
                    "is_valid": validation["is_valid"],
                    "meter_reading_check_passed": validation["meter_reading_check_passed"],
                    "itemized_sum_check_passed": validation["itemized_sum_check_passed"],
                    "warnings": validation["warnings"],
                }
            ).execute()
            for a in anomalies:
                client.table("consumption_anomalies").insert(
                    {
                        "user_id": user["id"],
                        "bill_id": saved_bill["id"],
                        "anomaly_type": a["anomaly_type"],
                        "severity": a["severity"],
                        "description": a["description"],
                        "metric_value": a["metric_value"],
                        "baseline_value": a["baseline_value"],
                        "percentage_deviation": a["percentage_deviation"],
                        "statistical_method": a["statistical_method"],
                    }
                ).execute()
        except Exception:
            pass
    else:
        for a in anomalies:
            storage_fallback.insert_record(
                "consumption_anomalies", {"user_id": user["id"], "bill_id": saved_bill["id"], **a}
            )

    return {
        "status": "success",
        "bill": saved_bill,
        "discom": payload.discom_name,
        "masked_service_number": masked_sc,
        "anomalies_detected": len(anomalies),
        "anomalies": anomalies,
        "validation": validation,
    }


@router.post("/manual", response_model=Dict[str, Any])
async def add_bill_manual(
    payload: BillCreateManual,
    user: dict = Depends(get_current_user),
):
    """Manually creates a verified electricity bill with AP DISCOM support."""
    confirm_payload = BillExtractionConfirm(
        discom_name=payload.discom_name or "APSPDCL",
        consumer_service_number=payload.consumer_service_number,
        masked_service_number=BillExtractor.mask_service_number(payload.consumer_service_number),
        bill_month=payload.bill_month,
        bill_year=payload.bill_year,
        previous_reading=payload.previous_reading,
        current_reading=payload.current_reading,
        units_consumed=payload.units_consumed,
        total_amount=payload.total_amount,
        sanctioned_load_kw=payload.sanctioned_load_kw or 2.0,
        fixed_charges=payload.fixed_charges if payload.fixed_charges is not None else 75.0,
        energy_charges=payload.energy_charges or 0.0,
        electricity_duty=payload.electricity_duty or 0.0,
        fuel_surcharge_fac=payload.fuel_surcharge_fac or 0.0,
        adjustments=payload.adjustments or 0.0,
        subsidies=payload.subsidies or 0.0,
        arrears=payload.arrears or 0.0,
        due_date=payload.due_date,
        billing_days=payload.billing_days or 30,
        file_name="manual_entry",
    )
    return await confirm_and_save_bill(confirm_payload, user)


@router.put("/{bill_id}", response_model=Dict[str, Any])
async def update_bill(
    bill_id: str,
    payload: BillCreateManual,
    user: dict = Depends(get_current_user),
):
    """Allows users to review and correct an existing saved bill."""
    if payload.current_reading < payload.previous_reading:
        raise HTTPException(status_code=400, detail="Current reading cannot be below previous reading.")

    updates = {
        "bill_month": payload.bill_month,
        "bill_year": payload.bill_year,
        "previous_reading": payload.previous_reading,
        "current_reading": payload.current_reading,
        "units_consumed": payload.units_consumed,
        "total_amount": payload.total_amount,
        "fixed_charges": payload.fixed_charges,
        "energy_charges": payload.energy_charges,
        "electricity_duty_tax": payload.electricity_duty,
        "fuel_adjustment_charges": payload.fuel_surcharge_fac,
        "billing_days": payload.billing_days or 30,
        "discom_name": payload.discom_name or "APSPDCL",
        "masked_service_number": BillExtractor.mask_service_number(payload.consumer_service_number),
    }

    updated = None
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = (
                client.table("electricity_bills")
                .update(updates)
                .eq("id", bill_id)
                .eq("user_id", user["id"])
                .execute()
            )
            if res and res.data:
                updated = res.data[0]
        except Exception:
            pass
    else:
        updated = storage_fallback.update_record("electricity_bills", bill_id, updates, user_id=user["id"])

    if not updated:
        raise HTTPException(status_code=404, detail="Bill not found")
    return {"status": "updated", "bill": updated}


@router.get("", response_model=List[Dict[str, Any]])
async def list_user_bills(user: dict = Depends(get_current_user)):
    """Returns verified electricity bills for the authenticated user (newest first)."""
    return fetch_user_bills(user, ascending=False)


@router.get("/{bill_id}/intelligence", response_model=Dict[str, Any])
async def get_bill_intelligence(bill_id: str, user: dict = Depends(get_current_user)):
    """Provides authoritative APERC tariff verification + AI bill explanation for a saved bill."""
    bills = fetch_user_bills(user, ascending=False)
    target = next((b for b in bills if str(b.get("id")) == bill_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="Bill not found")

    idx = bills.index(target)
    prev_bill = bills[idx + 1] if idx + 1 < len(bills) else None
    household = fetch_user_household(user)
    provider = target.get("discom_name") or household.get("electricity_provider", "APSPDCL")
    load_kw = float(household.get("sanctioned_load_kw", 2.0))

    ap_calc = TariffEngine.calculate_bill(
        units_consumed=float(target.get("units_consumed", 0.0)),
        sanctioned_load_kw=load_kw,
        provider_name=provider,
        subsidies=float(target.get("subsidies_adjustments", 0.0)),
        arrears=float(target.get("other_charges", 0.0)),
    )
    validation = BillExtractor.validate_bill_data(
        units_consumed=target.get("units_consumed"),
        previous_reading=target.get("previous_reading"),
        current_reading=target.get("current_reading"),
        total_amount=target.get("total_amount"),
        fixed_charges=target.get("fixed_charges"),
        energy_charges=target.get("energy_charges"),
        electricity_duty=target.get("electricity_duty_tax"),
        billing_days=int(target.get("billing_days", 30)),
    )
    ai_res = OpenAIService.explain_bill_intelligence(
        extracted_data=target,
        tariff_comparison=ap_calc,
        validation=validation,
        previous_bill=prev_bill,
    )
    return {
        "bill": target,
        "aperc_tariff_breakdown": ap_calc,
        "validation": validation,
        "ai_explanation": (
            ai_res["text"]
            if ai_res.get("ok")
            else f"Official APERC FY 2026-27 total for {ap_calc['units_consumed']} kWh ({provider}) is ₹{ap_calc['total_payable']:.2f}."
        ),
        "ai_powered": bool(ai_res.get("ok")),
    }


@router.delete("/{bill_id}")
async def delete_bill(bill_id: str, user: dict = Depends(get_current_user)):
    """Deletes user's own bill record."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            client.table("electricity_bills").delete().eq("id", bill_id).eq("user_id", user["id"]).execute()
        except Exception:
            pass
    else:
        storage_fallback.delete_record("electricity_bills", bill_id, user_id=user["id"])
    return {"status": "deleted", "id": bill_id}
