import copy
import uuid
from typing import Any, Dict, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.core.data_repo import fetch_user_household, upsert_user_household
from app.core.local_auth import issue_local_access_token, local_auth_store
from app.core.storage_manager import DEMO_SANDBOX_UID, storage_fallback
from app.core.supabase_client import get_current_user

router = APIRouter(prefix="/auth", tags=["User Authentication & User ID Onboarding"])


class RegisterUserRequest(BaseModel):
    user_id: Optional[str] = Field(None, max_length=32)
    full_name: str = Field(..., min_length=2, max_length=80)
    email: Optional[str] = Field(None, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    household_type: str = "apartment"
    state: str = "Andhra Pradesh"
    city: str = "Vijayawada"
    electricity_provider: str = "APSPDCL"
    sanctioned_load_kw: float = Field(2.0, gt=0, le=100)
    num_members: int = Field(4, ge=1, le=30)
    monthly_budget: float = Field(2500.0, ge=0, le=500000)
    consumer_number: Optional[str] = Field(None, max_length=32)
    starter_template: Literal["blank", "appliances_only", "ap_sample"] = "blank"


class LoginUserRequest(BaseModel):
    identifier: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


def _seed_starter_workspace(internal_user_id: str, provider: str, template: str) -> None:
    if template == "blank":
        return

    demo_appliances = [
        r for r in storage_fallback.data.get("appliances", []) if r.get("user_id") == DEMO_SANDBOX_UID
    ]
    for app_row in demo_appliances:
        cloned = copy.deepcopy(app_row)
        cloned["id"] = str(uuid.uuid4())
        cloned["user_id"] = internal_user_id
        storage_fallback.insert_record("appliances", cloned)

    if template == "ap_sample":
        demo_bills = [
            r
            for r in storage_fallback.data.get("electricity_bills", [])
            if r.get("user_id") == DEMO_SANDBOX_UID
        ]
        for bill_row in demo_bills:
            cloned_bill = copy.deepcopy(bill_row)
            cloned_bill["id"] = str(uuid.uuid4())
            cloned_bill["user_id"] = internal_user_id
            cloned_bill["discom_name"] = provider or cloned_bill.get("discom_name", "APSPDCL")
            storage_fallback.insert_record("electricity_bills", cloned_bill)


@router.get("/check-user-id", response_model=Dict[str, Any])
async def check_user_id_availability(user_id: str = Query(..., min_length=1, max_length=40)):
    """Checks whether a desired custom User ID has a valid format and is available."""
    available, reason = local_auth_store.is_user_id_available(user_id)
    return {
        "user_id": user_id.strip(),
        "available": available,
        "reason": reason,
    }


@router.get("/suggest-user-id", response_model=Dict[str, str])
async def suggest_user_id(prefix: str = Query("VOLT-AP", min_length=2, max_length=12)):
    """Generates a unique, memorable User ID for new user onboarding."""
    clean_prefix = "".join(ch for ch in prefix.upper() if ch.isalnum() or ch == "-") or "VOLT-AP"
    return {"user_id": local_auth_store.generate_unique_user_id(clean_prefix)}


@router.post("/register", response_model=Dict[str, Any], status_code=status.HTTP_201_CREATED)
async def register_local_user(payload: RegisterUserRequest):
    """
    Creates a new isolated user account with a custom or auto-generated User ID.
    Does not auto-authenticate so the user can explicitly sign in using their User ID.
    """
    try:
        pub_user = local_auth_store.create_user(
            full_name=payload.full_name,
            password=payload.password,
            user_id=payload.user_id,
            email=payload.email,
            household_type=payload.household_type,
            state=payload.state,
            city=payload.city,
            electricity_provider=payload.electricity_provider,
            sanctioned_load_kw=payload.sanctioned_load_kw,
            num_members=payload.num_members,
            monthly_budget=payload.monthly_budget,
            consumer_number=payload.consumer_number,
        )
    except ValueError as exc:
        msg = str(exc)
        code = status.HTTP_409_CONFLICT if "already" in msg.lower() else status.HTTP_400_BAD_REQUEST
        raise HTTPException(status_code=code, detail=msg)

    # Create the user's isolated household configuration immediately
    upsert_user_household(
        {"id": pub_user["id"], "token": "vlocal.init", "is_demo": False},
        {
            "household_name": f"{pub_user['full_name']}'s Household",
            "household_type": pub_user["household_type"],
            "num_members": pub_user["num_members"],
            "state": pub_user["state"],
            "city": pub_user["city"],
            "electricity_provider": pub_user["electricity_provider"],
            "consumer_number": payload.consumer_number,
            "sanctioned_load_kw": pub_user["sanctioned_load_kw"],
            "monthly_budget": pub_user["monthly_budget"],
        },
    )
    _seed_starter_workspace(pub_user["id"], pub_user["electricity_provider"], payload.starter_template)

    return {
        "status": "created",
        "user_id": pub_user["user_id"],
        "user": pub_user,
        "starter_template": payload.starter_template,
        "message": f"New user created with User ID '{pub_user['user_id']}'. Sign in using your User ID and password.",
    }


@router.post("/login", response_model=Dict[str, Any])
async def login_by_user_id(payload: LoginUserRequest):
    """Authenticates a registered user by User ID (or email) and password."""
    user = local_auth_store.authenticate(payload.identifier, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid User ID/email or password.",
        )

    token = issue_local_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user,
    }


@router.get("/me", response_model=Dict[str, Any])
async def get_authenticated_me(user: dict = Depends(get_current_user)):
    """Validates current bearer session and returns authenticated User ID identity."""
    household = fetch_user_household(user)
    return {
        "id": user["id"],
        "user_id": user.get("user_id") or user.get("email") or user["id"],
        "email": user.get("email") or "",
        "full_name": user.get("full_name") or "Consumer",
        "is_demo": bool(user.get("is_demo")),
        "auth_provider": user.get("auth_provider", "unknown"),
        "electricity_provider": household.get("electricity_provider", "APSPDCL"),
        "state": household.get("state", "Andhra Pradesh"),
    }
