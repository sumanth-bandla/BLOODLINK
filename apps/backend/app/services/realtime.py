from collections import defaultdict
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect


class RealtimeHub:
    def __init__(self) -> None:
        self._user_sockets: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._user_sockets[user_id].add(websocket)

    def disconnect(self, user_id: str, websocket: WebSocket) -> None:
        sockets = self._user_sockets.get(user_id)
        if sockets is None:
            return
        sockets.discard(websocket)
        if not sockets:
            self._user_sockets.pop(user_id, None)

    def is_online(self, user_id: str) -> bool:
        return bool(self._user_sockets.get(user_id))

    async def send_user(self, user_id: str, event: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for websocket in tuple(self._user_sockets.get(user_id, ())):
            try:
                await websocket.send_json(event)
            except (WebSocketDisconnect, RuntimeError, OSError):
                dead.append(websocket)
        for websocket in dead:
            self.disconnect(user_id, websocket)

    async def broadcast(self, event: dict[str, Any]) -> None:
        for user_id in tuple(self._user_sockets):
            await self.send_user(user_id, event)


realtime_hub = RealtimeHub()
