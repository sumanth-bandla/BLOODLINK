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
        jwt_secret="a-unique-production-secret",
        session_secret="another-unique-production-secret",
    )
    assert settings.jwt_secret == "a-unique-production-secret"


def test_supabase_style_postgres_url_uses_psycopg_driver():
    url = normalize_database_url("postgresql://user:password@db.example.com:5432/postgres")
    assert isinstance(url, URL)
    assert url.drivername == "postgresql+psycopg"
