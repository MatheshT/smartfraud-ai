"""Model management, held-out evaluation report, and drift monitoring endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.models import User
from app.db.session import get_db
from app.schemas.model_mgmt import ModelMetricsOut
from app.services.model_service import get_model_metrics_and_drift

router = APIRouter(prefix="/models", tags=["Model Management"])


@router.get("/metrics", response_model=ModelMetricsOut)
def get_models_metrics(
    merchant_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ModelMetricsOut:
    """Return active model version, held-out test metrics, and live PSI drift."""
    return get_model_metrics_and_drift(db, actor=current_user, merchant_id=merchant_id)
