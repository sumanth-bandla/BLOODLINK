from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.auth import User
from app.models.domain import DonorProfile
from app.services.realtime import realtime_hub

router = APIRouter(prefix="/donors", tags=["donors"])


class DonorProfileRequest(BaseModel):
    blood_group: str = Field(pattern=r"^(A|B|AB|O)[+-]$")
    city: str = Field(min_length=2, max_length=100)
    district: str = Field(min_length=2, max_length=100)
    is_available: bool = True


@router.put("/me")
async def update_profile(payload: DonorProfileRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    profile = db.query(DonorProfile).filter(DonorProfile.user_id == user.id).first()
    if profile is None:
        profile = DonorProfile(user_id=user.id)
        db.add(profile)
    profile.blood_group = payload.blood_group
    profile.city = payload.city
    profile.district = payload.district
    profile.is_available = payload.is_available
    db.commit()
    db.refresh(profile)
    await realtime_hub.broadcast({"type": "presence.changed", "user_id": user.id, "online": realtime_hub.is_online(user.id), "available": profile.is_available})
    return {"id": profile.id, "blood_group": profile.blood_group, "city": profile.city, "district": profile.district, "is_available": profile.is_available, "is_verified": profile.is_verified}


@router.get("/me")
def my_profile(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    profile = db.query(DonorProfile).filter(DonorProfile.user_id == user.id).first()
    if profile is None:
        return None
    return {"id": profile.id, "blood_group": profile.blood_group, "city": profile.city, "district": profile.district, "is_available": profile.is_available, "is_verified": profile.is_verified}


@router.get("")
def search_donors(
    blood_group: str | None = None,
    city: str | None = None,
    available: bool | None = None,
    verified: bool | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(DonorProfile)
    if blood_group:
        query = query.filter(DonorProfile.blood_group == blood_group)
    if city:
        query = query.filter(DonorProfile.city.ilike(f"%{city}%"))
    if available is not None:
        query = query.filter(DonorProfile.is_available == available)
    if verified is not None:
        query = query.filter(DonorProfile.is_verified == verified)
    total = query.count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()
    return {"items": [{"id": item.id, "user_id": item.user_id, "blood_group": item.blood_group, "city": item.city, "district": item.district, "is_available": item.is_available, "is_verified": item.is_verified} for item in items], "total": total, "page": page, "page_size": page_size}
