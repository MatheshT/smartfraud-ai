"""Fraud analytics overview endpoints."""

from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.analytics import AnalyticsOverviewOut
from app.services.analytics_service import compute_analytics_overview

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/overview", response_model=AnalyticsOverviewOut)
def get_analytics_overview(
    merchant_id: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AnalyticsOverviewOut:
    """Compute portfolio and tenant analytics from persisted transactions and cases."""
    return compute_analytics_overview(
        db, actor=current_user, merchant_id=merchant_id, date_from=date_from, date_to=date_to
    )
