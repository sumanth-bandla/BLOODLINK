from jose import JWTError, jwt
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db
from app.models.auth import User
from app.services.realtime import realtime_hub

router = APIRouter(prefix="/events", tags=["real-time events"])


@router.websocket("/ws")
async def user_events(websocket: WebSocket, token: str = "", db: Session = Depends(get_db)):
    user_id = None
    try:
        payload = jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"])
        if payload.get("type") == "access":
            user_id = payload.get("sub")
    except JWTError:
        pass

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True), User.deleted_at.is_(None)).first()
    if user is None:
        await websocket.close(code=4401, reason="Authentication required")
        return
    await realtime_hub.connect(user.id, websocket)
    await realtime_hub.broadcast({"type": "presence.changed", "user_id": user.id, "online": True})
    try:
        while True:
            event = await websocket.receive_json()
            if isinstance(event, dict) and event.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        was_online = realtime_hub.is_online(user.id)
        realtime_hub.disconnect(user.id, websocket)
        if was_online and not realtime_hub.is_online(user.id):
            await realtime_hub.broadcast({"type": "presence.changed", "user_id": user.id, "online": False})
