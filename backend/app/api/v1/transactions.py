"""Transaction analysis and explorer endpoints."""

from datetime import datetime

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.config import get_settings
from app.core.rate_limit import client_ip_from_request, rate_limiter
from app.db.models import User
from app.db.session import get_db
from app.schemas.transaction import (
    BatchAnalyzeRequest,
    BatchAnalyzeResponse,
    PaginatedTransactionsOut,
    TransactionAnalyzeRequest,
    TransactionDetailOut,
)
from app.services.transaction_service import (
    analyze_and_store_transaction,
    analyze_batch_transactions,
    get_transaction_detail,
    list_transactions,
)

router = APIRouter(prefix="/transactions", tags=["Transactions"])


@router.post(
    "/analyze",
    response_model=TransactionDetailOut,
    status_code=status.HTTP_201_CREATED,
)
def analyze_transaction(
    payload: TransactionAnalyzeRequest,
    request: Request,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> TransactionDetailOut:
    """Analyze a synthetic or authorized sandbox transaction and persist its risk assessment."""
    settings = get_settings()
    rate_limiter.check(
        key=f"tx_analyze:{current_user.id}:{client_ip_from_request(request)}",
        limit=settings.rate_limit_api_per_minute,
    )
    return analyze_and_store_transaction(db, payload=payload, actor=current_user)


@router.post(
    "/batch",
    response_model=BatchAnalyzeResponse,
    status_code=status.HTTP_201_CREATED,
)
def analyze_transaction_batch(
    payload: BatchAnalyzeRequest,
    request: Request,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> BatchAnalyzeResponse:
    """Analyze up to 100 synthetic/sandbox transactions in batch."""
    settings = get_settings()
    rate_limiter.check(
        key=f"tx_batch:{current_user.id}:{client_ip_from_request(request)}",
        limit=max(20, settings.rate_limit_api_per_minute // 4),
    )
    results = analyze_batch_transactions(db, payload=payload, actor=current_user)
    return BatchAnalyzeResponse(processed_count=len(results), results=results)


@router.get("", response_model=PaginatedTransactionsOut)
def get_transactions(
    merchant_id: str | None = Query(default=None),
    risk_level: str | None = Query(default=None, pattern="^(low|medium|high|critical)$"),
    decision: str | None = Query(default=None, pattern="^(allow|review|flag)$"),
    payment_method: str | None = Query(
        default=None, pattern="^(upi|card_tokenized|netbanking|wallet)$"
    ),
    search: str | None = Query(default=None, max_length=120),
    is_synthetic: bool | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    sort_by: str = Query(
        default="event_timestamp",
        pattern="^(event_timestamp|created_at|amount|risk_score)$",
    ),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedTransactionsOut:
    """List analyzed transactions with filtering, sorting, pagination, and tenant isolation."""
    return list_transactions(
        db,
        actor=current_user,
        merchant_id=merchant_id,
        risk_level=risk_level,
        decision=decision,
        payment_method=payment_method,
        search=search,
        is_synthetic=is_synthetic,
        date_from=date_from,
        date_to=date_to,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/{tx_id}", response_model=TransactionDetailOut)
def get_transaction(
    tx_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TransactionDetailOut:
    """Get full details and explainability evidence for a single transaction."""
    return get_transaction_detail(db, tx_id=tx_id, actor=current_user)
