from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from typing import Any, Dict, Optional

from app.core.data_repo import fetch_user_household, upsert_user_household
from app.core.supabase_client import get_current_user

router = APIRouter(prefix="/household", tags=["Household Profile & Settings"])


class HouseholdUpdateRequest(BaseModel):
    household_name: Optional[str] = Field(None, min_length=1, max_length=100)
    household_type: Optional[str] = None
    num_members: Optional[int] = Field(None, ge=1, le=30)
    state: Optional[str] = None
    city: Optional[str] = None
    electricity_provider: Optional[str] = None
    consumer_number: Optional[str] = None
    sanctioned_load_kw: Optional[float] = Field(None, gt=0, le=100)
    monthly_budget: Optional[float] = Field(None, ge=0, le=500000)


@router.get("", response_model=Dict[str, Any])
async def get_household_profile(user: dict = Depends(get_current_user)):
    """Returns the authenticated user's household electricity profile."""
    profile = fetch_user_household(user)
    return {
        **profile,
        "user_id": user.get("user_id") or user.get("id"),
        "email": user.get("email"),
        "full_name": user.get("full_name"),
    }


@router.put("", response_model=Dict[str, Any])
async def update_household_profile(
    payload: HouseholdUpdateRequest,
    user: dict = Depends(get_current_user),
):
    """Updates household DISCOM, sanctioned load, budget, and location settings."""
    updated = upsert_user_household(user, payload.model_dump(exclude_none=True))
    return {"status": "saved", "household": updated}
