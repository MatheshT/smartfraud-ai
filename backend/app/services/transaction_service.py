"""Transaction ingestion, risk evaluation orchestration, and automatic alert generation."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import assert_merchant_access, resolve_merchant_scope
from app.db.models import Alert, Merchant, RiskAssessment, Transaction, User
from app.schemas.transaction import (
    BatchAnalyzeRequest,
    FeatureContributionOut,
    PaginatedTransactionsOut,
    RiskAssessmentOut,
    RuleMatchOut,
    TransactionAnalyzeRequest,
    TransactionDetailOut,
    TransactionSummaryOut,
)
from app.services.audit_service import record_audit_event
from app.services.risk_engine import evaluate_transaction_risk


def _serialize_assessment(assessment: RiskAssessment) -> RiskAssessmentOut:
    return RiskAssessmentOut(
        id=assessment.id,
        risk_score=assessment.risk_score,
        risk_level=assessment.risk_level,
        decision=assessment.decision,
        anomaly_score=assessment.anomaly_score,
        fraud_probability=assessment.fraud_probability,
        rule_score=assessment.rule_score,
        model_version=assessment.model_version,
        rule_matches=[RuleMatchOut(**m) for m in (assessment.rule_matches_json or [])],
        feature_contributions=[
            FeatureContributionOut(**c) for c in (assessment.feature_contributions_json or [])
        ],
        scoring_latency_ms=assessment.scoring_latency_ms,
        created_at=assessment.created_at,
    )


def analyze_and_store_transaction(
    db: Session,
    *,
    payload: TransactionAnalyzeRequest,
    actor: User,
    commit: bool = True,
) -> TransactionDetailOut:
    """Validate merchant ownership, score transaction, store assessment + alert, and audit."""
    assert_merchant_access(actor, payload.merchant_id)

    merchant = db.get(Merchant, payload.merchant_id)
    if merchant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Merchant '{payload.merchant_id}' not found.",
        )

    event_dict = payload.model_dump()
    event_ts = payload.event_timestamp
    if event_ts.tzinfo is None:
        event_ts = event_ts.replace(tzinfo=UTC)
    event_dict["event_timestamp"] = event_ts

    risk_result = evaluate_transaction_risk(event_dict, db=db)

    tx_id = f"tx_{uuid.uuid4().hex[:16]}"
    tx = Transaction(
        id=tx_id,
        external_tx_id=payload.external_tx_id,
        merchant_id=payload.merchant_id,
        amount=payload.amount,
        currency=payload.currency,
        event_timestamp=event_ts,
        payment_method_category=payload.payment_method_category,
        merchant_category=payload.merchant_category,
        is_international=payload.is_international,
        device_id_hash=payload.device_id_hash,
        device_trust_score=payload.device_trust_score,
        device_is_new=payload.device_is_new,
        ip_risk_score=payload.ip_risk_score,
        geo_distance_km=payload.geo_distance_km,
        geo_velocity_kmh=payload.geo_velocity_kmh,
        tx_count_1h=payload.tx_count_1h,
        tx_count_24h=payload.tx_count_24h,
        amount_sum_24h=payload.amount_sum_24h,
        avg_amount_30d=payload.avg_amount_30d,
        account_age_days=payload.account_age_days,
        failed_attempts_1h=payload.failed_attempts_1h,
        sanitized_note=payload.sanitized_note,
        is_synthetic=payload.is_synthetic,
        scenario_tag=payload.scenario_tag,
    )
    db.add(tx)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Transaction external_tx_id '{payload.external_tx_id}' already exists "
                f"for merchant '{payload.merchant_id}'."
            ),
        ) from exc

    assessment = RiskAssessment(
        id=f"ra_{uuid.uuid4().hex[:16]}",
        transaction_id=tx.id,
        merchant_id=tx.merchant_id,
        risk_score=risk_result["risk_score"],
        risk_level=risk_result["risk_level"],
        decision=risk_result["decision"],
        anomaly_score=risk_result["anomaly_score"],
        fraud_probability=risk_result["fraud_probability"],
        rule_score=risk_result["rule_score"],
        model_version=risk_result["model_version"],
        rule_matches_json=risk_result["rule_matches"],
        feature_contributions_json=risk_result["feature_contributions"],
        scoring_latency_ms=risk_result["scoring_latency_ms"],
    )
    db.add(assessment)

    alert_id: str | None = None
    if risk_result["decision"] in ("review", "flag"):
        alert_id = f"alt_{uuid.uuid4().hex[:16]}"
        top_rules = ", ".join(m["rule_name"] for m in risk_result["rule_matches"][:2])
        summary_text = (
            f"[{risk_result['risk_level'].upper()}] Advisory {risk_result['decision'].upper()} "
            f"(score {risk_result['risk_score']}/100)"
        )
        if top_rules:
            summary_text = f"{summary_text}: {top_rules}"
        db.add(
            Alert(
                id=alert_id,
                transaction_id=tx.id,
                merchant_id=tx.merchant_id,
                risk_score=risk_result["risk_score"],
                risk_level=risk_result["risk_level"],
                decision=risk_result["decision"],
                status="open",
                summary=summary_text[:255],
                is_synthetic=tx.is_synthetic,
            )
        )

    record_audit_event(
        db,
        action="transaction.analyzed",
        resource_type="transaction",
        resource_id=tx.id,
        actor_user_id=actor.id,
        actor_email=actor.email,
        actor_role=actor.role,
        merchant_id=tx.merchant_id,
        outcome="success",
        details={
            "external_tx_id": tx.external_tx_id,
            "risk_score": assessment.risk_score,
            "decision": assessment.decision,
            "model_version": assessment.model_version,
            "is_synthetic": tx.is_synthetic,
        },
        commit=False,
    )

    if commit:
        db.commit()
        db.refresh(tx)
        db.refresh(assessment)
    else:
        db.flush()

    return TransactionDetailOut(
        id=tx.id,
        external_tx_id=tx.external_tx_id,
        merchant_id=tx.merchant_id,
        amount=tx.amount,
        currency=tx.currency,
        event_timestamp=tx.event_timestamp,
        payment_method_category=tx.payment_method_category,
        merchant_category=tx.merchant_category,
        is_international=tx.is_international,
        device_id_hash=tx.device_id_hash,
        device_trust_score=tx.device_trust_score,
        device_is_new=tx.device_is_new,
        ip_risk_score=tx.ip_risk_score,
        geo_distance_km=tx.geo_distance_km,
        geo_velocity_kmh=tx.geo_velocity_kmh,
        tx_count_1h=tx.tx_count_1h,
        tx_count_24h=tx.tx_count_24h,
        amount_sum_24h=tx.amount_sum_24h,
        avg_amount_30d=tx.avg_amount_30d,
        account_age_days=tx.account_age_days,
        failed_attempts_1h=tx.failed_attempts_1h,
        sanitized_note=tx.sanitized_note,
        is_synthetic=tx.is_synthetic,
        scenario_tag=tx.scenario_tag,
        created_at=tx.created_at,
        assessment=_serialize_assessment(assessment),
        alert_id=alert_id,
    )


def analyze_batch_transactions(
    db: Session,
    *,
    payload: BatchAnalyzeRequest,
    actor: User,
) -> list[dict[str, Any]]:
    """Score a batch of transactions sequentially while enforcing tenant access."""
    results: list[dict[str, Any]] = []
    for item in payload.transactions:
        detail = analyze_and_store_transaction(db, payload=item, actor=actor, commit=True)
        results.append(
            {
                "transaction_id": detail.id,
                "external_tx_id": detail.external_tx_id,
                "merchant_id": detail.merchant_id,
                "risk_score": detail.assessment.risk_score,
                "risk_level": detail.assessment.risk_level,
                "decision": detail.assessment.decision,
                "alert_id": detail.alert_id,
                "is_synthetic": detail.is_synthetic,
            }
        )
    return results


def _extract_primary_reason(ra: RiskAssessment) -> str:
    rules = ra.rule_matches_json or []
    if rules:
        return str(rules[0].get("rule_name", "Rule trigger"))
    contribs = ra.feature_contributions_json or []
    for item in contribs:
        if item.get("direction") == "increases_risk":
            return f"{item.get('label', item.get('feature', 'ML signal'))} elevated"
    if ra.decision == "allow":
        return "Within baseline behavior"
    return f"Combined {ra.risk_level} risk profile"


def list_transactions(
    db: Session,
    *,
    actor: User,
    merchant_id: str | None = None,
    risk_level: str | None = None,
    decision: str | None = None,
    payment_method: str | None = None,
    search: str | None = None,
    is_synthetic: bool | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    sort_by: str = "event_timestamp",
    sort_order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> PaginatedTransactionsOut:
    """List transactions strictly scoped to the caller's tenant."""
    scoped_merchant = resolve_merchant_scope(actor, merchant_id)

    base_stmt = (
        select(Transaction, RiskAssessment)
        .join(RiskAssessment, RiskAssessment.transaction_id == Transaction.id)
    )
    count_stmt = (
        select(func.count(Transaction.id))
        .join(RiskAssessment, RiskAssessment.transaction_id == Transaction.id)
    )

    filters = []
    if scoped_merchant is not None:
        filters.append(Transaction.merchant_id == scoped_merchant)
    if risk_level:
        filters.append(RiskAssessment.risk_level == risk_level)
    if decision:
        filters.append(RiskAssessment.decision == decision)
    if payment_method:
        filters.append(Transaction.payment_method_category == payment_method)
    if is_synthetic is not None:
        filters.append(Transaction.is_synthetic.is_(is_synthetic))
    if search:
        term = f"%{search.strip()}%"
        filters.append(
            Transaction.external_tx_id.ilike(term) | Transaction.id.ilike(term)
        )
    if date_from is not None:
        filters.append(Transaction.event_timestamp >= date_from)
    if date_to is not None:
        filters.append(Transaction.event_timestamp <= date_to)

    for cond in filters:
        base_stmt = base_stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    sort_col_map = {
        "event_timestamp": Transaction.event_timestamp,
        "created_at": Transaction.created_at,
        "amount": Transaction.amount,
        "risk_score": RiskAssessment.risk_score,
    }
    sort_col = sort_col_map.get(sort_by, Transaction.event_timestamp)
    order_expr = desc(sort_col) if sort_order.lower() == "desc" else asc(sort_col)

    total = int(db.execute(count_stmt).scalar_one())
    rows = db.execute(
        base_stmt.order_by(order_expr).offset((page - 1) * page_size).limit(page_size)
    ).all()

    items = [
        TransactionSummaryOut(
            id=tx.id,
            external_tx_id=tx.external_tx_id,
            merchant_id=tx.merchant_id,
            amount=tx.amount,
            currency=tx.currency,
            event_timestamp=tx.event_timestamp,
            payment_method_category=tx.payment_method_category,
            merchant_category=tx.merchant_category,
            is_international=tx.is_international,
            is_synthetic=tx.is_synthetic,
            scenario_tag=tx.scenario_tag,
            created_at=tx.created_at,
            risk_score=ra.risk_score,
            risk_level=ra.risk_level,
            decision=ra.decision,
            anomaly_score=ra.anomaly_score,
            fraud_probability=ra.fraud_probability,
            model_version=ra.model_version,
            primary_reason=_extract_primary_reason(ra),
        )
        for tx, ra in rows
    ]
    return PaginatedTransactionsOut(items=items, total=total, page=page, page_size=page_size)


def get_transaction_detail(db: Session, *, tx_id: str, actor: User) -> TransactionDetailOut:
    """Retrieve single transaction detail with strict tenant ownership check."""
    tx = db.get(Transaction, tx_id)
    if tx is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found.",
        )
    assert_merchant_access(actor, tx.merchant_id)
    if tx.assessment is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Risk assessment missing for transaction.",
        )

    return TransactionDetailOut(
        id=tx.id,
        external_tx_id=tx.external_tx_id,
        merchant_id=tx.merchant_id,
        amount=tx.amount,
        currency=tx.currency,
        event_timestamp=tx.event_timestamp,
        payment_method_category=tx.payment_method_category,
        merchant_category=tx.merchant_category,
        is_international=tx.is_international,
        device_id_hash=tx.device_id_hash,
        device_trust_score=tx.device_trust_score,
        device_is_new=tx.device_is_new,
        ip_risk_score=tx.ip_risk_score,
        geo_distance_km=tx.geo_distance_km,
        geo_velocity_kmh=tx.geo_velocity_kmh,
        tx_count_1h=tx.tx_count_1h,
        tx_count_24h=tx.tx_count_24h,
        amount_sum_24h=tx.amount_sum_24h,
        avg_amount_30d=tx.avg_amount_30d,
        account_age_days=tx.account_age_days,
        failed_attempts_1h=tx.failed_attempts_1h,
        sanitized_note=tx.sanitized_note,
        is_synthetic=tx.is_synthetic,
        scenario_tag=tx.scenario_tag,
        created_at=tx.created_at,
        assessment=_serialize_assessment(tx.assessment),
        alert_id=tx.alert.id if tx.alert else None,
    )
