from datetime import datetime, timezone
from typing import Optional
from uuid import UUID, uuid4

from sqlmodel import Field, SQLModel


class TranscriptSegment(SQLModel, table=True):
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    meeting_id: UUID = Field(foreign_key="meeting.id")
    speaker_id: UUID = Field(foreign_key="speaker.id")
    start_time: float  # seconds from start of recording
    end_time: float
    text: str
    confidence: Optional[float] = None  # Whisper's confidence score
    is_edited: bool = False


class Summary(SQLModel, table=True):
    meeting_id: UUID = Field(foreign_key="meeting.id", primary_key=True)
    text: str
    is_edited: bool = False
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))