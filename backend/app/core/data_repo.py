"""
Unified Data Repository for VoltOptima.
Routes authenticated users strictly to Supabase (enforcing RLS via user JWT),
and uses LocalStorageFallback only for the isolated demo sandbox or offline fallback.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from app.core.storage_manager import storage_fallback
from app.core.supabase_client import get_supabase_client

DEFAULT_HOUSEHOLD: Dict[str, Any] = {
    "household_name": "Primary AP Household",
    "household_type": "apartment",
    "num_members": 4,
    "state": "Andhra Pradesh",
    "city": "Vijayawada",
    "electricity_provider": "APSPDCL",
    "sanctioned_load_kw": 2.0,
    "monthly_budget": 2500.0,
    "currency": "INR",
    "grid_emission_factor": 0.8200,
}

# In-memory goals fallback keyed by user_id
USER_GOALS_CACHE: Dict[str, Dict[str, Any]] = {}


def is_demo_user(user: Dict[str, Any]) -> bool:
    """Returns True when operations should stay in local storage (demo sandbox or vlocal User ID session)."""
    token = str(user.get("token") or "")
    return bool(user.get("is_demo")) or token == "demo-token" or token.startswith("vlocal.")


def fetch_user_household(user: Dict[str, Any]) -> Dict[str, Any]:
    """Fetches household profile from Supabase or fallback cache."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = (
                client.table("households")
                .select("*")
                .eq("user_id", user["id"])
                .limit(1)
                .execute()
            )
            if res and res.data:
                return res.data[0]
        except Exception:
            pass

    fallback_rows = storage_fallback.get_records("households", user["id"])
    if fallback_rows:
        return fallback_rows[-1]
    return {"user_id": user["id"], **DEFAULT_HOUSEHOLD}


def upsert_user_household(user: Dict[str, Any], updates: Dict[str, Any]) -> Dict[str, Any]:
    """Updates or creates the user's household profile."""
    allowed_fields = {
        "household_name",
        "household_type",
        "num_members",
        "state",
        "city",
        "electricity_provider",
        "consumer_number",
        "sanctioned_load_kw",
        "monthly_budget",
        "currency",
    }
    clean = {k: v for k, v in updates.items() if k in allowed_fields and v is not None}

    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            existing = (
                client.table("households")
                .select("id")
                .eq("user_id", user["id"])
                .limit(1)
                .execute()
            )
            if existing and existing.data:
                hid = existing.data[0]["id"]
                res = (
                    client.table("households")
                    .update(clean)
                    .eq("id", hid)
                    .eq("user_id", user["id"])
                    .execute()
                )
                if res and res.data:
                    return res.data[0]
            else:
                res = (
                    client.table("households")
                    .insert({"user_id": user["id"], **DEFAULT_HOUSEHOLD, **clean})
                    .execute()
                )
                if res and res.data:
                    return res.data[0]
        except Exception:
            pass

    # Demo / fallback persistence
    existing_rows = [
        r for r in storage_fallback.data.get("households", []) if r.get("user_id") == user["id"]
    ]
    if existing_rows:
        updated = storage_fallback.update_record("households", existing_rows[-1]["id"], clean)
        if updated:
            return updated
    return storage_fallback.insert_record("households", {"user_id": user["id"], **DEFAULT_HOUSEHOLD, **clean})


def fetch_user_bills(
    user: Dict[str, Any],
    ascending: bool = True,
    limit: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """Fetches electricity bills ordered chronologically (default) or newest-first."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            query = (
                client.table("electricity_bills")
                .select("*")
                .eq("user_id", user["id"])
                .order("bill_year", desc=not ascending)
                .order("bill_month", desc=not ascending)
            )
            if limit:
                query = query.limit(limit)
            res = query.execute()
            if res is not None and res.data is not None:
                return res.data
        except Exception:
            pass

    rows = list(storage_fallback.get_records("electricity_bills", user["id"]))
    rows.sort(
        key=lambda b: (int(b.get("bill_year", 2026)), int(b.get("bill_month", 1))),
        reverse=not ascending,
    )
    return rows[:limit] if limit else rows


def fetch_user_appliances(user: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Fetches registered appliances sorted by highest monthly kWh."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = (
                client.table("appliances")
                .select("*")
                .eq("user_id", user["id"])
                .order("estimated_monthly_kwh", desc=True)
                .execute()
            )
            if res is not None and res.data is not None:
                return res.data
        except Exception:
            pass

    rows = list(storage_fallback.get_records("appliances", user["id"]))
    rows.sort(key=lambda a: float(a.get("estimated_monthly_kwh", 0.0)), reverse=True)
    return rows


def fetch_user_anomalies(user: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Fetches recorded consumption anomalies."""
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = (
                client.table("consumption_anomalies")
                .select("*")
                .eq("user_id", user["id"])
                .order("created_at", desc=True)
                .execute()
            )
            if res is not None and res.data is not None:
                return res.data
        except Exception:
            pass

    return list(storage_fallback.get_records("consumption_anomalies", user["id"]))


def fetch_user_goals(user: Dict[str, Any]) -> Dict[str, Any]:
    """Fetches optimization goals from Supabase or cache."""
    user_id = user["id"]
    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            res = (
                client.table("optimization_goals")
                .select("*")
                .eq("user_id", user_id)
                .limit(1)
                .execute()
            )
            if res and res.data:
                return res.data[0]
        except Exception:
            pass

    return USER_GOALS_CACHE.get(
        user_id,
        {
            "user_id": user_id,
            "goals": ["reduce_bill", "reduce_kwh", "identify_high_consumers"],
            "target_reduction_percent": 15.0,
            "desired_monthly_budget": 2500.0,
            "protected_appliances": ["Refrigerator", "Medical Equipment"],
            "preference_priority": "minimum_cost",
            "comfort_priority_level": "balanced",
        },
    )


def save_user_goals(user: Dict[str, Any], record: Dict[str, Any]) -> Dict[str, Any]:
    """Persists optimization goals to Supabase (when available) and cache."""
    user_id = user["id"]
    USER_GOALS_CACHE[user_id] = record

    if not is_demo_user(user):
        try:
            client = get_supabase_client(user.get("token"))
            existing = (
                client.table("optimization_goals")
                .select("id")
                .eq("user_id", user_id)
                .limit(1)
                .execute()
            )
            if existing and existing.data:
                res = (
                    client.table("optimization_goals")
                    .update(record)
                    .eq("user_id", user_id)
                    .execute()
                )
                if res and res.data:
                    return res.data[0]
            else:
                res = client.table("optimization_goals").insert(record).execute()
                if res and res.data:
                    return res.data[0]
        except Exception:
            pass
    return record
