"""Authenticated synthetic demo simulation, replay, and reset endpoints."""

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.config import get_settings
from app.core.rate_limit import client_ip_from_request, rate_limiter
from app.db.models import User
from app.db.session import get_db
from app.schemas.demo import (
    DemoBatchOut,
    DemoGenerateRequest,
    DemoReplayRequest,
    DemoResetOut,
    DemoResetRequest,
)
from app.services.demo_simulator import (
    generate_demo_events,
    replay_curated_demo_stream,
    reset_synthetic_demo_data,
)

router = APIRouter(prefix="/demo", tags=["Synthetic Demo Mode"])


def _check_demo_rate_limit(request: Request, user: User) -> None:
    settings = get_settings()
    rate_limiter.check(
        key=f"demo:{user.id}:{client_ip_from_request(request)}",
        limit=max(30, settings.rate_limit_api_per_minute // 2),
    )


@router.post("/generate", response_model=DemoBatchOut)
def demo_generate(
    payload: DemoGenerateRequest,
    request: Request,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> DemoBatchOut:
    """Generate and score realistic synthetic normal and suspicious transactions."""
    _check_demo_rate_limit(request, current_user)
    return generate_demo_events(
        db,
        actor=current_user,
        merchant_id=payload.merchant_id,
        count=payload.count,
        scenario_mix=payload.scenario_mix,
    )


@router.post("/replay", response_model=DemoBatchOut)
def demo_replay(
    payload: DemoReplayRequest,
    request: Request,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> DemoBatchOut:
    """Replay a 6-event curated attack and benign payment timeline."""
    _check_demo_rate_limit(request, current_user)
    return replay_curated_demo_stream(
        db,
        actor=current_user,
        merchant_id=payload.merchant_id,
    )


@router.post("/reset", response_model=DemoResetOut)
def demo_reset(
    payload: DemoResetRequest,
    request: Request,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> DemoResetOut:
    """Reset synthetic demo transactions/alerts/cases in tenant scope while preserving audit trail."""
    _check_demo_rate_limit(request, current_user)
    return reset_synthetic_demo_data(
        db,
        actor=current_user,
        merchant_id=payload.merchant_id,
    )
