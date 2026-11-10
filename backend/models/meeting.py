from datetime import datetime, timezone
from enum import Enum
from typing import Optional
from uuid import UUID, uuid4

from sqlalchemy import Column
from sqlalchemy.types import JSON
from sqlmodel import Field, SQLModel


class MeetingStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    READY = "ready"
    FAILED = "failed"


class DomainPreset(str, Enum):
    GENERAL = "general"
    SOFTWARE_ENGINEERING = "software_engineering"
    BUSINESS = "business"


class Meeting(SQLModel, table=True):
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    filename: str
    audio_path: str
    duration_seconds: float
    uploaded_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    processed_at: Optional[datetime] = None
    status: MeetingStatus = Field(default=MeetingStatus.PENDING)
    domain_preset: DomainPreset = Field(default=DomainPreset.GENERAL)
    models_used: Optional[dict] = Field(default=None, sa_column=Column(JSON))
    processing_duration_s: Optional[float] = None
    error_message: Optional[str] = None