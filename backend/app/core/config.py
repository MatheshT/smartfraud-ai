"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Literal, Self

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]
DEV_INSECURE_JWT_SECRET = "dev-only-insecure-change-me-in-production-32bytes-minimum"


class Settings(BaseSettings):
    """Typed environment settings with safe local defaults."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR.parent / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "SmartFraud AI"
    app_env: Literal["development", "test", "production"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"
    log_level: str = "INFO"

    database_url: str = f"sqlite:///{(BASE_DIR / 'smartfraud_local.db').as_posix()}"

    jwt_secret_key: str = Field(
        default=DEV_INSECURE_JWT_SECRET,
        min_length=32,
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    trusted_proxy_headers: bool = False

    rate_limit_login_per_minute: int = 20
    rate_limit_api_per_minute: int = 240
    redis_url: str = ""

    active_model_version: str = "v1.0.0"
    ml_artifacts_dir: str = str((BASE_DIR / "ml" / "artifacts").as_posix())

    ai_provider: Literal["fallback", "gemini"] = "fallback"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    ai_timeout_seconds: float = 10.0

    demo_seed_on_startup: bool = True
    demo_default_password: str = "SmartFraud!Demo2026"

    @field_validator("cors_origins")
    @classmethod
    def validate_cors_origins(cls, v: str) -> str:
        if "*" in v:
            raise ValueError("Wildcard CORS origin '*' is prohibited for credentialed security.")
        return v

    @model_validator(mode="after")
    def validate_production_safety(self) -> Self:
        """Fail fast if unsafe defaults are left active in production."""
        if self.app_env == "production":
            if self.jwt_secret_key == DEV_INSECURE_JWT_SECRET:
                raise ValueError(
                    "APP_ENV=production requires a unique, non-default JWT_SECRET_KEY (>= 32 chars)."
                )
            if self.debug:
                raise ValueError("DEBUG must be false when APP_ENV=production.")
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
