import os
from functools import lru_cache
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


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
        production = self.environment.lower() == "production"
        if os.getenv("VERCEL_ENV") == "production" and not production:
            raise ValueError("BLOODLINK_ENVIRONMENT must be set to production on Vercel")
        if production and self.jwt_secret == _DEVELOPMENT_JWT_SECRET:
            raise ValueError("BLOODLINK_JWT_SECRET must be set to a unique value in production")
        if production and self.session_secret == _DEVELOPMENT_SESSION_SECRET:
            raise ValueError("BLOODLINK_SESSION_SECRET must be set to a unique value in production")
        if production and (len(self.jwt_secret) < 32 or len(self.session_secret) < 32):
            raise ValueError("Production signing secrets must each be at least 32 characters")
        if production and self.jwt_secret == self.session_secret:
            raise ValueError("BLOODLINK_JWT_SECRET and BLOODLINK_SESSION_SECRET must be different")
        if production:
            database_url = make_url(self.database_url)
            if database_url.get_backend_name() not in {"postgres", "postgresql"}:
                raise ValueError("BLOODLINK_DATABASE_URL must use PostgreSQL in production")
            sslmode = str(database_url.query.get("sslmode", "")).lower()
            ssl_enabled = str(database_url.query.get("ssl", "")).lower() in {"true", "1"}
            if sslmode not in {"require", "verify-ca", "verify-full"} and not ssl_enabled:
                raise ValueError("BLOODLINK_DATABASE_URL must require SSL in production")
        if production and (
            not self.web_app_url.startswith("https://")
            or not self.cors_origins
            or any(not origin.startswith("https://") for origin in self.cors_origins)
        ):
            raise ValueError("Production web URL and CORS origins must use HTTPS")
        if production and self.backend_public_url and not self.backend_public_url.startswith("https://"):
            raise ValueError("BLOODLINK_BACKEND_PUBLIC_URL must use HTTPS in production")
        return self

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[4] / ".env",
        env_prefix="BLOODLINK_",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
