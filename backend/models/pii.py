from enum import Enum
from typing import Optional
from uuid import UUID, uuid4

from sqlmodel import Field, SQLModel


class PIIEntityType(str, Enum):
    EMAIL = "EMAIL"
    PHONE = "PHONE"
    PERSON = "PERSON"
    AMOUNT = "AMOUNT"
    CREDIT_CARD = "CREDIT_CARD"
    LOCATION = "LOCATION"
    URL = "URL"
    OTHER = "OTHER"


class PIISource(str, Enum):
    TRANSCRIPT = "transcript"
    SUMMARY = "summary"
    DECISION = "decision"
    ACTION_ITEM = "action_item"
    OPEN_QUESTION = "open_question"


class PIIUserAction(str, Enum):
    PENDING = "pending"
    KEEP = "keep"
    REDACT = "redact"
    MARK_REVIEWED = "mark_reviewed"


class PIIFlag(SQLModel, table=True):
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    meeting_id: UUID = Field(foreign_key="meeting.id")
    segment_id: Optional[UUID] = Field(
        default=None, foreign_key="transcriptsegment.id"
    )
    source: PIISource
    entity_type: PIIEntityType
    detected_text: str
    start_offset: int
    end_offset: int
    confidence: float
    user_action: PIIUserAction = Field(default=PIIUserAction.PENDING)