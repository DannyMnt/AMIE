from enum import Enum
from typing import Optional
from uuid import UUID, uuid4

from sqlmodel import Field, SQLModel


class NameSource(str, Enum):
    UNASSIGNED = "unassigned"
    LLM_INFERRED = "llm_inferred"
    USER_ASSIGNED = "user_assigned"


class Speaker(SQLModel, table=True):
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    meeting_id: UUID = Field(foreign_key="meeting.id")
    anonymous_label: str  # e.g. "Speaker_01"
    assigned_name: Optional[str] = None
    name_source: NameSource = Field(default=NameSource.UNASSIGNED)