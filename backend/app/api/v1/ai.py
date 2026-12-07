"""AI investigation assistant endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.deps import assert_merchant_access, require_roles
from app.core.config import get_settings
from app.core.rate_limit import client_ip_from_request, rate_limiter
from app.db.models import Transaction, User
from app.db.session import get_db
from app.schemas.ai import AIExplainRequest, AIExplainResponse
from app.services.ai_explainer import generate_ai_explanation
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/ai", tags=["AI Investigation Assistant"])


@router.post("/explain", response_model=AIExplainResponse)
def explain_transaction(
    payload: AIExplainRequest,
    request: Request,
    current_user: User = Depends(require_roles("admin", "analyst")),
    db: Session = Depends(get_db),
) -> AIExplainResponse:
    """Explain a scored transaction in plain language without altering its risk score."""
    settings = get_settings()
    rate_limiter.check(
        key=f"ai_explain:{current_user.id}:{client_ip_from_request(request)}",
        limit=max(30, settings.rate_limit_api_per_minute // 2),
    )

    tx = db.get(Transaction, payload.transaction_id)
    if tx is None or tx.assessment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaction or risk assessment not found.",
        )
    assert_merchant_access(current_user, tx.merchant_id)

    response = generate_ai_explanation(
        tx, tx.assessment, analyst_question=payload.analyst_question
    )

    record_audit_event(
        db,
        action="ai.explanation_generated",
        resource_type="transaction",
        resource_id=tx.id,
        actor_user_id=current_user.id,
        actor_email=current_user.email,
        actor_role=current_user.role,
        merchant_id=tx.merchant_id,
        outcome="success",
        details={
            "provider": response.provider,
            "fallback_used": response.fallback_used,
            "prompt_injection_signals_detected": response.prompt_injection_signals_detected,
        },
        commit=True,
    )
    return response
