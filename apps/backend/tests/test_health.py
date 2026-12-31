from pathlib import Path

from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.config import get_settings
from app.main import app

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "healthy"
    assert body["database"] == "connected"
    assert body["schema"] == "current"


def test_production_health_rejects_an_unmigrated_database(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    response = client.get("/api/v1/health")
    assert response.status_code == 503
    assert "migrations" in response.json()["detail"].lower()


def test_production_health_accepts_the_current_migration(isolated_database, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "environment", "production")
    backend_root = Path(__file__).resolve().parents[1]
    alembic_config = Config(str(backend_root / "alembic.ini"))
    alembic_config.set_main_option("script_location", str(backend_root / "migrations"))
    current_head = ScriptDirectory.from_config(alembic_config).get_heads()[0]

    with isolated_database.begin() as db:
        db.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)"))
        db.execute(
            text("INSERT INTO alembic_version (version_num) VALUES (:revision)"),
            {"revision": current_head},
        )

    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["schema"] == "current"
