from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from db.session import get_session
from models.pii import PIIFlag, PIIUserAction

router = APIRouter()


class PIIActionUpdate(BaseModel):
    user_action: PIIUserAction


def _enum_value(x):
    return x.value if hasattr(x, "value") else x


@router.get("/{meeting_id}/pii-flags")
def list_pii_flags(meeting_id: UUID, session: Session = Depends(get_session)):
    flags = session.exec(
        select(PIIFlag).where(PIIFlag.meeting_id == meeting_id)
    ).all()
    return [
        {
            "id": str(f.id),
            "source": _enum_value(f.source),
            "entity_type": _enum_value(f.entity_type),
            "detected_text": f.detected_text,
            "start_offset": f.start_offset,
            "end_offset": f.end_offset,
            "confidence": f.confidence,
            "user_action": _enum_value(f.user_action),
        }
        for f in flags
    ]


@router.patch("/{meeting_id}/pii-flags/{flag_id}")
def update_pii_flag(
    meeting_id: UUID,
    flag_id: UUID,
    payload: PIIActionUpdate,
    session: Session = Depends(get_session),
):
    flag = session.get(PIIFlag, flag_id)
    if not flag or flag.meeting_id != meeting_id:
        raise HTTPException(status_code=404, detail="PII flag not found")
    flag.user_action = payload.user_action
    session.add(flag)
    session.commit()
    return {"ok": True, "user_action": _enum_value(flag.user_action)}


@router.patch("/{meeting_id}/pii-flags")
def bulk_update_pii_flags(
    meeting_id: UUID,
    payload: PIIActionUpdate,
    session: Session = Depends(get_session),
):
    flags = session.exec(
        select(PIIFlag).where(
            PIIFlag.meeting_id == meeting_id,
            PIIFlag.user_action == PIIUserAction.PENDING,
        )
    ).all()
    for f in flags:
        f.user_action = payload.user_action
        session.add(f)
    session.commit()
    return {"ok": True, "updated": len(flags)}