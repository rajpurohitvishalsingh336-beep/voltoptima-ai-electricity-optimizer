from pydantic_settings import BaseSettings
from typing import Optional
import os

class Settings(BaseSettings):
    PROJECT_NAME: str = "VoltOptima - AI Electricity Consumption Optimizer"
    VERSION: str = "1.1.0"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"
    
    # Supabase Configuration (supply via backend/.env or deployment env vars)
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_PUBLISHABLE_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: Optional[str] = None
    SUPABASE_STORAGE_BUCKET: str = "electricity-bills"
    
    # AI Assistant & OpenAI Responses API
    OPENAI_API_KEY: Optional[str] = os.getenv("OPENAI_API_KEY", None)
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_TIMEOUT_SECONDS: float = 20.0
    OPENAI_MAX_OUTPUT_TOKENS: int = 900

    # Security & Upload Guardrails
    ALLOW_DEMO_MODE: bool = True
    MAX_UPLOAD_SIZE_MB: int = 10
    
    # Environmental Standards (CEA India CO2 baseline kg/kWh)
    DEFAULT_GRID_EMISSION_FACTOR: float = 0.8200
    TREE_CO2_ABSORPTION_KG_YEAR: float = 21.77

    # CORS
    BACKEND_CORS_ORIGINS: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "https://ai-electricity-optimizer.vercel.app"
    ]

    model_config = {
        "case_sensitive": True,
        "env_file": ".env",
        "extra": "ignore"
    }

settings = Settings()
