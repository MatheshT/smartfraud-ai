"""Versioned API v1 router registry."""

from fastapi import APIRouter

from app.api.v1 import (
    ai,
    alerts,
    analytics,
    audit,
    auth,
    cases,
    demo,
    health,
    merchants,
    models,
    transactions,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(merchants.router)
api_router.include_router(transactions.router)
api_router.include_router(alerts.router)
api_router.include_router(cases.router)
api_router.include_router(analytics.router)
api_router.include_router(models.router)
api_router.include_router(audit.router)
api_router.include_router(ai.router)
api_router.include_router(demo.router)
