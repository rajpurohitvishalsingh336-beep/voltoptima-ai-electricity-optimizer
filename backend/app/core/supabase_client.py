from fastapi import HTTPException, Request, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from supabase import Client, create_client
from typing import Optional

from app.core.config import settings
from app.core.local_auth import TOKEN_PREFIX, verify_local_access_token

security = HTTPBearer(auto_error=False)

DEMO_USER_ID = "00000000-0000-0000-0000-000000000001"
DEMO_USER_EMAIL = "demo.consumer@electricity-ai.org"


def get_supabase_client(token: Optional[str] = None) -> Client:
    """
    Returns an initialized Supabase client using environment variables.
    If a valid 3-part user JWT is provided, headers are configured so PostgREST enforces Row-Level Security.
    """
    if not settings.SUPABASE_URL or not settings.SUPABASE_ANON_KEY:
        raise RuntimeError("Supabase environment variables are not configured.")
    client: Client = create_client(
        supabase_url=settings.SUPABASE_URL,
        supabase_key=settings.SUPABASE_ANON_KEY,
    )
    if token and token != "demo-token" and token.count(".") == 2:
        try:
            client.postgrest.auth(token)
        except Exception:
            pass
    return client


async def get_current_user_token(
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security),
) -> Optional[str]:
    """Returns Bearer token if present, or None for guest/demo access."""
    if not credentials or not credentials.credentials:
        return None
    return credentials.credentials


async def get_current_user(
    request: Request = None,
    credentials: Optional[HTTPAuthorizationCredentials] = Security(security),
) -> dict:
    """
    Resolves the authenticated user strictly via Supabase Auth JWT verification.
    Explicit demo mode (`demo-token` or anonymous when ALLOW_DEMO_MODE=True) resolves
    only to the isolated demo sandbox account—never allowing email/header spoofing.
    """
    token = credentials.credentials.strip() if credentials and credentials.credentials else None

    # 1. Verify HMAC-signed local User ID bearer tokens (`vlocal.<payload>.<sig>`)
    if token and token.startswith(TOKEN_PREFIX):
        local_user = verify_local_access_token(token)
        if not local_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired local User ID session token.",
            )
        return local_user

    # 2. Verify real 3-part Supabase JWT
    if token and token != "demo-token":
        if token.count(".") != 2:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication token format.",
            )
        client = get_supabase_client(token)
        try:
            user_response = client.auth.get_user(token)
            if user_response and user_response.user:
                email = user_response.user.email or "consumer@electricity-ai.org"
                return {
                    "id": user_response.user.id,
                    "user_id": (user_response.user.user_metadata or {}).get("user_id") or email,
                    "email": email,
                    "full_name": (user_response.user.user_metadata or {}).get("full_name")
                    or email.split("@")[0].capitalize(),
                    "token": token,
                    "is_demo": False,
                    "auth_provider": "supabase",
                }
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired authentication token.",
            )

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication failed.",
        )

    # 3. Controlled Demo Sandbox Access (when enabled)
    if settings.ALLOW_DEMO_MODE:
        return {
            "id": DEMO_USER_ID,
            "user_id": "DEMO-AP-001",
            "email": DEMO_USER_EMAIL,
            "full_name": "Demo Consumer",
            "token": "demo-token",
            "is_demo": True,
            "auth_provider": "demo",
        }

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required.",
    )
