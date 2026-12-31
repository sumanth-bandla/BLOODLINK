from datetime import datetime, timezone
from pathlib import Path

from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db

router = APIRouter(prefix="/health", tags=["health"])


@router.get("")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    if get_settings().environment.lower() == "production":
        backend_root = Path(__file__).resolve().parents[3]
        alembic_config = Config(str(backend_root / "alembic.ini"))
        alembic_config.set_main_option("script_location", str(backend_root / "migrations"))
        expected_heads = tuple(sorted(ScriptDirectory.from_config(alembic_config).get_heads()))
        current_heads = tuple(sorted(MigrationContext.configure(db.connection()).get_current_heads()))
        if current_heads != expected_heads:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database migrations are not at the current application version",
            )
    return {
        "status": "healthy",
        "service": "bloodlink-api",
        "database": "connected",
        "schema": "current",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
