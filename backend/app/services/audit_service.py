"""Append-only application-level audit trail with SHA-256 hash chaining."""

import hashlib
import json
import threading
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.db.models import AuditLog

GENESIS_HASH = "0" * 64
_audit_lock = threading.Lock()


def compute_entry_hash(
    *,
    seq_no: int,
    prev_hash: str,
    actor_user_id: str | None,
    merchant_id: str | None,
    action: str,
    resource_type: str,
    resource_id: str | None,
    outcome: str,
    details_json: dict[str, Any],
    created_at_iso: str,
) -> str:
    """Compute deterministic SHA-256 hash linking this entry to previous entry."""
    canonical = json.dumps(
        {
            "seq_no": seq_no,
            "prev_hash": prev_hash,
            "actor_user_id": actor_user_id,
            "merchant_id": merchant_id,
            "action": action,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "outcome": outcome,
            "details_json": details_json,
            "created_at": created_at_iso,
        },
        sort_keys=True,
        separators=(",", ":"),
        default=str,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def record_audit_event(
    db: Session,
    *,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    actor_user_id: str | None = None,
    actor_email: str | None = None,
    actor_role: str | None = None,
    merchant_id: str | None = None,
    outcome: str = "success",
    details: dict[str, Any] | None = None,
    commit: bool = False,
) -> AuditLog:
    """Append an immutable audit log entry linked via prev_hash."""
    safe_details = details or {}
    now = datetime.now(UTC).replace(microsecond=0)

    with _audit_lock:
        latest = db.execute(
            select(AuditLog).order_by(desc(AuditLog.seq_no)).limit(1)
        ).scalar_one_or_none()
        if latest is None:
            next_seq = 1
            prev_hash = GENESIS_HASH
        else:
            next_seq = latest.seq_no + 1
            prev_hash = latest.entry_hash

        entry_hash = compute_entry_hash(
            seq_no=next_seq,
            prev_hash=prev_hash,
            actor_user_id=actor_user_id,
            merchant_id=merchant_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            outcome=outcome,
            details_json=safe_details,
            created_at_iso=now.isoformat(),
        )

        entry = AuditLog(
            id=f"aud_{uuid.uuid4().hex[:16]}",
            seq_no=next_seq,
            actor_user_id=actor_user_id,
            actor_email=actor_email,
            actor_role=actor_role,
            merchant_id=merchant_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            outcome=outcome,
            details_json=safe_details,
            prev_hash=prev_hash,
            entry_hash=entry_hash,
            created_at=now,
        )
        db.add(entry)
        db.flush()
        if commit:
            db.commit()
            db.refresh(entry)
        return entry


def verify_audit_chain(db: Session) -> tuple[bool, int]:
    """Stream audit rows in batches and verify hash-chain continuity."""
    rows = db.execute(select(AuditLog).order_by(AuditLog.seq_no.asc())).scalars().yield_per(500)
    expected_prev = GENESIS_HASH
    count = 0
    for idx, row in enumerate(rows, start=1):
        count = idx
        if row.seq_no != idx or row.prev_hash != expected_prev:
            return False, idx
        created_dt = row.created_at
        if created_dt.tzinfo is None:
            created_dt = created_dt.replace(tzinfo=UTC)
        expected_hash = compute_entry_hash(
            seq_no=row.seq_no,
            prev_hash=row.prev_hash,
            actor_user_id=row.actor_user_id,
            merchant_id=row.merchant_id,
            action=row.action,
            resource_type=row.resource_type,
            resource_id=row.resource_id,
            outcome=row.outcome,
            details_json=row.details_json,
            created_at_iso=created_dt.isoformat(),
        )
        if row.entry_hash != expected_hash:
            return False, idx
        expected_prev = row.entry_hash
    return True, count
