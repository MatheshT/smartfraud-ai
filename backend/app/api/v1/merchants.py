"""Merchant management and configurable risk rule endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import assert_merchant_access, get_current_user, require_roles
from app.db.models import Merchant, RiskAssessment, RiskRule, Transaction, User
from app.db.session import get_db
from app.schemas.merchant import (
    MerchantCreateRequest,
    MerchantOut,
    MerchantUpdateRequest,
    RiskRuleOut,
    RiskRuleUpdateRequest,
)
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/merchants", tags=["Merchants & Rules"])


def _merchant_counts(
    db: Session,
    merchant_ids: list[str],
) -> tuple[dict[str, int], dict[str, int]]:
    """Fetch total transaction and flagged counts per merchant in two grouped queries."""
    if not merchant_ids:
        return {}, {}
    tx_rows = db.execute(
        select(Transaction.merchant_id, func.count(Transaction.id))
        .where(Transaction.merchant_id.in_(merchant_ids))
        .group_by(Transaction.merchant_id)
    ).all()
    flag_rows = db.execute(
        select(RiskAssessment.merchant_id, func.count(RiskAssessment.id))
        .where(
            RiskAssessment.merchant_id.in_(merchant_ids),
            RiskAssessment.decision == "flag",
        )
        .group_by(RiskAssessment.merchant_id)
    ).all()
    return (
        {str(mid): int(cnt) for mid, cnt in tx_rows},
        {str(mid): int(cnt) for mid, cnt in flag_rows},
    )


def _serialize_merchant(
    merchant: Merchant,
    *,
    tx_counts: dict[str, int],
    flag_counts: dict[str, int],
) -> MerchantOut:
    return MerchantOut(
        id=merchant.id,
        name=merchant.name,
        category=merchant.category,
        risk_tier=merchant.risk_tier,
        status=merchant.status,
        country=merchant.country,
        created_at=merchant.created_at,
        transaction_count=tx_counts.get(merchant.id, 0),
        flagged_count=flag_counts.get(merchant.id, 0),
    )


@router.get("", response_model=list[MerchantOut])
def list_merchants(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MerchantOut]:
    """List merchants visible to caller (all for admin, single assigned tenant otherwise)."""
    stmt = select(Merchant).order_by(Merchant.created_at.asc())
    if current_user.merchant_id is not None:
        stmt = stmt.where(Merchant.id == current_user.merchant_id)
    elif current_user.role != "admin":
        return []

    merchants = list(db.execute(stmt).scalars().all())
    tx_counts, flag_counts = _merchant_counts(db, [m.id for m in merchants])
    return [
        _serialize_merchant(m, tx_counts=tx_counts, flag_counts=flag_counts)
        for m in merchants
    ]


@router.post("", response_model=MerchantOut, status_code=status.HTTP_201_CREATED)
def create_merchant(
    payload: MerchantCreateRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> MerchantOut:
    """Create a new merchant tenant (admin only)."""
    if db.get(Merchant, payload.id) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Merchant '{payload.id}' already exists.",
        )
    merchant = Merchant(**payload.model_dump())
    db.add(merchant)
    record_audit_event(
        db,
        action="merchant.created",
        resource_type="merchant",
        resource_id=merchant.id,
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        actor_role=current_user.role,
        merchant_id=merchant.id,
        outcome="success",
        details={"name": merchant.name, "risk_tier": merchant.risk_tier},
        commit=False,
    )
    db.commit()
    db.refresh(merchant)
    return MerchantOut(
        id=merchant.id,
        name=merchant.name,
        category=merchant.category,
        risk_tier=merchant.risk_tier,
        status=merchant.status,
        country=merchant.country,
        created_at=merchant.created_at,
        transaction_count=0,
        flagged_count=0,
    )


@router.patch("/{merchant_id}", response_model=MerchantOut)
def update_merchant(
    merchant_id: str,
    payload: MerchantUpdateRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> MerchantOut:
    """Update merchant risk tier or status (admin only)."""
    merchant = db.get(Merchant, merchant_id)
    if merchant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Merchant not found.")
    if payload.risk_tier is not None:
        merchant.risk_tier = payload.risk_tier
    if payload.status is not None:
        merchant.status = payload.status

    record_audit_event(
        db,
        action="merchant.updated",
        resource_type="merchant",
        resource_id=merchant.id,
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        actor_role=current_user.role,
        merchant_id=merchant.id,
        outcome="success",
        details=payload.model_dump(exclude_none=True),
        commit=False,
    )
    db.commit()
    db.refresh(merchant)
    tx_counts, flag_counts = _merchant_counts(db, [merchant.id])
    return _serialize_merchant(merchant, tx_counts=tx_counts, flag_counts=flag_counts)


@router.get("/rules", response_model=list[RiskRuleOut])
def list_risk_rules(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RiskRuleOut]:
    """List configurable deterministic risk rules."""
    rows = db.execute(select(RiskRule).order_by(RiskRule.id.asc())).scalars().all()
    return [RiskRuleOut.model_validate(r) for r in rows]


@router.patch("/rules/{rule_id}", response_model=RiskRuleOut)
def update_risk_rule(
    rule_id: str,
    payload: RiskRuleUpdateRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> RiskRuleOut:
    """Enable/disable or tune points on a deterministic risk rule (admin only)."""
    rule = db.get(RiskRule, rule_id)
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Risk rule not found.")
    if payload.enabled is not None:
        rule.enabled = payload.enabled
    if payload.points is not None:
        rule.points = payload.points

    record_audit_event(
        db,
        action="rule.updated",
        resource_type="risk_rule",
        resource_id=rule.id,
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        actor_role=current_user.role,
        outcome="success",
        details=payload.model_dump(exclude_none=True),
        commit=False,
    )
    db.commit()
    db.refresh(rule)
    return RiskRuleOut.model_validate(rule)


@router.get("/{merchant_id}", response_model=MerchantOut)
def get_merchant(
    merchant_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MerchantOut:
    """Fetch single merchant details subject to strict tenant boundary."""
    assert_merchant_access(current_user, merchant_id)
    merchant = db.get(Merchant, merchant_id)
    if merchant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Merchant not found.")
    tx_counts, flag_counts = _merchant_counts(db, [merchant.id])
    return _serialize_merchant(merchant, tx_counts=tx_counts, flag_counts=flag_counts)
