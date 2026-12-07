"""Synthetic transaction generator, curated replay stream, and safe demo reset."""

from __future__ import annotations

import random
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.api.deps import resolve_merchant_scope
from app.db.models import Alert, Case, CaseNote, Merchant, RiskAssessment, Transaction, User
from app.schemas.demo import DemoBatchOut, DemoResetOut
from app.schemas.transaction import TransactionAnalyzeRequest, TransactionDetailOut
from app.services.audit_service import record_audit_event
from app.services.transaction_service import analyze_and_store_transaction

SCENARIO_ORDER = [
    "normal",
    "normal",
    "legit_high_value_travel",
    "fraud_velocity_burst",
    "fraud_ato_new_device",
    "fraud_geo_impossible",
    "fraud_young_cashout",
    "normal",
]


def _build_synthetic_payload(
    *,
    merchant: Merchant,
    scenario: str,
    timestamp: datetime,
    rng: random.Random,
) -> TransactionAnalyzeRequest:
    uid = uuid.uuid4().hex[:8]
    dev_id = f"syn_dev_{rng.randint(1000, 9999)}"

    if scenario == "normal":
        return TransactionAnalyzeRequest(
            external_tx_id=f"SYN-NORM-{uid}",
            merchant_id=merchant.id,
            amount=round(rng.uniform(450.0, 4200.0), 2),
            currency="INR",
            event_timestamp=timestamp,
            payment_method_category=rng.choice(["upi", "card_tokenized", "wallet"]),  # type: ignore[arg-type]
            merchant_category=merchant.category,  # type: ignore[arg-type]
            is_international=False,
            device_id_hash=dev_id,
            device_trust_score=round(rng.uniform(0.80, 0.98), 2),
            device_is_new=False,
            ip_risk_score=round(rng.uniform(0.02, 0.16), 2),
            geo_distance_km=round(rng.uniform(1.0, 22.0), 1),
            geo_velocity_kmh=round(rng.uniform(2.0, 28.0), 1),
            tx_count_1h=1,
            tx_count_24h=rng.randint(1, 3),
            amount_sum_24h=round(rng.uniform(500.0, 6000.0), 2),
            avg_amount_30d=2200.0,
            account_age_days=rng.randint(120, 750),
            failed_attempts_1h=0,
            sanitized_note="Synthetic routine checkout scenario",
            is_synthetic=True,
            scenario_tag="demo_normal",
        )

    if scenario == "legit_high_value_travel":
        return TransactionAnalyzeRequest(
            external_tx_id=f"SYN-TRVL-{uid}",
            merchant_id=merchant.id,
            amount=round(rng.uniform(22000.0, 42000.0), 2),
            currency="INR",
            event_timestamp=timestamp,
            payment_method_category="card_tokenized",
            merchant_category="travel_booking",
            is_international=False,
            device_id_hash=dev_id,
            device_trust_score=0.89,
            device_is_new=False,
            ip_risk_score=0.14,
            geo_distance_km=280.0,
            geo_velocity_kmh=140.0,
            tx_count_1h=1,
            tx_count_24h=2,
            amount_sum_24h=32000.0,
            avg_amount_30d=9500.0,
            account_age_days=480,
            failed_attempts_1h=0,
            sanitized_note="Synthetic benign high-value flight booking",
            is_synthetic=True,
            scenario_tag="demo_legit_high_value_travel",
        )

    if scenario == "fraud_velocity_burst":
        return TransactionAnalyzeRequest(
            external_tx_id=f"SYN-VEL-{uid}",
            merchant_id=merchant.id,
            amount=round(rng.uniform(3500.0, 14000.0), 2),
            currency="INR",
            event_timestamp=timestamp,
            payment_method_category="upi",
            merchant_category=merchant.category,  # type: ignore[arg-type]
            is_international=False,
            device_id_hash=dev_id,
            device_trust_score=round(rng.uniform(0.18, 0.34), 2),
            device_is_new=True,
            ip_risk_score=round(rng.uniform(0.72, 0.91), 2),
            geo_distance_km=120.0,
            geo_velocity_kmh=180.0,
            tx_count_1h=rng.randint(6, 11),
            tx_count_24h=rng.randint(10, 16),
            amount_sum_24h=62000.0,
            avg_amount_30d=1600.0,
            account_age_days=24,
            failed_attempts_1h=rng.randint(3, 6),
            sanitized_note="Synthetic rapid velocity card/UPI probing burst",
            is_synthetic=True,
            scenario_tag="demo_fraud_velocity_burst",
        )

    if scenario == "fraud_ato_new_device":
        return TransactionAnalyzeRequest(
            external_tx_id=f"SYN-ATO-{uid}",
            merchant_id=merchant.id,
            amount=round(rng.uniform(38000.0, 82000.0), 2),
            currency="USD",
            event_timestamp=timestamp.replace(hour=2),
            payment_method_category="card_tokenized",
            merchant_category="digital_goods",
            is_international=True,
            device_id_hash=dev_id,
            device_trust_score=round(rng.uniform(0.08, 0.22), 2),
            device_is_new=True,
            ip_risk_score=round(rng.uniform(0.84, 0.97), 2),
            geo_distance_km=1650.0,
            geo_velocity_kmh=920.0,
            tx_count_1h=4,
            tx_count_24h=6,
            amount_sum_24h=91000.0,
            avg_amount_30d=2100.0,
            account_age_days=18,
            failed_attempts_1h=3,
            sanitized_note="Synthetic account takeover from untrusted device and proxy IP",
            is_synthetic=True,
            scenario_tag="demo_fraud_ato_new_device",
        )

    if scenario == "fraud_geo_impossible":
        return TransactionAnalyzeRequest(
            external_tx_id=f"SYN-GEO-{uid}",
            merchant_id=merchant.id,
            amount=round(rng.uniform(24000.0, 58000.0), 2),
            currency="SGD",
            event_timestamp=timestamp,
            payment_method_category="card_tokenized",
            merchant_category=merchant.category,  # type: ignore[arg-type]
            is_international=True,
            device_id_hash=dev_id,
            device_trust_score=0.22,
            device_is_new=True,
            ip_risk_score=0.81,
            geo_distance_km=round(rng.uniform(2200.0, 5400.0), 1),
            geo_velocity_kmh=round(rng.uniform(1400.0, 3400.0), 1),
            tx_count_1h=3,
            tx_count_24h=4,
            amount_sum_24h=55000.0,
            avg_amount_30d=3000.0,
            account_age_days=90,
            failed_attempts_1h=2,
            sanitized_note="Synthetic impossible travel velocity between consecutive checkouts",
            is_synthetic=True,
            scenario_tag="demo_fraud_geo_impossible",
        )

    # fraud_young_cashout
    return TransactionAnalyzeRequest(
        external_tx_id=f"SYN-CSH-{uid}",
        merchant_id=merchant.id,
        amount=round(rng.uniform(28000.0, 68000.0), 2),
        currency="USD",
        event_timestamp=timestamp,
        payment_method_category="wallet",
        merchant_category="digital_goods",
        is_international=True,
        device_id_hash=dev_id,
        device_trust_score=0.24,
        device_is_new=True,
        ip_risk_score=0.79,
        geo_distance_km=920.0,
        geo_velocity_kmh=640.0,
        tx_count_1h=3,
        tx_count_24h=5,
        amount_sum_24h=72000.0,
        avg_amount_30d=1500.0,
        account_age_days=2,
        failed_attempts_1h=2,
        sanitized_note="Synthetic newly registered account high-value digital cash-out",
        is_synthetic=True,
        scenario_tag="demo_fraud_young_cashout",
    )


def _resolve_target_merchant(db: Session, actor: User, requested_merchant_id: str | None) -> Merchant:
    scoped = resolve_merchant_scope(actor, requested_merchant_id)
    target_id = scoped or requested_merchant_id or "mer_nova_retail"
    merchant = db.get(Merchant, target_id)
    if merchant is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Merchant '{target_id}' not found.",
        )
    return merchant


def generate_demo_events(
    db: Session,
    *,
    actor: User,
    merchant_id: str | None,
    count: int,
    scenario_mix: str,
) -> DemoBatchOut:
    """Generate and score synthetic demo transactions in DB."""
    merchant = _resolve_target_merchant(db, actor, merchant_id)
    rng = random.Random()  # noqa: S311
    now = datetime.now(UTC)

    events: list[TransactionDetailOut] = []
    for idx in range(count):
        scenario = (
            SCENARIO_ORDER[idx % len(SCENARIO_ORDER)]
            if scenario_mix == "balanced"
            else scenario_mix
        )
        ts = now - timedelta(minutes=(count - idx) * 4)
        payload = _build_synthetic_payload(
            merchant=merchant, scenario=scenario, timestamp=ts, rng=rng
        )
        detail = analyze_and_store_transaction(db, payload=payload, actor=actor, commit=True)
        events.append(detail)

    record_audit_event(
        db,
        action="demo.generated",
        resource_type="demo_batch",
        actor_user_id=actor.id,
        actor_email=actor.email,
        actor_role=actor.role,
        merchant_id=merchant.id,
        outcome="success",
        details={"count": len(events), "scenario_mix": scenario_mix},
        commit=True,
    )
    return DemoBatchOut(generated_count=len(events), merchant_id=merchant.id, events=events)


def replay_curated_demo_stream(
    db: Session,
    *,
    actor: User,
    merchant_id: str | None,
) -> DemoBatchOut:
    """Replay an ordered 6-event curated sequence spanning normal and attack scenarios."""
    merchant = _resolve_target_merchant(db, actor, merchant_id)
    rng = random.Random(42)  # noqa: S311
    sequence = [
        "normal",
        "legit_high_value_travel",
        "fraud_velocity_burst",
        "fraud_ato_new_device",
        "fraud_geo_impossible",
        "fraud_young_cashout",
    ]
    now = datetime.now(UTC)
    events: list[TransactionDetailOut] = []
    for idx, scenario in enumerate(sequence):
        ts = now - timedelta(minutes=(len(sequence) - idx) * 2)
        payload = _build_synthetic_payload(
            merchant=merchant, scenario=scenario, timestamp=ts, rng=rng
        )
        detail = analyze_and_store_transaction(db, payload=payload, actor=actor, commit=True)
        events.append(detail)

    record_audit_event(
        db,
        action="demo.replayed",
        resource_type="demo_stream",
        actor_user_id=actor.id,
        actor_email=actor.email,
        actor_role=actor.role,
        merchant_id=merchant.id,
        outcome="success",
        details={"replayed_count": len(events)},
        commit=True,
    )
    return DemoBatchOut(generated_count=len(events), merchant_id=merchant.id, events=events)


def reset_synthetic_demo_data(
    db: Session,
    *,
    actor: User,
    merchant_id: str | None,
) -> DemoResetOut:
    """Delete ONLY synthetic demo records in caller's tenant scope while preserving audit trail."""
    scoped_merchant = resolve_merchant_scope(actor, merchant_id)

    tx_id_stmt = select(Transaction.id).where(Transaction.is_synthetic.is_(True))
    case_id_stmt = select(Case.id).where(Case.is_synthetic.is_(True))
    alert_id_stmt = select(Alert.id).where(Alert.is_synthetic.is_(True))

    if scoped_merchant is not None:
        tx_id_stmt = tx_id_stmt.where(Transaction.merchant_id == scoped_merchant)
        case_id_stmt = case_id_stmt.where(Case.merchant_id == scoped_merchant)
        alert_id_stmt = alert_id_stmt.where(Alert.merchant_id == scoped_merchant)

    tx_ids = list(db.execute(tx_id_stmt).scalars().all())
    case_ids = list(db.execute(case_id_stmt).scalars().all())
    alert_ids = list(db.execute(alert_id_stmt).scalars().all())

    if case_ids:
        db.execute(delete(CaseNote).where(CaseNote.case_id.in_(case_ids)))
        db.execute(delete(Case).where(Case.id.in_(case_ids)))
    if alert_ids:
        db.execute(delete(Alert).where(Alert.id.in_(alert_ids)))
    if tx_ids:
        db.execute(delete(RiskAssessment).where(RiskAssessment.transaction_id.in_(tx_ids)))
        db.execute(delete(Transaction).where(Transaction.id.in_(tx_ids)))

    record_audit_event(
        db,
        action="demo.reset",
        resource_type="demo_data",
        actor_user_id=actor.id,
        actor_email=actor.email,
        actor_role=actor.role,
        merchant_id=scoped_merchant,
        outcome="success",
        details={
            "deleted_transactions": len(tx_ids),
            "deleted_alerts": len(alert_ids),
            "deleted_cases": len(case_ids),
        },
        commit=False,
    )
    db.commit()

    return DemoResetOut(
        merchant_scope=scoped_merchant,
        deleted_transactions=len(tx_ids),
        deleted_alerts=len(alert_ids),
        deleted_cases=len(case_ids),
    )
