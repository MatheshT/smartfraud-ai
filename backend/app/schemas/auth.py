"""Pydantic schemas for authentication and user identity."""

from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserProfile(BaseModel):
    id: str
    email: EmailStr
    full_name: str
    role: str
    merchant_id: str | None
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime
    user: UserProfile


class LogoutResponse(BaseModel):
    status: str = "logged_out"
    revoked_jti: str
