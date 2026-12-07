"""FastAPI application entry point with security middleware and lifecycle hooks."""

import logging
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import Response

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging, request_id_ctx
from app.db.base import Base
from app.db.seed import seed_reference_data
from app.db.session import SessionLocal, engine
from app.services.ml_inference import get_ml_runtime

logger = logging.getLogger("smartfraud.http")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize schema (local SQLite), seed demo data, and warm ML artifacts."""
    settings = get_settings()
    configure_logging(settings.log_level)
    if settings.database_url.startswith("sqlite"):
        Base.metadata.create_all(bind=engine)
    if settings.demo_seed_on_startup:
        with SessionLocal() as db:
            seed_reference_data(db)
    try:
        runtime = get_ml_runtime(settings.active_model_version)
        logger.info(
            "ml_runtime_warmed",
            extra={"extra_fields": {"model_version": runtime.version}},
        )
    except Exception as exc:
        logger.warning(
            "ml_runtime_warmup_failed",
            extra={"extra_fields": {"error_type": type(exc).__name__}},
        )
    yield


def create_app() -> FastAPI:
    """Construct configured FastAPI application."""
    settings = get_settings()
    application = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=(
            "SmartFraud AI — Defensive Payment Risk & Fraud Investigation Platform. "
            "Evaluates synthetic or authorized sandbox payment events only."
        ),
        openapi_url=f"{settings.api_v1_prefix}/openapi.json",
        docs_url=f"{settings.api_v1_prefix}/docs",
        redoc_url=f"{settings.api_v1_prefix}/redoc",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID", "Idempotency-Key"],
        expose_headers=["X-Request-ID", "X-Process-Time-Ms"],
    )

    health_paths = {f"{settings.api_v1_prefix}/health", f"{settings.api_v1_prefix}/ready"}

    @application.middleware("http")
    async def security_and_request_id_middleware(request: Request, call_next) -> Response:
        req_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        token = request_id_ctx.set(req_id)
        start = time.perf_counter()
        status_code = 500
        try:
            response = await call_next(request)
            status_code = response.status_code
        finally:
            duration_ms = round((time.perf_counter() - start) * 1000.0, 2)
            log_level = (
                logging.DEBUG
                if request.url.path in health_paths and status_code < 400
                else logging.INFO
            )
            logger.log(
                log_level,
                "http_request",
                extra={
                    "extra_fields": {
                        "method": request.method,
                        "path": request.url.path,
                        "status_code": status_code,
                        "duration_ms": duration_ms,
                    }
                },
            )
            request_id_ctx.reset(token)

        response.headers["X-Request-ID"] = req_id
        response.headers["X-Process-Time-Ms"] = f"{duration_ms:.2f}"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; frame-ancestors 'none'; base-uri 'self'"
        )
        if request.url.path.startswith(f"{settings.api_v1_prefix}/auth"):
            response.headers["Cache-Control"] = "no-store"
        return response

    register_exception_handlers(application)
    application.include_router(api_router, prefix=settings.api_v1_prefix)
    return application


app = create_app()
