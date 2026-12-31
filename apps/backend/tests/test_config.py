import pytest
from pydantic import ValidationError
from sqlalchemy.engine import URL

from app.core.config import Settings
from app.db.session import normalize_database_url


def test_production_requires_custom_jwt_secret():
    with pytest.raises(ValidationError, match="BLOODLINK_JWT_SECRET"):
        Settings(environment="production")


def test_production_requires_separate_session_secret():
    with pytest.raises(ValidationError, match="BLOODLINK_SESSION_SECRET"):
        Settings(environment="production", jwt_secret="a-unique-production-secret")


def test_production_accepts_custom_jwt_secret():
    settings = Settings(
        environment="production",
        jwt_secret="a-unique-production-secret-with-enough-length",
        session_secret="another-unique-production-secret-with-enough-length",
        database_url="postgresql://user:password@db.example.com:5432/postgres?sslmode=require",
        cors_origins=["https://app.example.com"],
        web_app_url="https://app.example.com",
    )
    assert settings.jwt_secret == "a-unique-production-secret-with-enough-length"


def test_production_requires_postgres_database():
    with pytest.raises(ValidationError, match="BLOODLINK_DATABASE_URL"):
        Settings(
            environment="production",
            jwt_secret="a-unique-production-secret-with-enough-length",
            session_secret="another-unique-production-secret-with-enough-length",
        )


def test_vercel_production_requires_production_environment(monkeypatch):
    monkeypatch.setenv("VERCEL_ENV", "production")
    with pytest.raises(ValidationError, match="BLOODLINK_ENVIRONMENT"):
        Settings(environment="development")


def test_supabase_style_postgres_url_uses_psycopg_driver():
    url = normalize_database_url("postgresql://user:password@db.example.com:5432/postgres")
    assert isinstance(url, URL)
    assert url.drivername == "postgresql+psycopg"


def test_production_requires_distinct_signing_secrets():
    with pytest.raises(ValidationError, match="must be different"):
        Settings(
            environment="production",
            jwt_secret="one-production-secret-long-enough-123",
            session_secret="one-production-secret-long-enough-123",
            database_url="postgresql://user:password@db.example.com:5432/postgres?sslmode=require",
            cors_origins=["https://app.example.com"],
            web_app_url="https://app.example.com",
        )


def test_production_requires_https_web_and_cors_origins():
    with pytest.raises(ValidationError, match="must use HTTPS"):
        Settings(
            environment="production",
            jwt_secret="a-unique-production-secret-with-enough-length",
            session_secret="another-unique-production-secret-with-enough-length",
            database_url="postgresql://user:password@db.example.com:5432/postgres?sslmode=require",
            cors_origins=["http://app.example.com"],
            web_app_url="http://app.example.com",
        )


def test_production_requires_database_ssl():
    with pytest.raises(ValidationError, match="must require SSL"):
        Settings(
            environment="production",
            jwt_secret="a-unique-production-secret-with-enough-length",
            session_secret="another-unique-production-secret-with-enough-length",
            database_url="postgresql://user:password@db.example.com:5432/postgres",
            cors_origins=["https://app.example.com"],
            web_app_url="https://app.example.com",
        )
