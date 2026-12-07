"""Investigation case lifecycle endpoints."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.db.models import User
from app.db.session import get_db
from app.schemas.case import (
    CaseAssigneeOut,
    CaseCreateRequest,
    CaseForensicsOut,
    CaseOut,
    CaseUpdateRequest,
    PaginatedCasesOut,
)
from app.services.case_service import (
    create_case,
    get_case_detail,
    get_case_forensics,
    list_case_assignees,
    list_cases,
    update_case,
)

router = APIRouter(prefix="/cases", tags=["Cases"])


@router.post("", response_model=CaseOut, status_code=status.HTTP_201_CREATED)
def create_investigation_case(
    payload: CaseCreateRequest,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> CaseOut:
    """Open a new investigation case for a transaction/alert."""
    return create_case(db, payload=payload, actor=current_user)


@router.get("/assignees", response_model=list[CaseAssigneeOut])
def get_assignees(
    merchant_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[CaseAssigneeOut]:
    """List analysts/admins eligible to receive investigation cases in tenant scope."""
    return list_case_assignees(db, actor=current_user, merchant_id=merchant_id)


@router.get("", response_model=PaginatedCasesOut)
def get_cases(
    merchant_id: str | None = Query(default=None),
    status_filter: str | None = Query(
        default=None,
        alias="status",
        pattern="^(open|in_review|escalated|resolved_fraud|resolved_false_positive)$",
    ),
    priority: str | None = Query(default=None, pattern="^(low|medium|high|critical)$"),
    search: str | None = Query(default=None, max_length=120),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedCasesOut:
    """List investigation cases scoped strictly by caller tenant."""
    return list_cases(
        db,
        actor=current_user,
        merchant_id=merchant_id,
        status_filter=status_filter,
        priority_filter=priority,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/{case_id}/forensics", response_model=CaseForensicsOut)
def get_forensics(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseForensicsOut:
    """Fetch same-device transaction links and merchant case context."""
    return get_case_forensics(db, case_id=case_id, actor=current_user)


@router.get("/{case_id}", response_model=CaseOut)
def get_single_case(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseOut:
    """Fetch full case details and analyst notes."""
    return get_case_detail(db, case_id=case_id, actor=current_user)


@router.patch("/{case_id}", response_model=CaseOut)
def patch_case(
    case_id: str,
    payload: CaseUpdateRequest,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> CaseOut:
    """Update case status, priority, assignee, resolution, or append analyst note."""
    return update_case(db, case_id=case_id, payload=payload, actor=current_user)
