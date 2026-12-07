"""Health and readiness check endpoints."""

from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db
from app.services.ml_inference import get_ml_runtime

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict[str, Any]:
    """Verify service liveness and primary database connectivity."""
    settings = get_settings()
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.app_env,
        "model_version": settings.active_model_version,
        "ai_provider_mode": settings.ai_provider if settings.gemini_api_key else "fallback",
        "timestamp": datetime.now(UTC).isoformat(),
    }


@router.get("/ready")
def readiness_check(db: Session = Depends(get_db)) -> JSONResponse:
    """Verify database, active ML bundle, and optional Redis readiness."""
    settings = get_settings()
    checks: dict[str, dict[str, Any]] = {}
    ready = True

    try:
        db.execute(text("SELECT 1"))
        checks["database"] = {"status": "ok"}
    except Exception as exc:
        ready = False
        checks["database"] = {"status": "error", "error_type": type(exc).__name__}

    try:
        runtime = get_ml_runtime(settings.active_model_version)
        checks["ml_model"] = {
            "status": "ok",
            "version": runtime.version,
        }
    except Exception as exc:
        ready = False
        checks["ml_model"] = {"status": "error", "error_type": type(exc).__name__}

    if settings.redis_url:
        try:
            import redis  # type: ignore[import-untyped]

            client = redis.from_url(
                settings.redis_url,
                socket_connect_timeout=1.0,
                socket_timeout=1.0,
            )
            client.ping()
            checks["redis"] = {"status": "ok"}
        except Exception as exc:
            ready = False
            checks["redis"] = {"status": "error", "error_type": type(exc).__name__}
    else:
        checks["redis"] = {"status": "not_configured"}

    payload: dict[str, Any] = {
        "status": "ready" if ready else "degraded",
        "service": settings.app_name,
        "environment": settings.app_env,
        "model_version": settings.active_model_version,
        "ai_provider_mode": settings.ai_provider if settings.gemini_api_key else "fallback",
        "checks": checks,
        "timestamp": datetime.now(UTC).isoformat(),
    }
    http_status = status.HTTP_200_OK if ready else status.HTTP_503_SERVICE_UNAVAILABLE
    return JSONResponse(status_code=http_status, content=payload)
