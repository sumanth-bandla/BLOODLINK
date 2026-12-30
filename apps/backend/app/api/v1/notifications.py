from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.security import get_current_user
from app.models.auth import User
from app.models.domain import Notification
from app.services.realtime import realtime_hub

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("")
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = db.query(Notification).filter(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(100).all()
    return {
        "items": [{"id": item.id, "kind": item.kind, "title": item.title, "preview": item.preview, "read": item.read_at is not None, "created_at": item.created_at.isoformat()} for item in items],
        "unread": sum(item.read_at is None for item in items),
    }


@router.post("/read-all")
async def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    db.query(Notification).filter(Notification.user_id == user.id, Notification.read_at.is_(None)).update({Notification.read_at: now}, synchronize_session=False)
    db.commit()
    await realtime_hub.send_user(user.id, {"type": "notifications.read_all"})
    return {"status": "all_read"}


@router.post("/{notification_id}/read")
async def mark_read(notification_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == user.id).first()
    if item is None:
        raise HTTPException(status_code=404, detail="Notification not found")
    if item.read_at is None:
        item.read_at = datetime.now(timezone.utc)
        db.commit()
        await realtime_hub.send_user(user.id, {"type": "notification.read", "data": {"id": item.id}})
    return {"id": item.id, "read": True}
