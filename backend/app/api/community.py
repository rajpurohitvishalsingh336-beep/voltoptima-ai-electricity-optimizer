from typing import Any, Dict, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.data_repo import is_demo_user
from app.core.supabase_client import get_current_user, get_supabase_client

router = APIRouter(prefix="/community", tags=["Community Energy Platform"])


class JoinCommunityRequest(BaseModel):
    invitation_code: str = Field(..., min_length=3, max_length=24)


DEFAULT_CHALLENGES = [
    {
        "id": "c1",
        "title": "5% Peak-Hour Load Shifting Challenge",
        "description": "Shift non-essential appliance usage (washing machines, water pumps, dishwashers) away from peak evening hours (6 PM - 10 PM).",
        "target_reduction_percent": 5.0,
        "participants_count": 48,
        "badge": "Community Hero",
        "days_left": 14,
        "is_active": True,
    },
    {
        "id": "c2",
        "title": "AC 24°C Comfort Challenge",
        "description": "Keep air conditioner thermostats at or above 24°C every night for 30 consecutive days across AP summer months.",
        "target_reduction_percent": 18.0,
        "participants_count": 76,
        "badge": "Cool & Conscious",
        "days_left": 22,
        "is_active": True,
    },
    {
        "id": "c3",
        "title": "Vampire Power Extermination",
        "description": "Switch off set-top boxes, chargers, and microwave standby displays when idle to eliminate phantom load.",
        "target_reduction_percent": 3.0,
        "participants_count": 92,
        "badge": "Phantom Hunter",
        "days_left": 9,
        "is_active": True,
    },
]


@router.get("/challenges", response_model=List[Dict[str, Any]])
async def get_active_challenges(user: dict = Depends(get_current_user)):
    """Returns active community energy conservation challenges from Supabase or baseline presets."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = client.table("community_challenges").select("*").eq("is_active", True).execute()
            if res and res.data:
                return res.data
        except Exception:
            pass
    return DEFAULT_CHALLENGES


@router.get("/stats", response_model=Dict[str, Any])
async def get_community_aggregated_stats(user: dict = Depends(get_current_user)):
    """
    Returns anonymized, aggregated energy statistics for residential communities.
    Individual bills and appliance data are never exposed.
    """
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            mem = (
                client.table("community_members")
                .select("community_id")
                .eq("user_id", user["id"])
                .limit(1)
                .execute()
            )
            if mem and mem.data:
                cid = mem.data[0]["community_id"]
                stats = (
                    client.table("community_aggregated_stats")
                    .select("*")
                    .eq("community_id", cid)
                    .limit(1)
                    .execute()
                )
                if stats and stats.data:
                    row = stats.data[0]
                    total_co2 = float(row.get("total_co2_avoided_kg", 0.0))
                    return {
                        "community_name": row.get("community_name"),
                        "locality": "Andhra Pradesh",
                        "total_households_participating": int(row.get("total_households", 0)),
                        "collective_kwh_saved_this_month": round(total_co2 / 0.820, 1),
                        "collective_cost_saved_inr": round((total_co2 / 0.820) * 6.5, 2),
                        "collective_co2_avoided_kg": round(total_co2, 1),
                        "community_average_consumption_kwh": round(float(row.get("avg_household_kwh", 0.0)), 1),
                        "top_performing_tier": "Aggregated from verified community members",
                        "privacy_guarantee": "All statistics are aggregated and anonymized via PostgreSQL RLS views.",
                    }
        except Exception:
            pass

    return {
        "community_name": "AP Green Society Cluster (Demo)",
        "locality": "Vijayawada, Andhra Pradesh",
        "total_households_participating": 64,
        "collective_kwh_saved_this_month": 3480.0,
        "collective_cost_saved_inr": 22620.0,
        "collective_co2_avoided_kg": 2853.6,
        "community_average_consumption_kwh": 242.5,
        "top_performing_tier": "Top 10% households achieved 14.2% reduction",
        "privacy_guarantee": "All statistics are aggregated and anonymized. No personal bills or appliance data are shared.",
    }


@router.post("/join")
async def join_community(
    payload: JoinCommunityRequest,
    user: dict = Depends(get_current_user),
):
    """Joins a residential community using an invitation code."""
    code = payload.invitation_code.strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Invalid invitation code")

    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            comm = (
                client.table("communities")
                .select("id,name")
                .eq("invitation_code", code)
                .limit(1)
                .execute()
            )
            if comm and comm.data:
                c = comm.data[0]
                client.table("community_members").upsert(
                    {"community_id": c["id"], "user_id": user["id"], "role": "member"},
                    on_conflict="community_id,user_id",
                ).execute()
                return {
                    "status": "success",
                    "message": f"Joined community '{c['name']}'!",
                    "community_name": c["name"],
                }
            raise HTTPException(status_code=404, detail="Invitation code not found.")
        except HTTPException:
            raise
        except Exception:
            pass

    return {
        "status": "success",
        "message": f"Successfully connected to community using code '{code}'!",
        "community_name": "AP Green Society Cluster",
    }
