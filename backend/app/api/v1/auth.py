"""Authentication endpoints."""

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.deps import AuthenticatedPrincipal, get_current_principal, get_current_user
from app.core.config import get_settings
from app.core.rate_limit import client_ip_from_request, rate_limiter
from app.db.models import User
from app.db.session import get_db
from app.schemas.auth import LoginRequest, LogoutResponse, TokenResponse, UserProfile
from app.services.auth_service import authenticate_user, revoke_token

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    """Authenticate with email and password and receive a Bearer JWT."""
    settings = get_settings()
    rate_limiter.check(
        key=f"login:{client_ip_from_request(request)}",
        limit=settings.rate_limit_login_per_minute,
    )
    user, token, expires_at = authenticate_user(
        db, email=payload.email, password=payload.password
    )
    return TokenResponse(
        access_token=token,
        expires_at=expires_at,
        user=UserProfile.model_validate(user),
    )


@router.post("/logout", response_model=LogoutResponse)
def logout(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db: Session = Depends(get_db),
) -> LogoutResponse:
    """Revoke current access token JTI."""
    revoke_token(
        db,
        jti=principal.jti,
        expires_ts=principal.token_exp_ts,
        user=principal.user,
    )
    return LogoutResponse(revoked_jti=principal.jti)


@router.get("/me", response_model=UserProfile)
def get_me(current_user: User = Depends(get_current_user)) -> UserProfile:
    """Return authenticated user's profile and tenant scope."""
    return UserProfile.model_validate(current_user)
