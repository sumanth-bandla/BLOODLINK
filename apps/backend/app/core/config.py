import os
from functools import lru_cache
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


_DEVELOPMENT_JWT_SECRET = "development-only-change-before-production"
_DEVELOPMENT_SESSION_SECRET = "development-only-session-secret-change-before-production"


class Settings(BaseSettings):
    app_name: str = "BLOODLINK"
    environment: str = "development"
    api_prefix: str = "/api/v1"
    database_url: str = "sqlite:///./bloodlink.db"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ]
    log_level: str = "INFO"
    jwt_secret: str = _DEVELOPMENT_JWT_SECRET
    session_secret: str = _DEVELOPMENT_SESSION_SECRET
    access_token_minutes: int = 15
    refresh_token_days: int = 7
    backend_public_url: str | None = None
    web_app_url: str = "http://localhost:5173"
    google_client_id: str | None = None
    google_client_secret: str | None = None
    facebook_client_id: str | None = None
    facebook_client_secret: str | None = None
    linkedin_client_id: str | None = None
    linkedin_client_secret: str | None = None
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str | None = None

    @model_validator(mode="after")
    def require_production_jwt_secret(self):
        if os.getenv("VERCEL_ENV") == "production" and self.environment.lower() != "production":
            raise ValueError("BLOODLINK_ENVIRONMENT must be set to production on Vercel")
        if self.environment.lower() == "production" and self.jwt_secret == _DEVELOPMENT_JWT_SECRET:
            raise ValueError("BLOODLINK_JWT_SECRET must be set to a unique value in production")
        if self.environment.lower() == "production" and self.session_secret == _DEVELOPMENT_SESSION_SECRET:
            raise ValueError("BLOODLINK_SESSION_SECRET must be set to a unique value in production")
        if self.environment.lower() == "production" and self.database_url.lower().startswith("sqlite:"):
            raise ValueError("BLOODLINK_DATABASE_URL must use PostgreSQL in production")
        return self

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[4] / ".env",
        env_prefix="BLOODLINK_",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
