from typing import Any, Dict
from fastapi import Depends, FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.supabase_client import get_current_user
from app.schemas.simulator import ChatQueryRequest

# Import API Routers
from app.api.analytics import router as analytics_router
from app.api.appliances import router as appliances_router
from app.api.auth import router as auth_router
from app.api.bills import router as bills_router
from app.api.chat import _handle_chat_request, router as chat_router
from app.api.community import router as community_router
from app.api.datasets import router as datasets_router
from app.api.environmental import router as environmental_router
from app.api.forecasting import router as forecasting_router
from app.api.household import router as household_router
from app.api.optimization import router as optimization_router
from app.api.recommendations import router as recommendations_router
from app.api.reports import router as reports_router
from app.api.simulator import router as simulator_router
from app.services.ai_service import OpenAIService

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="VoltOptima: Full-Stack AI, ML & DSA Energy Management & APERC Tariff Optimization Platform",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_origin_regex=r"https://.*\.(netlify\.app|vercel\.app|onrender\.com)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register Sub-routers under /api/v1
api_prefix = settings.API_V1_STR
app.include_router(auth_router, prefix=api_prefix)
app.include_router(bills_router, prefix=api_prefix)
app.include_router(appliances_router, prefix=api_prefix)
app.include_router(datasets_router, prefix=api_prefix)
app.include_router(optimization_router, prefix=api_prefix)
app.include_router(reports_router, prefix=api_prefix)
app.include_router(analytics_router, prefix=api_prefix)
app.include_router(forecasting_router, prefix=api_prefix)
app.include_router(simulator_router, prefix=api_prefix)
app.include_router(recommendations_router, prefix=api_prefix)
app.include_router(chat_router, prefix=api_prefix)
app.include_router(community_router, prefix=api_prefix)
app.include_router(environmental_router, prefix=api_prefix)
app.include_router(household_router, prefix=api_prefix)


# Direct /api/chat endpoint required for conversational assistant integration
@app.post("/api/chat", response_model=Dict[str, Any], tags=["AI Energy Assistant"])
async def post_api_chat(
    payload: ChatQueryRequest,
    user: dict = Depends(get_current_user),
):
    return await _handle_chat_request(payload, user)


@app.get("/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "supabase_configured": bool(settings.SUPABASE_URL and settings.SUPABASE_ANON_KEY),
        "openai_configured": bool(OpenAIService.get_api_key()),
        "openai_model": OpenAIService.resolve_model(),
        "ml_dsa_engine_ready": True,
    }


@app.get("/", tags=["Root"])
async def root():
    return {
        "message": "Welcome to VoltOptima – AI Electricity Consumption Optimizer API",
        "version": settings.VERSION,
        "docs": "/docs",
        "health": "/health",
    }


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected internal server error occurred."},
    )
