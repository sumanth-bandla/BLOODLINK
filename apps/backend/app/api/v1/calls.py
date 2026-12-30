from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/calls", tags=["calls"])


class CallSignal(BaseModel):
    call_id: str
    target_user_id: str
    signal_type: str
    payload: dict | None = None


@router.post("/signal")
def signal_call(payload: CallSignal):
    return {"call_id": payload.call_id, "target_user_id": payload.target_user_id, "signal_type": payload.signal_type, "payload": payload.payload, "transport": "backend-signaling"}
