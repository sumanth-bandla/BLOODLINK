from fastapi import APIRouter, Depends, HTTPException

from app.core.security import get_current_user
from app.db.session import get_db
from sqlalchemy.orm import Session

from app.models.auth import User
from app.models.domain import BloodRequest, DonorProfile

router = APIRouter(prefix="/admin", tags=["admin"])


def require_administrator(user: User = Depends(get_current_user)):
    if user.role != "administrator":
        raise HTTPException(status_code=403, detail="Administrator access required")
    return user


@router.get("/summary")
def summary(db: Session = Depends(get_db), user: User = Depends(require_administrator)):
    return {
        "users": db.query(User).filter(User.deleted_at.is_(None)).count(),
        "donors": db.query(DonorProfile).count(),
        "requests": db.query(BloodRequest).count(),
        "pending_requests": db.query(BloodRequest).filter(BloodRequest.status == "pending").count(),
    }
