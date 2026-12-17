"""
Centralized OpenAI Responses API Service for VoltOptima.

Responsibilities:
- Uses official OpenAI Python SDK (`openai.OpenAI`) and the Responses API (`client.responses.create`).
- Reads API key and model selection exclusively from backend environment/settings.
- Strips PII (emails, tokens, raw consumer service numbers, phone numbers) before sending context.
- Enforces input validation, timeouts, and graceful error handling with deterministic fallback signals.
"""

from __future__ import annotations

import base64
import json
import os
import re
from typing import Any, Dict, List, Optional

from openai import APIConnectionError, APIError, APITimeoutError, AuthenticationError, OpenAI, RateLimitError

from app.core.config import settings
from app.services.bill_extractor import BillExtractor

ALLOWED_MODELS = {
    "gpt-4o-mini",
    "gpt-4o",
    "gpt-4.1-mini",
    "gpt-4.1-nano",
    "gpt-4.1",
}

SENSITIVE_KEYS = {
    "email",
    "phone",
    "phone_number",
    "token",
    "access_token",
    "password",
    "user_id",
    "consumer_service_number",
    "raw_ocr_text",
}


class OpenAIService:
    """Production wrapper around the OpenAI Responses API with PII stripping and safe fallbacks."""

    @staticmethod
    def get_api_key() -> Optional[str]:
        key = settings.OPENAI_API_KEY or os.getenv("OPENAI_API_KEY")
        if key and key.strip() and not key.strip().startswith("your_"):
            return key.strip()
        return None

    @staticmethod
    def resolve_model(requested_model: Optional[str] = None) -> str:
        candidate = (requested_model or settings.OPENAI_MODEL or "gpt-4o-mini").strip()
        return candidate if candidate in ALLOWED_MODELS else settings.OPENAI_MODEL

    @staticmethod
    def sanitize_data(payload: Any) -> Any:
        """
        Recursively removes sensitive personal identifiers and masks service numbers
        before sending household energy data to an external AI provider.
        """
        if isinstance(payload, dict):
            cleaned: Dict[str, Any] = {}
            for k, v in payload.items():
                key_lower = str(k).lower()
                if key_lower in SENSITIVE_KEYS:
                    if key_lower == "consumer_service_number" and v:
                        cleaned["masked_service_number"] = BillExtractor.mask_service_number(str(v))
                    continue
                cleaned[k] = OpenAIService.sanitize_data(v)
            return cleaned
        if isinstance(payload, list):
            return [OpenAIService.sanitize_data(item) for item in payload]
        if isinstance(payload, str):
            # Redact email addresses in free text
            return re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", "[REDACTED_EMAIL]", payload)
        return payload

    @staticmethod
    def _create_client() -> Optional[OpenAI]:
        api_key = OpenAIService.get_api_key()
        if not api_key:
            return None
        return OpenAI(api_key=api_key, timeout=settings.OPENAI_TIMEOUT_SECONDS)

    @staticmethod
    def invoke_responses(
        instructions: str,
        input_payload: Any,
        model: Optional[str] = None,
        temperature: float = 0.2,
        max_output_tokens: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Executes a call to OpenAI's Responses API (`client.responses.create`).
        Returns `{"ok": True, "text": ..., "model": ..., "response_id": ...}` or
        `{"ok": False, "error": ..., "reason": ...}` on configuration/API failure.
        """
        client = OpenAIService._create_client()
        if client is None:
            return {
                "ok": False,
                "reason": "api_key_missing",
                "error": "OPENAI_API_KEY is not configured on the backend.",
            }

        resolved_model = OpenAIService.resolve_model(model)
        tokens_limit = max_output_tokens or settings.OPENAI_MAX_OUTPUT_TOKENS

        if isinstance(input_payload, str):
            trimmed = input_payload.strip()
            if not trimmed:
                return {"ok": False, "reason": "empty_input", "error": "Input prompt cannot be empty."}
            if len(trimmed) > 12000:
                input_payload = trimmed[:12000]

        try:
            response = client.responses.create(
                model=resolved_model,
                instructions=instructions,
                input=input_payload,
                temperature=temperature,
                max_output_tokens=tokens_limit,
                timeout=settings.OPENAI_TIMEOUT_SECONDS,
            )
            text = (getattr(response, "output_text", None) or "").strip()
            if not text:
                return {
                    "ok": False,
                    "reason": "empty_output",
                    "error": "OpenAI returned an empty response.",
                }
            return {
                "ok": True,
                "text": text,
                "model": resolved_model,
                "response_id": getattr(response, "id", None),
            }
        except APITimeoutError:
            return {"ok": False, "reason": "timeout", "error": "OpenAI request timed out."}
        except AuthenticationError:
            return {"ok": False, "reason": "auth_error", "error": "OpenAI API key authentication failed."}
        except RateLimitError:
            return {"ok": False, "reason": "rate_limit", "error": "OpenAI rate limit exceeded."}
        except (APIConnectionError, APIError) as exc:
            return {"ok": False, "reason": "api_error", "error": f"OpenAI API error: {exc.__class__.__name__}"}
        except Exception as exc:
            return {"ok": False, "reason": "unexpected_error", "error": f"AI service error: {exc.__class__.__name__}"}

    @staticmethod
    def generate_assistant_reply(
        query: str,
        user_context: Dict[str, Any],
        conversation_history: Optional[List[Dict[str, str]]] = None,
    ) -> Dict[str, Any]:
        """Module B: Grounded conversational AI reply using the Responses API."""
        sanitized_context = OpenAIService.sanitize_data(user_context)
        history = conversation_history or []

        instructions = (
            "You are VoltOptima AI Energy Assistant for households in Andhra Pradesh, India "
            "(APSPDCL, APCPDCL, APEPDCL).\n"
            "STRICT GROUNDING RULES:\n"
            "1. Only cite numbers, bills, appliances, and forecast values present in the verified JSON context.\n"
            "2. Official APERC FY 2026-27 Category I(A) Domestic Telescopic Slabs (authoritative; never invent rates): "
            "0-30 units: ₹1.90/kWh, 31-75: ₹3.00/kWh, 76-125: ₹4.50/kWh, 126-225: ₹6.00/kWh, "
            "226-400: ₹8.75/kWh, >400: ₹9.75/kWh. Electricity duty: ₹0.06/kWh; FAC: ₹0.25/kWh.\n"
            "3. Clearly distinguish actual meter readings from estimated appliance loads and explain unallocated standby variance.\n"
            "4. If the user asks about data that is missing (e.g., fewer than 2 bills for a comparison), state clearly what is missing.\n"
            "5. Respond concisely in structured Markdown with clear ₹ and kWh figures."
        )

        # Build Responses API input list with sanitized history + current context + question
        input_items: List[Dict[str, Any]] = [
            {
                "role": "user",
                "content": (
                    "VERIFIED HOUSEHOLD CONTEXT (PII REMOVED):\n"
                    f"{json.dumps(sanitized_context, default=str)}"
                ),
            }
        ]
        for msg in history[-6:]:
            role = msg.get("role")
            content = str(msg.get("content", "")).strip()
            if role in {"user", "assistant"} and content:
                input_items.append({"role": role, "content": content[:2000]})
        input_items.append({"role": "user", "content": query.strip()[:2000]})

        return OpenAIService.invoke_responses(
            instructions=instructions,
            input_payload=input_items,
            temperature=0.25,
        )

    @staticmethod
    def extract_bill_fields_from_image(
        image_bytes: bytes,
        mime_type: str = "image/jpeg",
    ) -> Dict[str, Any]:
        """
        Module C: Uses OpenAI Responses API multimodal vision to extract structured fields
        from uploaded PNG/JPG/JPEG electricity bills without inventing missing values.
        """
        if not image_bytes:
            return {"ok": False, "reason": "empty_file", "error": "Uploaded image is empty."}

        b64 = base64.b64encode(image_bytes).decode("ascii")
        data_url = f"data:{mime_type};base64,{b64}"

        instructions = (
            "Extract electricity bill fields from the provided Indian/Andhra Pradesh electricity bill image. "
            "Return ONLY a single valid JSON object with keys: "
            "discom_name (string or null), consumer_service_number (string or null), "
            "bill_month (int 1-12 or null), bill_year (int or null), "
            "previous_reading (number or null), current_reading (number or null), "
            "units_consumed (number or null), sanctioned_load_kw (number or null), "
            "fixed_charges (number or null), energy_charges (number or null), "
            "electricity_duty (number or null), fuel_surcharge_fac (number or null), "
            "subsidies (number or null), arrears (number or null), "
            "total_amount (number or null), due_date (YYYY-MM-DD or DD/MM/YYYY string or null), "
            "raw_text_summary (string). "
            "If a field is unreadable or absent, set it to null. NEVER guess or fabricate numbers."
        )

        input_items = [
            {
                "role": "user",
                "content": [
                    {"type": "input_text", "text": "Extract the bill fields accurately as JSON."},
                    {"type": "input_image", "image_url": data_url},
                ],
            }
        ]

        res = OpenAIService.invoke_responses(
            instructions=instructions,
            input_payload=input_items,
            temperature=0.0,
            max_output_tokens=700,
        )
        if not res.get("ok"):
            return res

        raw = res["text"]
        # Strip optional markdown code fences
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.IGNORECASE | re.DOTALL).strip()
        try:
            parsed = json.loads(cleaned)
            if not isinstance(parsed, dict):
                return {"ok": False, "reason": "invalid_json", "error": "OCR output was not a JSON object."}
            return {"ok": True, "data": parsed, "model": res["model"]}
        except json.JSONDecodeError:
            return {"ok": False, "reason": "invalid_json", "error": "Could not parse JSON from OCR vision response."}

    @staticmethod
    def explain_bill_intelligence(
        extracted_data: Dict[str, Any],
        tariff_comparison: Dict[str, Any],
        validation: Dict[str, Any],
        previous_bill: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Module C: Explains extracted bill components and MoM changes without inventing tariff rates."""
        payload = OpenAIService.sanitize_data({
            "extracted_bill": extracted_data,
            "aperc_tariff_comparison": tariff_comparison,
            "validation_checks": validation,
            "previous_bill": previous_bill,
        })
        instructions = (
            "You are VoltOptima's Bill Intelligence Analyst. Explain the user's electricity bill breakdown, "
            "why the total amount matches or differs from the official APERC FY 2026-27 calculation, "
            "and any validation warnings or changes vs the previous bill. "
            "Never invent charges or tariff rates not present in the JSON."
        )
        return OpenAIService.invoke_responses(
            instructions=instructions,
            input_payload=json.dumps(payload, default=str),
            temperature=0.2,
            max_output_tokens=500,
        )

    @staticmethod
    def explain_ml_insights(
        ml_summary: Dict[str, Any],
        household_meta: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Module A: Explains ML forecast, anomalies, and seasonal patterns truthfully."""
        payload = OpenAIService.sanitize_data({
            "household": household_meta,
            "ml_analysis": ml_summary,
        })
        instructions = (
            "You are VoltOptima's ML Energy Analyst. Summarize the household's consumption trend, "
            "next-month forecast, anomaly flags, and seasonal pattern strictly from the JSON metrics. "
            "If `is_ml_trained` is false or `status` is `insufficient_data`, clearly explain that a "
            "baseline heuristic is being used until more bills are uploaded. Never fabricate accuracy scores."
        )
        return OpenAIService.invoke_responses(
            instructions=instructions,
            input_payload=json.dumps(payload, default=str),
            temperature=0.2,
            max_output_tokens=500,
        )

    @staticmethod
    def explain_and_prioritize_optimization(
        plans_result: Dict[str, Any],
        appliances: List[Dict[str, Any]],
        household_meta: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Module D: Explains and prioritizes deterministic DSA/APERC optimization recommendations."""
        payload = OpenAIService.sanitize_data({
            "household": household_meta,
            "appliances": appliances,
            "deterministic_plans": plans_result,
        })
        instructions = (
            "You are VoltOptima's Optimization Advisor. Using ONLY the deterministic kWh and ₹ savings "
            "computed by the backend DSA & APERC tariff engine, provide a concise, prioritized action plan "
            "(top 3-5 actions ranked by comfort-to-savings impact) explaining why each adjustment reduces slab escalation."
        )
        return OpenAIService.invoke_responses(
            instructions=instructions,
            input_payload=json.dumps(payload, default=str),
            temperature=0.25,
            max_output_tokens=600,
        )
