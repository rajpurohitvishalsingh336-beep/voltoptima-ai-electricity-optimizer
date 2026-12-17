from fastapi import APIRouter, Depends, HTTPException, status
from typing import Any, Dict

from app.core.data_repo import (
    fetch_user_appliances,
    fetch_user_bills,
    fetch_user_household,
    is_demo_user,
)
from app.core.storage_manager import storage_fallback
from app.core.supabase_client import get_current_user, get_supabase_client
from app.schemas.simulator import ChatQueryRequest
from app.services.energy_assistant import EnergyAssistantService
from app.services.ml_forecaster import MLForecaster

router = APIRouter(prefix="/chat", tags=["AI Energy Assistant"])


async def _handle_chat_request(payload: ChatQueryRequest, user: dict) -> Dict[str, Any]:
    if not payload.query or not payload.query.strip():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Query message cannot be empty.",
        )

    bills = fetch_user_bills(user, ascending=False, limit=6)
    appliances = fetch_user_appliances(user)
    household = fetch_user_household(user)

    app_kwh = sum(float(a.get("estimated_monthly_kwh", 0.0)) for a in appliances)
    forecast = MLForecaster.forecast_next_month(
        historical_bills=bills,
        household_budget=float(household.get("monthly_budget", 2500.0)),
        sanctioned_load_kw=float(household.get("sanctioned_load_kw", 2.0)),
        provider_name=household.get("electricity_provider", "APSPDCL"),
        appliances_monthly_kwh=app_kwh,
    )

    user_context = {
        "bills": bills,
        "appliances": appliances,
        "household": household,
        "forecast": forecast,
    }

    result = EnergyAssistantService.answer_query(
        query=payload.query,
        user_context=user_context,
        conversation_history=payload.history or [],
    )

    # Persist into Supabase `chat_history` table (schema 001)
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            client.table("chat_history").insert(
                {
                    "user_id": user["id"],
                    "role": "user",
                    "content": payload.query.strip(),
                }
            ).execute()
            client.table("chat_history").insert(
                {
                    "user_id": user["id"],
                    "role": "assistant",
                    "content": result["content"],
                    "evidence_data": result.get("evidence_data", {}),
                    "calculation_basis": result.get("ai_engine"),
                }
            ).execute()
        except Exception:
            pass
    else:
        storage_fallback.insert_record(
            "chat_history", {"user_id": user["id"], "role": "user", "content": payload.query.strip()}
        )
        storage_fallback.insert_record(
            "chat_history",
            {
                "user_id": user["id"],
                "role": "assistant",
                "content": result["content"],
                "evidence_data": result.get("evidence_data", {}),
            },
        )

    return result


@router.post("", response_model=Dict[str, Any])
async def chat_root(
    payload: ChatQueryRequest,
    user: dict = Depends(get_current_user),
):
    """Primary conversational AI endpoint."""
    return await _handle_chat_request(payload, user)


@router.post("/query", response_model=Dict[str, Any])
async def chat_with_assistant(
    payload: ChatQueryRequest,
    user: dict = Depends(get_current_user),
):
    """Alias for conversational AI query (/api/v1/chat/query)."""
    return await _handle_chat_request(payload, user)


@router.get("/history", response_model=list)
async def get_chat_history(user: dict = Depends(get_current_user)):
    """Fetches past chat conversation history for the authenticated user."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = (
                client.table("chat_history")
                .select("*")
                .eq("user_id", user["id"])
                .order("created_at")
                .limit(30)
                .execute()
            )
            if res is not None and res.data is not None:
                return res.data
        except Exception:
            pass
    return storage_fallback.get_records("chat_history", user["id"])


@router.delete("/history", response_model=Dict[str, Any])
async def clear_chat_history(user: dict = Depends(get_current_user)):
    """Clears chat history for the authenticated user."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            client.table("chat_history").delete().eq("user_id", user["id"]).execute()
        except Exception:
            pass
    storage_fallback.data["chat_history"] = [
        m for m in storage_fallback.data.get("chat_history", []) if m.get("user_id") != user["id"]
    ]
    return {"status": "cleared"}
