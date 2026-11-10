from datetime import date
from enum import Enum
from typing import Optional
from uuid import UUID, uuid4

from sqlalchemy import Column
from sqlalchemy.types import JSON
from sqlmodel import Field, SQLModel


class ActionItemStatus(str, Enum):
    OPEN = "open"
    DONE = "done"
    WONT_DO = "wont_do"


class Decision(SQLModel, table=True):
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    meeting_id: UUID = Field(foreign_key="meeting.id")
    text: str
    supporting_segment_ids: list[str] = Field(
        default_factory=list, sa_column=Column(JSON)
    )
    is_user_added: bool = False
    is_edited: bool = False


class ActionItem(SQLModel, table=True):
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    meeting_id: UUID = Field(foreign_key="meeting.id")
    task: str
    owner: Optional[str] = None            # Real name, or "Unassigned"
    deadline: Optional[date] = None
    supporting_segment_ids: list[str] = Field(
        default_factory=list, sa_column=Column(JSON)
    )
    status: ActionItemStatus = Field(default=ActionItemStatus.OPEN)
    is_user_added: bool = False
    is_edited: bool = False


class OpenQuestion(SQLModel, table=True):
    id: UUID = Field(default_factory=uuid4, primary_key=True)
    meeting_id: UUID = Field(foreign_key="meeting.id")
    text: str
    raised_by_speaker_id: Optional[UUID] = Field(
        default=None, foreign_key="speaker.id"
    )
    supporting_segment_ids: list[str] = Field(
        default_factory=list, sa_column=Column(JSON)
    )
    is_resolved: bool = False
    is_user_added: bool = False
    is_edited: bool = False