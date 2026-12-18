"""
Secure Local User ID Registration & Authentication Store for VoltOptima.
Provides salted PBKDF2-HMAC-SHA256 password hashing and HMAC-SHA256 signed bearer tokens
(`vlocal.<payload_b64>.<sig_b64>`) so users can register with a custom or auto-generated User ID
and sign in offline/locally without exposing unverified header tokens.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

BACKEND_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_USERS_FILE = BACKEND_ROOT / ".local_users.json"
DEFAULT_SECRET_FILE = BACKEND_ROOT / ".local_auth_secret"

USER_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$")
TOKEN_PREFIX = "vlocal."
TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 days
PBKDF2_ITERATIONS = 200_000


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _is_test_runtime() -> bool:
    return bool(os.getenv("PYTEST_CURRENT_TEST"))


def _get_signing_secret() -> bytes:
    env_secret = os.getenv("LOCAL_AUTH_SECRET", "").strip()
    if env_secret:
        return env_secret.encode("utf-8")

    if _is_test_runtime():
        return _TEST_SECRET

    if DEFAULT_SECRET_FILE.exists():
        raw = DEFAULT_SECRET_FILE.read_text(encoding="utf-8").strip()
        if raw:
            return raw.encode("utf-8")

    generated = secrets.token_urlsafe(48)
    DEFAULT_SECRET_FILE.write_text(generated, encoding="utf-8")
    return generated.encode("utf-8")


_TEST_SECRET = secrets.token_urlsafe(32).encode("utf-8")


def hash_password(password: str, salt_hex: Optional[str] = None) -> tuple[str, str]:
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return salt.hex(), digest.hex()


def verify_password(password: str, salt_hex: str, expected_hash_hex: str) -> bool:
    try:
        _, computed_hex = hash_password(password, salt_hex=salt_hex)
        return hmac.compare_digest(computed_hex, expected_hash_hex)
    except Exception:
        return False


def validate_user_id_format(user_id: str) -> tuple[bool, str]:
    clean = (user_id or "").strip()
    if not clean:
        return False, "User ID is required."
    if clean.lower() in {"demo", "demo-token", "admin", "root", "system"}:
        return False, "That reserved User ID cannot be used."
    if not USER_ID_PATTERN.match(clean):
        return (
            False,
            "User ID must be 3–32 characters, start with a letter or number, and use only letters, digits, '.', '_' or '-'.",
        )
    return True, "Valid User ID format."


class LocalAuthStore:
    def __init__(self, file_path: Optional[Path] = None):
        self.file_path = file_path or DEFAULT_USERS_FILE
        self._users: Dict[str, Dict[str, Any]] = {}
        self._loaded = False

    def _ensure_loaded(self) -> None:
        if self._loaded:
            return
        self._loaded = True
        if _is_test_runtime():
            return
        if self.file_path.exists():
            try:
                raw = json.loads(self.file_path.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    self._users = raw
            except Exception:
                self._users = {}

    def _persist(self) -> None:
        if _is_test_runtime():
            return
        self.file_path.write_text(json.dumps(self._users, indent=2), encoding="utf-8")

    def reset_for_tests(self) -> None:
        self._users = {}
        self._loaded = True

    def generate_unique_user_id(self, prefix: str = "VOLT-AP") -> str:
        self._ensure_loaded()
        for _ in range(25):
            candidate = f"{prefix}-{secrets.randbelow(9000) + 1000}"
            if self.find_by_user_id(candidate) is None:
                return candidate
        return f"{prefix}-{uuid.uuid4().hex[:6].upper()}"

    def find_by_user_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        self._ensure_loaded()
        target = (user_id or "").strip().lower()
        if not target:
            return None
        for record in self._users.values():
            if str(record.get("user_id", "")).lower() == target:
                return record
        return None

    def find_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        self._ensure_loaded()
        target = (email or "").strip().lower()
        if not target:
            return None
        for record in self._users.values():
            if str(record.get("email", "")).lower() == target:
                return record
        return None

    def find_by_identifier(self, identifier: str) -> Optional[Dict[str, Any]]:
        clean = (identifier or "").strip()
        if not clean:
            return None
        return self.find_by_user_id(clean) or self.find_by_email(clean)

    def get_by_internal_id(self, internal_id: str) -> Optional[Dict[str, Any]]:
        self._ensure_loaded()
        return self._users.get(internal_id)

    def is_user_id_available(self, user_id: str) -> tuple[bool, str]:
        ok, reason = validate_user_id_format(user_id)
        if not ok:
            return False, reason
        if self.find_by_user_id(user_id) is not None:
            return False, "This User ID is already registered."
        return True, "User ID is available."

    def create_user(
        self,
        *,
        full_name: str,
        password: str,
        user_id: Optional[str] = None,
        email: Optional[str] = None,
        household_type: str = "apartment",
        state: str = "Andhra Pradesh",
        city: str = "Vijayawada",
        electricity_provider: str = "APSPDCL",
        sanctioned_load_kw: float = 2.0,
        num_members: int = 4,
        monthly_budget: float = 2500.0,
        consumer_number: Optional[str] = None,
    ) -> Dict[str, Any]:
        self._ensure_loaded()

        clean_name = (full_name or "").strip()
        if len(clean_name) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        if not password or len(password) < 6:
            raise ValueError("Password must be at least 6 characters.")

        clean_uid = (user_id or "").strip()
        if not clean_uid:
            clean_uid = self.generate_unique_user_id()
        else:
            ok, msg = validate_user_id_format(clean_uid)
            if not ok:
                raise ValueError(msg)
            if self.find_by_user_id(clean_uid) is not None:
                raise ValueError(f"User ID '{clean_uid}' already exists. Please choose another or sign in.")

        clean_email = (email or "").strip().lower()
        if clean_email:
            if "@" not in clean_email or "." not in clean_email.split("@")[-1]:
                raise ValueError("Please enter a valid email address or leave email blank.")
            if self.find_by_email(clean_email) is not None:
                raise ValueError(f"Email '{clean_email}' is already registered.")

        internal_id = str(uuid.uuid4())
        salt_hex, pwd_hash_hex = hash_password(password)
        record: Dict[str, Any] = {
            "id": internal_id,
            "user_id": clean_uid,
            "email": clean_email,
            "full_name": clean_name,
            "password_salt": salt_hex,
            "password_hash": pwd_hash_hex,
            "household_type": household_type or "apartment",
            "state": state or "Andhra Pradesh",
            "city": city or "Vijayawada",
            "electricity_provider": electricity_provider or "APSPDCL",
            "sanctioned_load_kw": float(sanctioned_load_kw or 2.0),
            "num_members": int(num_members or 4),
            "monthly_budget": float(monthly_budget or 2500.0),
            "consumer_number": (consumer_number or "").strip() or None,
            "created_at": int(time.time()),
        }
        self._users[internal_id] = record
        self._persist()
        return self.public_user(record)

    def authenticate(self, identifier: str, password: str) -> Optional[Dict[str, Any]]:
        record = self.find_by_identifier(identifier)
        if not record:
            return None
        if not verify_password(password, record["password_salt"], record["password_hash"]):
            return None
        return self.public_user(record)

    @staticmethod
    def public_user(record: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "id": record["id"],
            "user_id": record["user_id"],
            "email": record.get("email") or "",
            "full_name": record["full_name"],
            "household_type": record.get("household_type", "apartment"),
            "state": record.get("state", "Andhra Pradesh"),
            "city": record.get("city", "Vijayawada"),
            "electricity_provider": record.get("electricity_provider", "APSPDCL"),
            "sanctioned_load_kw": float(record.get("sanctioned_load_kw", 2.0)),
            "num_members": int(record.get("num_members", 4)),
            "monthly_budget": float(record.get("monthly_budget", 2500.0)),
        }


local_auth_store = LocalAuthStore()


def issue_local_access_token(user: Dict[str, Any]) -> str:
    now = int(time.time())
    payload = {
        "sub": user["id"],
        "uid": user["user_id"],
        "email": user.get("email") or "",
        "name": user["full_name"],
        "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(_get_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{TOKEN_PREFIX}{payload_b64}.{_b64url_encode(sig)}"


def verify_local_access_token(token: str) -> Optional[Dict[str, Any]]:
    if not token or not token.startswith(TOKEN_PREFIX):
        return None
    body = token[len(TOKEN_PREFIX) :]
    parts = body.split(".")
    if len(parts) != 2:
        return None
    payload_b64, sig_b64 = parts
    try:
        expected_sig = hmac.new(_get_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception:
        return None

    if int(payload.get("exp", 0)) < int(time.time()):
        return None

    internal_id = payload.get("sub")
    if not internal_id:
        return None

    # Prefer up-to-date store metadata when loaded; fall back to signed claims cleanly
    stored = local_auth_store.get_by_internal_id(internal_id)
    if stored:
        pub = local_auth_store.public_user(stored)
        return {
            "id": pub["id"],
            "user_id": pub["user_id"],
            "email": pub["email"],
            "full_name": pub["full_name"],
            "token": token,
            "is_demo": False,
            "auth_provider": "local",
        }

    return {
        "id": internal_id,
        "user_id": payload.get("uid", internal_id),
        "email": payload.get("email", ""),
        "full_name": payload.get("name", "Consumer"),
        "token": token,
        "is_demo": False,
        "auth_provider": "local",
    }
