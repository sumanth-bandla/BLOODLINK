from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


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
    jwt_secret: str = "development-only-change-before-production"
    access_token_minutes: int = 15
    refresh_token_days: int = 7

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[4] / ".env",
        env_prefix="BLOODLINK_",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
