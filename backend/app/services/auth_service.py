"""Authentication service handling login, verification, and token revocation."""

from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, verify_password
from app.db.models import RevokedToken, User
from app.services.audit_service import record_audit_event


def authenticate_user(db: Session, *, email: str, password: str) -> tuple[User, str, datetime]:
    """Verify credentials and issue signed access token."""
    normalized_email = email.strip().lower()
    user = db.execute(select(User).where(User.email == normalized_email)).scalar_one_or_none()
    if user is None or not user.is_active or not verify_password(password, user.password_hash):
        record_audit_event(
            db,
            action="auth.login_failed",
            resource_type="auth",
            actor_email=normalized_email,
            outcome="denied",
            details={"reason": "invalid_credentials"},
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token, jti, expires_at = create_access_token(
        user_id=user.id,
        email=user.email,
        role=user.role,
        merchant_id=user.merchant_id,
    )
    record_audit_event(
        db,
        action="auth.login",
        resource_type="user",
        resource_id=user.id,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        merchant_id=user.merchant_id,
        outcome="success",
        details={"jti_prefix": jti[:8]},
        commit=True,
    )
    return user, token, expires_at


def prune_expired_revoked_tokens(db: Session, *, commit: bool = False) -> int:
    """Delete expired JTI revocation rows so the table stays bounded over time."""
    now = datetime.now(UTC)
    result = db.execute(delete(RevokedToken).where(RevokedToken.expires_at < now))
    if commit:
        db.commit()
    return int(result.rowcount or 0)  # type: ignore[attr-defined]


def revoke_token(
    db: Session,
    *,
    jti: str,
    expires_ts: int,
    user: User,
) -> None:
    """Persist token JTI to revocation table, prune expired entries, and write audit log."""
    prune_expired_revoked_tokens(db, commit=False)
    existing = db.execute(select(RevokedToken).where(RevokedToken.jti == jti)).scalar_one_or_none()
    if existing is None:
        db.add(
            RevokedToken(
                jti=jti,
                expires_at=datetime.fromtimestamp(expires_ts, tz=UTC),
            )
        )
    record_audit_event(
        db,
        action="auth.logout",
        resource_type="user",
        resource_id=user.id,
        actor_user_id=user.id,
        actor_email=user.email,
        actor_role=user.role,
        merchant_id=user.merchant_id,
        outcome="success",
        details={"jti_prefix": jti[:8]},
        commit=True,
    )
