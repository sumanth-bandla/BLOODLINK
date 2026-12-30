from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.auth import User
from app.services.realtime import realtime_hub

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/presence")
def presence(
    ids: list[str] = Query(default=[]),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    requested = list(dict.fromkeys(ids[:100]))
    existing = db.query(User.id).filter(User.id.in_(requested), User.deleted_at.is_(None)).all() if requested else []
    return {"online": {user_id: realtime_hub.is_online(user_id) for (user_id,) in existing}}
