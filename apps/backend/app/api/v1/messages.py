from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.auth import User
from app.models.domain import Conversation, ConversationMember, Message
from app.services.realtime import realtime_hub

router = APIRouter(prefix="/messages", tags=["messages"])


class ConversationCreate(BaseModel):
    participant_id: str


class MessageCreate(BaseModel):
    conversation_id: str
    content: str = Field(min_length=1, max_length=4000)

    @field_validator("content")
    @classmethod
    def content_must_not_be_blank(cls, value: str) -> str:
        content = value.strip()
        if not content:
            raise ValueError("Message cannot be blank")
        return content


def require_member(db: Session, conversation_id: str, user_id: str) -> Conversation:
    conversation = (
        db.query(Conversation)
        .join(ConversationMember, ConversationMember.conversation_id == Conversation.id)
        .filter(Conversation.id == conversation_id, ConversationMember.user_id == user_id)
        .first()
    )
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversation


@router.post("/conversations", status_code=201)
def create_conversation(payload: ConversationCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    participant = db.query(User).filter(User.id == payload.participant_id, User.is_active.is_(True), User.deleted_at.is_(None)).first()
    if participant is None:
        raise HTTPException(status_code=404, detail="User not found")
    if participant.id == user.id:
        raise HTTPException(status_code=422, detail="A conversation needs another participant")
    conversation = Conversation(created_by=user.id)
    db.add(conversation)
    db.flush()
    db.add_all([
        ConversationMember(conversation_id=conversation.id, user_id=user.id),
        ConversationMember(conversation_id=conversation.id, user_id=participant.id),
    ])
    db.commit()
    return {"id": conversation.id, "participant_id": participant.id}


@router.get("/conversations")
def list_conversations(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = (
        db.query(Conversation, ConversationMember.user_id, User.full_name)
        .join(ConversationMember, ConversationMember.conversation_id == Conversation.id)
        .join(User, User.id == ConversationMember.user_id)
        .filter(
            Conversation.id.in_(
                db.query(ConversationMember.conversation_id).filter(ConversationMember.user_id == user.id)
            ),
            ConversationMember.user_id != user.id,
        )
        .order_by(Conversation.created_at.desc())
        .all()
    )
    return [{"id": conversation.id, "participant_id": participant_id, "participant_name": name, "created_at": conversation.created_at.isoformat()} for conversation, participant_id, name in rows]


@router.post("")
async def send_message(payload: MessageCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    conversation = require_member(db, payload.conversation_id, user.id)
    message = Message(conversation_id=conversation.id, sender_id=user.id, content=payload.content.strip(), delivered=True)
    db.add(message)
    db.commit()
    db.refresh(message)
    event = {
        "type": "message.created",
        "data": {
            "id": message.id,
            "conversation_id": message.conversation_id,
            "sender_id": message.sender_id,
            "content": message.content,
            "delivered": message.delivered,
            "created_at": message.created_at.isoformat(),
        },
    }
    member_ids = db.query(ConversationMember.user_id).filter(ConversationMember.conversation_id == conversation.id).all()
    for (member_id,) in member_ids:
        await realtime_hub.send_user(member_id, event)
    return event["data"]


@router.get("/{conversation_id}")
def conversation_history(
    conversation_id: str,
    before_id: str | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    require_member(db, conversation_id, user.id)
    query = db.query(Message).filter(Message.conversation_id == conversation_id)
    if before_id:
        cursor = db.query(Message.created_at).filter(Message.id == before_id, Message.conversation_id == conversation_id).scalar()
        if cursor is None:
            raise HTTPException(status_code=404, detail="Message cursor not found")
        query = query.filter(Message.created_at < cursor)
    messages = query.order_by(Message.created_at.desc()).limit(limit).all()
    return [
        {"id": item.id, "conversation_id": item.conversation_id, "sender_id": item.sender_id, "content": item.content, "delivered": item.delivered, "created_at": item.created_at.isoformat()}
        for item in reversed(messages)
    ]
