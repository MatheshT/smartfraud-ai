"""Authentication, RBAC, and tenant isolation dependencies."""

from collections.abc import Callable
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import decode_access_token
from app.db.models import RevokedToken, User
from app.db.session import get_db

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedPrincipal:
    """Verified caller identity and tenant boundary."""

    user: User
    jti: str
    token_exp_ts: int


def get_current_principal(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthenticatedPrincipal:
    """Authenticate Bearer JWT, verify revocation table, and load active user."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authorization header.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token has expired.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    jti = str(payload["jti"])
    revoked = db.execute(
        select(RevokedToken.jti).where(RevokedToken.jti == jti)
    ).scalar_one_or_none()
    if revoked is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has been revoked.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.execute(
        select(User).where(User.id == str(payload["sub"]))
    ).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is inactive or not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return AuthenticatedPrincipal(
        user=user,
        jti=jti,
        token_exp_ts=int(payload["exp"]),
    )


def get_current_user(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
) -> User:
    """Return authenticated User ORM model."""
    return principal.user


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    """Dependency enforcing role-based access control."""

    def _role_guard(user: User = Depends(get_current_user)) -> User:
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this operation.",
            )
        return user

    return _role_guard


def resolve_merchant_scope(user: User, requested_merchant_id: str | None = None) -> str | None:
    """Enforce strict merchant tenant isolation.

    - Admin (`user.role == "admin"` and `user.merchant_id is None`): may inspect all merchants
      (`None`) or filter to `requested_merchant_id`.
    - Merchant-scoped users (`analyst` / `viewer` or any user with `user.merchant_id`):
      restricted strictly to `user.merchant_id`; attempting to request another merchant raises 403.
    """
    if user.merchant_id is not None:
        if requested_merchant_id is not None and requested_merchant_id != user.merchant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cross-merchant tenant access is denied.",
            )
        return user.merchant_id

    if user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User lacks a valid tenant assignment.",
        )

    return requested_merchant_id


def assert_merchant_access(user: User, target_merchant_id: str) -> None:
    """Verify caller owns or is authorized for `target_merchant_id`."""
    if user.merchant_id is not None and user.merchant_id != target_merchant_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-merchant tenant access is denied.",
        )
    if user.merchant_id is None and user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User lacks a valid tenant assignment.",
        )
