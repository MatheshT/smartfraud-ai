"""Risk alert endpoints with tenant isolation and audit logging."""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.api.deps import assert_merchant_access, get_current_user, require_roles, resolve_merchant_scope
from app.db.models import Alert, Transaction, User
from app.db.session import get_db
from app.schemas.alert import AlertOut, AlertUpdateRequest, PaginatedAlertsOut
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/alerts", tags=["Alerts"])


@router.get("", response_model=PaginatedAlertsOut)
def list_alerts(
    merchant_id: str | None = Query(default=None),
    status_filter: str | None = Query(
        default=None, alias="status", pattern="^(open|acknowledged|case_created|dismissed)$"
    ),
    risk_level: str | None = Query(default=None, pattern="^(low|medium|high|critical)$"),
    search: str | None = Query(default=None, max_length=120),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedAlertsOut:
    """List alerts strictly scoped to caller's tenant."""
    scoped_merchant = resolve_merchant_scope(current_user, merchant_id)

    stmt = select(Alert, Transaction).join(Transaction, Transaction.id == Alert.transaction_id)
    count_stmt = (
        select(func.count(Alert.id)).join(Transaction, Transaction.id == Alert.transaction_id)
    )

    if scoped_merchant is not None:
        stmt = stmt.where(Alert.merchant_id == scoped_merchant)
        count_stmt = count_stmt.where(Alert.merchant_id == scoped_merchant)
    if status_filter:
        stmt = stmt.where(Alert.status == status_filter)
        count_stmt = count_stmt.where(Alert.status == status_filter)
    if risk_level:
        stmt = stmt.where(Alert.risk_level == risk_level)
        count_stmt = count_stmt.where(Alert.risk_level == risk_level)
    if search:
        term = f"%{search.strip()}%"
        cond = (
            Alert.summary.ilike(term)
            | Transaction.external_tx_id.ilike(term)
            | Alert.id.ilike(term)
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if date_from is not None:
        stmt = stmt.where(Alert.created_at >= date_from)
        count_stmt = count_stmt.where(Alert.created_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(Alert.created_at <= date_to)
        count_stmt = count_stmt.where(Alert.created_at <= date_to)

    total = int(db.execute(count_stmt).scalar_one())
    rows = db.execute(
        stmt.order_by(desc(Alert.created_at)).offset((page - 1) * page_size).limit(page_size)
    ).all()

    items = [
        AlertOut(
            id=alert.id,
            transaction_id=alert.transaction_id,
            external_tx_id=tx.external_tx_id,
            merchant_id=alert.merchant_id,
            amount=tx.amount,
            currency=tx.currency,
            risk_score=alert.risk_score,
            risk_level=alert.risk_level,
            decision=alert.decision,
            status=alert.status,
            summary=alert.summary,
            is_synthetic=alert.is_synthetic,
            created_at=alert.created_at,
            updated_at=alert.updated_at,
        )
        for alert, tx in rows
    ]
    return PaginatedAlertsOut(items=items, total=total, page=page, page_size=page_size)


@router.patch("/{alert_id}", response_model=AlertOut)
def update_alert_status(
    alert_id: str,
    payload: AlertUpdateRequest,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> AlertOut:
    """Update alert status (acknowledge/dismiss/case_created) within caller tenant."""
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found.")
    assert_merchant_access(current_user, alert.merchant_id)

    prev_status = alert.status
    alert.status = payload.status
    record_audit_event(
        db,
        action="alert.updated",
        resource_type="alert",
        resource_id=alert.id,
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        actor_role=current_user.role,
        merchant_id=alert.merchant_id,
        outcome="success",
        details={"prev_status": prev_status, "new_status": payload.status},
        commit=False,
    )
    db.commit()
    db.refresh(alert)
    tx = db.get(Transaction, alert.transaction_id)
    return AlertOut(
        id=alert.id,
        transaction_id=alert.transaction_id,
        external_tx_id=tx.external_tx_id if tx else None,
        merchant_id=alert.merchant_id,
        amount=tx.amount if tx else None,
        currency=tx.currency if tx else None,
        risk_score=alert.risk_score,
        risk_level=alert.risk_level,
        decision=alert.decision,
        status=alert.status,
        summary=alert.summary,
        is_synthetic=alert.is_synthetic,
        created_at=alert.created_at,
        updated_at=alert.updated_at,
    )
