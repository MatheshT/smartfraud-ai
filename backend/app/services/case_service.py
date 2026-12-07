"""Investigation case management service with strict tenant isolation and audit logging."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import case, desc, func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import assert_merchant_access, resolve_merchant_scope
from app.db.models import Alert, Case, CaseNote, RiskAssessment, Transaction, User
from app.schemas.case import (
    CaseAssigneeOut,
    CaseCreateRequest,
    CaseForensicsOut,
    CaseNoteOut,
    CaseOut,
    CaseRelatedTxOut,
    CaseUpdateRequest,
    PaginatedCasesOut,
)
from app.services.audit_service import record_audit_event


def _assignee_lookup(db: Session, cases: list[Case]) -> dict[str, User]:
    user_ids = list({c.assigned_to_user_id for c in cases if c.assigned_to_user_id})
    if not user_ids:
        return {}
    users = db.execute(select(User).where(User.id.in_(user_ids))).scalars().all()
    return {u.id: u for u in users}


def _serialize_case(case_obj: Case, *, assignees: dict[str, User] | None = None) -> CaseOut:
    assigned_user = (
        (assignees or {}).get(case_obj.assigned_to_user_id)
        if case_obj.assigned_to_user_id
        else None
    )
    return CaseOut(
        id=case_obj.id,
        alert_id=case_obj.alert_id,
        transaction_id=case_obj.transaction_id,
        merchant_id=case_obj.merchant_id,
        title=case_obj.title,
        status=case_obj.status,
        priority=case_obj.priority,
        assigned_to_user_id=case_obj.assigned_to_user_id,
        assigned_to_email=assigned_user.email if assigned_user else None,
        assigned_to_name=assigned_user.full_name if assigned_user else None,
        created_by_user_id=case_obj.created_by_user_id,
        resolution_summary=case_obj.resolution_summary,
        is_synthetic=case_obj.is_synthetic,
        created_at=case_obj.created_at,
        updated_at=case_obj.updated_at,
        resolved_at=case_obj.resolved_at,
        notes=[CaseNoteOut.model_validate(n) for n in case_obj.notes],
    )


def _validate_assignee(db: Session, assignee_id: str | None, merchant_id: str) -> None:
    if assignee_id is None:
        return
    assignee = db.get(User, assignee_id)
    if assignee is None or not assignee.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned user not found or inactive.",
        )
    if assignee.merchant_id is not None and assignee.merchant_id != merchant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot assign a case to a user from another merchant tenant.",
        )


def create_case(db: Session, *, payload: CaseCreateRequest, actor: User) -> CaseOut:
    """Create investigation case linked to a transaction and optional alert."""
    tx = db.get(Transaction, payload.transaction_id)
    if tx is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction not found.",
        )
    assert_merchant_access(actor, tx.merchant_id)

    alert: Alert | None = None
    if payload.alert_id is not None:
        alert = db.get(Alert, payload.alert_id)
        if alert is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Alert not found.",
            )
        assert_merchant_access(actor, alert.merchant_id)
        if alert.transaction_id != tx.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Alert does not correspond to the specified transaction.",
            )
    elif tx.alert is not None:
        alert = tx.alert

    _validate_assignee(db, payload.assigned_to_user_id, tx.merchant_id)

    case_obj = Case(
        id=f"cas_{uuid.uuid4().hex[:16]}",
        alert_id=alert.id if alert else None,
        transaction_id=tx.id,
        merchant_id=tx.merchant_id,
        title=payload.title.strip(),
        status="open",
        priority=payload.priority,
        assigned_to_user_id=payload.assigned_to_user_id,
        created_by_user_id=actor.id,
        is_synthetic=tx.is_synthetic,
    )
    db.add(case_obj)
    db.flush()

    if alert is not None and alert.status in ("open", "acknowledged"):
        alert.status = "case_created"

    if payload.initial_note and payload.initial_note.strip():
        db.add(
            CaseNote(
                id=f"cn_{uuid.uuid4().hex[:16]}",
                case_id=case_obj.id,
                author_user_id=actor.id,
                author_email=actor.email,
                note=payload.initial_note.strip(),
            )
        )

    record_audit_event(
        db,
        action="case.created",
        resource_type="case",
        resource_id=case_obj.id,
        actor_user_id=actor.id,
        actor_email=actor.email,
        actor_role=actor.role,
        merchant_id=case_obj.merchant_id,
        outcome="success",
        details={
            "transaction_id": tx.id,
            "alert_id": case_obj.alert_id,
            "priority": case_obj.priority,
        },
        commit=False,
    )

    db.commit()
    db.refresh(case_obj)
    return _serialize_case(case_obj, assignees=_assignee_lookup(db, [case_obj]))


def list_case_assignees(
    db: Session,
    *,
    actor: User,
    merchant_id: str | None = None,
) -> list[CaseAssigneeOut]:
    """List active admin/analyst accounts eligible to investigate cases in caller scope."""
    scoped_merchant = resolve_merchant_scope(actor, merchant_id)
    stmt = select(User).where(
        User.is_active.is_(True),
        User.role.in_(("admin", "analyst")),
    )
    if scoped_merchant is not None:
        stmt = stmt.where(
            or_(User.merchant_id == scoped_merchant, User.merchant_id.is_(None))
        )
    users = db.execute(stmt.order_by(User.role.asc(), User.full_name.asc())).scalars().all()
    return [
        CaseAssigneeOut(
            id=u.id,
            email=u.email,
            full_name=u.full_name,
            role=u.role,
            merchant_id=u.merchant_id,
        )
        for u in users
    ]


def list_cases(
    db: Session,
    *,
    actor: User,
    merchant_id: str | None = None,
    status_filter: str | None = None,
    priority_filter: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> PaginatedCasesOut:
    """List cases scoped strictly by caller's merchant tenant."""
    scoped_merchant = resolve_merchant_scope(actor, merchant_id)

    stmt = select(Case)
    count_stmt = select(func.count(Case.id))
    if scoped_merchant is not None:
        stmt = stmt.where(Case.merchant_id == scoped_merchant)
        count_stmt = count_stmt.where(Case.merchant_id == scoped_merchant)
    if status_filter:
        stmt = stmt.where(Case.status == status_filter)
        count_stmt = count_stmt.where(Case.status == status_filter)
    if priority_filter:
        stmt = stmt.where(Case.priority == priority_filter)
        count_stmt = count_stmt.where(Case.priority == priority_filter)
    if search and search.strip():
        term = f"%{search.strip()}%"
        cond = or_(
            Case.title.ilike(term),
            Case.id.ilike(term),
            Case.transaction_id.ilike(term),
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = int(db.execute(count_stmt).scalar_one())
    rows = list(
        db.execute(
            stmt.order_by(desc(Case.created_at))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    assignees = _assignee_lookup(db, rows)
    return PaginatedCasesOut(
        items=[_serialize_case(c, assignees=assignees) for c in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


def get_case_detail(db: Session, *, case_id: str, actor: User) -> CaseOut:
    case_obj = db.get(Case, case_id)
    if case_obj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found.")
    assert_merchant_access(actor, case_obj.merchant_id)
    return _serialize_case(case_obj, assignees=_assignee_lookup(db, [case_obj]))


def get_case_forensics(db: Session, *, case_id: str, actor: User) -> CaseForensicsOut:
    """Inspect same-device tenant transactions and merchant active backlog for case triage."""
    case_obj = db.get(Case, case_id)
    if case_obj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found.")
    assert_merchant_access(actor, case_obj.merchant_id)

    tx = db.get(Transaction, case_obj.transaction_id)
    if tx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found.")

    device_counts = db.execute(
        select(
            func.count(Transaction.id),
            func.coalesce(
                func.sum(case((RiskAssessment.decision == "flag", 1), else_=0)), 0
            ),
        )
        .join(RiskAssessment, RiskAssessment.transaction_id == Transaction.id)
        .where(
            Transaction.merchant_id == case_obj.merchant_id,
            Transaction.device_id_hash == tx.device_id_hash,
        )
    ).one()

    related_rows = db.execute(
        select(Transaction, RiskAssessment)
        .join(RiskAssessment, RiskAssessment.transaction_id == Transaction.id)
        .where(
            Transaction.merchant_id == case_obj.merchant_id,
            Transaction.device_id_hash == tx.device_id_hash,
            Transaction.id != tx.id,
        )
        .order_by(desc(Transaction.event_timestamp))
        .limit(8)
    ).all()

    merchant_open = int(
        db.execute(
            select(func.count(Case.id)).where(
                Case.merchant_id == case_obj.merchant_id,
                Case.status.in_(("open", "in_review", "escalated")),
            )
        ).scalar_one()
        or 0
    )

    return CaseForensicsOut(
        case_id=case_obj.id,
        device_id_hash=tx.device_id_hash,
        device_tx_count=int(device_counts[0] or 0),
        device_flagged_count=int(device_counts[1] or 0),
        merchant_open_cases=merchant_open,
        related_device_transactions=[
            CaseRelatedTxOut(
                transaction_id=r_tx.id,
                external_tx_id=r_tx.external_tx_id,
                merchant_id=r_tx.merchant_id,
                amount=r_tx.amount,
                currency=r_tx.currency,
                risk_score=r_ra.risk_score,
                risk_level=r_ra.risk_level,
                decision=r_ra.decision,
                event_timestamp=r_tx.event_timestamp,
                is_synthetic=r_tx.is_synthetic,
            )
            for r_tx, r_ra in related_rows
        ],
    )


def update_case(
    db: Session,
    *,
    case_id: str,
    payload: CaseUpdateRequest,
    actor: User,
) -> CaseOut:
    """Update case status, priority, assignee, resolution, or append analyst note."""
    case_obj = db.get(Case, case_id)
    if case_obj is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Case not found.")
    assert_merchant_access(actor, case_obj.merchant_id)

    changes: dict[str, str | None] = {}
    if payload.assigned_to_user_id is not None:
        _validate_assignee(db, payload.assigned_to_user_id, case_obj.merchant_id)
        case_obj.assigned_to_user_id = payload.assigned_to_user_id
        changes["assigned_to_user_id"] = payload.assigned_to_user_id

    if payload.priority is not None:
        case_obj.priority = payload.priority
        changes["priority"] = payload.priority

    if payload.status is not None:
        case_obj.status = payload.status
        changes["status"] = payload.status
        if payload.status.startswith("resolved_"):
            case_obj.resolved_at = datetime.now(UTC)
            if case_obj.alert_id:
                linked_alert = db.get(Alert, case_obj.alert_id)
                if linked_alert is not None:
                    linked_alert.status = (
                        "dismissed"
                        if payload.status == "resolved_false_positive"
                        else "case_created"
                    )

    if payload.resolution_summary is not None:
        case_obj.resolution_summary = payload.resolution_summary.strip()
        changes["resolution_summary_updated"] = "true"

    if payload.note and payload.note.strip():
        db.add(
            CaseNote(
                id=f"cn_{uuid.uuid4().hex[:16]}",
                case_id=case_obj.id,
                author_user_id=actor.id,
                author_email=actor.email,
                note=payload.note.strip(),
            )
        )
        changes["note_added"] = "true"

    record_audit_event(
        db,
        action="case.updated",
        resource_type="case",
        resource_id=case_obj.id,
        actor_user_id=actor.id,
        actor_email=actor.email,
        actor_role=actor.role,
        merchant_id=case_obj.merchant_id,
        outcome="success",
        details=changes,
        commit=False,
    )

    db.commit()
    db.refresh(case_obj)
    return _serialize_case(case_obj, assignees=_assignee_lookup(db, [case_obj]))
