from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.auth import User
from app.models.domain import BloodRequest, DonorProfile, Notification
from app.services.realtime import realtime_hub

router = APIRouter(prefix="/blood-requests", tags=["blood requests"])


class BloodRequestCreate(BaseModel):
    blood_group: str = Field(pattern=r"^(A|B|AB|O)[+-]$")
    units_required: int = Field(ge=1, le=20)
    hospital_name: str = Field(min_length=2, max_length=180)
    city: str = Field(min_length=2, max_length=100)
    district: str = Field(min_length=2, max_length=100)
    required_by: date
    urgency: str = Field(default="normal", pattern="^(normal|urgent|critical)$")
    notes: str | None = Field(default=None, max_length=2000)


@router.post("", status_code=201)
async def create_request(payload: BloodRequestCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    request = BloodRequest(requester_id=user.id, **payload.model_dump())
    db.add(request)
    db.commit()
    db.refresh(request)
    nearby_donors = (
        db.query(DonorProfile.user_id)
        .filter(DonorProfile.is_available.is_(True), DonorProfile.city.ilike(payload.city), DonorProfile.user_id != user.id)
        .all()
    )
    notices = [
        Notification(
            user_id=donor_id,
            kind="blood_request",
            title="A new blood request is nearby",
            preview="Open BLOODLINK to review the request. A qualified professional must confirm compatibility.",
        )
        for (donor_id,) in nearby_donors
    ]
    db.add_all(notices)
    db.commit()
    request_data = serialize(request)
    event_data = {
        "id": request.id,
        "city": request.city,
        "status": request.status,
        "urgency": request.urgency,
        "created_at": request.created_at.isoformat(),
    }
    await realtime_hub.broadcast({"type": "blood_request.created", "data": event_data})
    for notice in notices:
        db.refresh(notice)
        await realtime_hub.send_user(notice.user_id, {
            "type": "notification.created",
            "data": {
                "id": notice.id,
                "kind": notice.kind,
                "title": notice.title,
                "preview": notice.preview,
                "read": False,
                "created_at": notice.created_at.isoformat(),
            },
        })
    return request_data


@router.get("")
def list_requests(blood_group: str | None = None, city: str | None = None, status: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), db: Session = Depends(get_db)):
    query = db.query(BloodRequest)
    if blood_group:
        query = query.filter(BloodRequest.blood_group == blood_group)
    if city:
        query = query.filter(BloodRequest.city.ilike(f"%{city}%"))
    if status:
        query = query.filter(BloodRequest.status == status)
    total = query.count()
    items = query.order_by(BloodRequest.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()
    return {"items": [serialize(item) for item in items], "total": total, "page": page, "page_size": page_size}


@router.get("/{request_id}")
def get_request(request_id: str, db: Session = Depends(get_db)):
    request = db.query(BloodRequest).filter(BloodRequest.id == request_id).first()
    if request is None:
        raise HTTPException(status_code=404, detail="Blood request not found")
    return serialize(request)


@router.patch("/{request_id}/cancel")
async def cancel_request(request_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    request = db.query(BloodRequest).filter(BloodRequest.id == request_id).first()
    if request is None:
        raise HTTPException(status_code=404, detail="Blood request not found")
    if request.requester_id != user.id and user.role not in {"administrator", "hospital"}:
        raise HTTPException(status_code=403, detail="Not authorized to cancel this request")
    request.status = "cancelled"
    db.commit()
    await realtime_hub.broadcast({"type": "blood_request.updated", "data": {"id": request.id, "status": request.status, "city": request.city}})
    return serialize(request)


def serialize(request: BloodRequest):
    return {"id": request.id, "blood_group": request.blood_group, "units_required": request.units_required, "hospital_name": request.hospital_name, "city": request.city, "district": request.district, "required_by": request.required_by.isoformat(), "urgency": request.urgency, "notes": request.notes, "status": request.status, "verified": request.verified}
