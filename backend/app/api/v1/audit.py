"""Read-only append-only audit trail query endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.api.deps import require_roles, resolve_merchant_scope
from app.db.models import AuditLog, User
from app.db.session import get_db
from app.schemas.audit import AuditLogOut, PaginatedAuditLogsOut
from app.services.audit_service import verify_audit_chain

router = APIRouter(prefix="/audit-logs", tags=["Audit Trail"])


@router.get("", response_model=PaginatedAuditLogsOut)
def list_audit_logs(
    merchant_id: str | None = Query(default=None),
    action: str | None = Query(default=None, max_length=64),
    outcome: str | None = Query(default=None, pattern="^(success|denied|error)$"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> PaginatedAuditLogsOut:
    """Read-only audit log query restricted to admins and tenant-scoped analysts."""
    scoped_merchant = resolve_merchant_scope(current_user, merchant_id)

    stmt = select(AuditLog)
    count_stmt = select(func.count(AuditLog.id))

    if scoped_merchant is not None:
        # Strict tenant filter: analysts only see entries tied to their merchant_id
        stmt = stmt.where(AuditLog.merchant_id == scoped_merchant)
        count_stmt = count_stmt.where(AuditLog.merchant_id == scoped_merchant)

    if action:
        stmt = stmt.where(AuditLog.action.ilike(f"%{action.strip()}%"))
        count_stmt = count_stmt.where(AuditLog.action.ilike(f"%{action.strip()}%"))
    if outcome:
        stmt = stmt.where(AuditLog.outcome == outcome)
        count_stmt = count_stmt.where(AuditLog.outcome == outcome)
    if search:
        term = f"%{search.strip()}%"
        cond = (
            AuditLog.action.ilike(term)
            | AuditLog.actor_email.ilike(term)
            | AuditLog.resource_type.ilike(term)
            | AuditLog.resource_id.ilike(term)
        )
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = int(db.execute(count_stmt).scalar_one())
    rows = (
        db.execute(
            stmt.order_by(desc(AuditLog.seq_no))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    chain_valid, verified_count = verify_audit_chain(db)

    return PaginatedAuditLogsOut(
        items=[AuditLogOut.model_validate(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        chain_valid=chain_valid,
        chain_verified_entries=verified_count,
    )
