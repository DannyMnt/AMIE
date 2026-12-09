import asyncio
import json
import mimetypes
import tempfile
from datetime import datetime
from pathlib import Path
from typing import List, Optional
from uuid import UUID, uuid4

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
)
from fastapi.responses import FileResponse, Response, StreamingResponse
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from db.session import engine, get_session
from models.artefacts import ActionItem, Decision, OpenQuestion
from models.meeting import DomainPreset, Meeting, MeetingStatus
from models.speaker import Speaker
from models.transcript import Summary, TranscriptSegment
from pipeline.orchestrator import process_meeting
from services.validation import ValidationError, validate_audio_file


router = APIRouter(prefix="/meetings", tags=["meetings"])

AUDIO_STORAGE_DIR = Path.home() / ".amie" / "audio"
AUDIO_STORAGE_DIR.mkdir(parents=True, exist_ok=True)

_event_queues: dict[UUID, asyncio.Queue] = {}


class SummaryUpdate(BaseModel):
    text: str


class DecisionUpdate(BaseModel):
    text: str


class ActionItemUpdate(BaseModel):
    task: Optional[str] = None
    owner: Optional[str] = None
    deadline: Optional[str] = None
    status: Optional[str] = None


class OpenQuestionUpdate(BaseModel):
    text: Optional[str] = None
    is_resolved: Optional[bool] = None


class SpeakerRename(BaseModel):
    from_: str = Field(alias="from")
    to: str
    model_config = {"populate_by_name": True}


def get_event_queue(meeting_id: UUID) -> asyncio.Queue:
    if meeting_id not in _event_queues:
        _event_queues[meeting_id] = asyncio.Queue()
    return _event_queues[meeting_id]


async def push_event(meeting_id: UUID, event: dict) -> None:
    queue = get_event_queue(meeting_id)
    await queue.put(event)


def _speaker_names(session: Session, meeting_id: UUID) -> dict[UUID, str]:
    speakers = session.exec(
        select(Speaker).where(Speaker.meeting_id == meeting_id)
    ).all()
    return {s.id: (s.assigned_name or s.anonymous_label) for s in speakers}


@router.get("/", response_model=List[Meeting])
def list_meetings(session: Session = Depends(get_session)):
    return session.exec(
        select(Meeting).order_by(Meeting.uploaded_at.desc())
    ).all()


@router.get("/{meeting_id}", response_model=Meeting)
def get_meeting(meeting_id: UUID, session: Session = Depends(get_session)):
    meeting = session.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    return meeting


@router.post("/upload", response_model=Meeting)
async def upload_meeting(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    domain_preset: DomainPreset = Form(DomainPreset.GENERAL),
    session: Session = Depends(get_session),
):
    temp_file = tempfile.NamedTemporaryFile(delete=False, suffix=file.filename)
    try:
        contents = await file.read()
        temp_file.write(contents)
        temp_file.close()
        temp_path = Path(temp_file.name)

        try:
            metadata = validate_audio_file(temp_path, size_bytes=len(contents))
        except ValidationError as e:
            raise HTTPException(status_code=400, detail=str(e))

        meeting_id = uuid4()
        final_path = AUDIO_STORAGE_DIR / f"{meeting_id}_{file.filename}"
        temp_path.rename(final_path)

        meeting = Meeting(
            id=meeting_id,
            filename=file.filename,
            audio_path=str(final_path),
            duration_seconds=metadata["duration_seconds"],
            status=MeetingStatus.PENDING,
            domain_preset=domain_preset,
        )
        session.add(meeting)
        session.commit()
        session.refresh(meeting)

        background_tasks.add_task(process_meeting, meeting.id)
        return meeting
    finally:
        if Path(temp_file.name).exists():
            Path(temp_file.name).unlink()


@router.get("/{meeting_id}/events")
async def meeting_events(meeting_id: UUID):
    queue = get_event_queue(meeting_id)

    async def event_generator():
        with Session(engine) as session:
            meeting = session.get(Meeting, meeting_id)
            if meeting:
                status_value = (
                    meeting.status.value
                    if hasattr(meeting.status, "value")
                    else meeting.status
                )
                initial_event = {
                    "status": status_value,
                    "stage": "reconnected" if meeting.status == MeetingStatus.PROCESSING else "init",
                    "message": "Reconnected to processing" if meeting.status == MeetingStatus.PROCESSING else "Connected",
                }
                yield f"data: {json.dumps(initial_event)}\n\n"

                if meeting.status in (MeetingStatus.READY, MeetingStatus.FAILED):
                    final_event = {
                        "status": status_value,
                        "stage": "complete" if meeting.status == MeetingStatus.READY else "error",
                        "progress": 1.0 if meeting.status == MeetingStatus.READY else None,
                        "error": meeting.error_message,
                    }
                    yield f"data: {json.dumps(final_event)}\n\n"
                    return

        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=10.0)
                yield f"data: {json.dumps(event)}\n\n"
                if event.get("status") in ("ready", "failed"):
                    return
            except asyncio.TimeoutError:
                yield f"data: {json.dumps({'stage': 'keepalive'})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/{meeting_id}/transcript")
def get_transcript(meeting_id: UUID, session: Session = Depends(get_session)):
    meeting = session.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    segments = session.exec(
        select(TranscriptSegment)
        .where(TranscriptSegment.meeting_id == meeting_id)
        .order_by(TranscriptSegment.start_time)
    ).all()
    names = _speaker_names(session, meeting_id)

    return [
        {
            "id": str(s.id),
            "speaker": names.get(s.speaker_id, "Unknown"),
            "start_time": s.start_time,
            "end_time": s.end_time,
            "text": s.text,
            "is_edited": s.is_edited,
        }
        for s in segments
    ]


@router.get("/{meeting_id}/summary")
def get_summary(meeting_id: UUID, session: Session = Depends(get_session)):
    summary = session.get(Summary, meeting_id)
    if not summary:
        return {"text": "", "is_edited": False}
    return {"text": summary.text, "is_edited": summary.is_edited}


@router.get("/{meeting_id}/decisions")
def get_decisions(meeting_id: UUID, session: Session = Depends(get_session)):
    rows = session.exec(
        select(Decision).where(Decision.meeting_id == meeting_id)
    ).all()
    return [{"id": str(r.id), "text": r.text, "is_edited": r.is_edited} for r in rows]


@router.get("/{meeting_id}/action-items")
def get_action_items(meeting_id: UUID, session: Session = Depends(get_session)):
    rows = session.exec(
        select(ActionItem).where(ActionItem.meeting_id == meeting_id)
    ).all()
    return [
        {
            "id": str(r.id),
            "task": r.task,
            "owner": r.owner,
            "deadline": r.deadline.isoformat() if r.deadline else None,
            "status": r.status.value if hasattr(r.status, "value") else r.status,
            "is_edited": r.is_edited,
        }
        for r in rows
    ]


@router.get("/{meeting_id}/open-questions")
def get_open_questions(meeting_id: UUID, session: Session = Depends(get_session)):
    rows = session.exec(
        select(OpenQuestion).where(OpenQuestion.meeting_id == meeting_id)
    ).all()
    return [
        {
            "id": str(r.id),
            "text": r.text,
            "is_resolved": r.is_resolved,
            "is_edited": r.is_edited,
        }
        for r in rows
    ]


@router.patch("/{meeting_id}/summary")
def update_summary(
    meeting_id: UUID,
    payload: SummaryUpdate,
    session: Session = Depends(get_session),
):
    summary = session.get(Summary, meeting_id)
    if summary is None:
        summary = Summary(meeting_id=meeting_id, text=payload.text, is_edited=True)
    else:
        summary.text = payload.text
        summary.is_edited = True
    session.add(summary)
    session.commit()
    session.refresh(summary)
    return {"text": summary.text, "is_edited": summary.is_edited}


@router.patch("/{meeting_id}/decisions/{decision_id}")
def update_decision(
    meeting_id: UUID,
    decision_id: UUID,
    payload: DecisionUpdate,
    session: Session = Depends(get_session),
):
    d = session.get(Decision, decision_id)
    if not d or d.meeting_id != meeting_id:
        raise HTTPException(status_code=404, detail="Decision not found")
    d.text = payload.text
    d.is_edited = True
    session.add(d)
    session.commit()
    session.refresh(d)
    return {"id": str(d.id), "text": d.text, "is_edited": d.is_edited}


@router.delete("/{meeting_id}/decisions/{decision_id}", status_code=204)
def delete_decision(
    meeting_id: UUID,
    decision_id: UUID,
    session: Session = Depends(get_session),
):
    d = session.get(Decision, decision_id)
    if not d or d.meeting_id != meeting_id:
        raise HTTPException(status_code=404, detail="Decision not found")
    session.delete(d)
    session.commit()


@router.patch("/{meeting_id}/action-items/{item_id}")
def update_action_item(
    meeting_id: UUID,
    item_id: UUID,
    payload: ActionItemUpdate,
    session: Session = Depends(get_session),
):
    a = session.get(ActionItem, item_id)
    if not a or a.meeting_id != meeting_id:
        raise HTTPException(status_code=404, detail="Action item not found")

    if payload.task is not None:
        a.task = payload.task
    if payload.owner is not None:
        a.owner = payload.owner or None
    if payload.status is not None:
        a.status = payload.status
    if payload.deadline is not None:
        if payload.deadline.strip() == "":
            a.deadline = None
        else:
            try:
                a.deadline = datetime.fromisoformat(payload.deadline)
            except ValueError:
                a.deadline = None
    a.is_edited = True
    session.add(a)
    session.commit()
    session.refresh(a)
    return {
        "id": str(a.id),
        "task": a.task,
        "owner": a.owner,
        "deadline": a.deadline.isoformat() if a.deadline else None,
        "status": a.status.value if hasattr(a.status, "value") else a.status,
        "is_edited": a.is_edited,
    }


@router.delete("/{meeting_id}/action-items/{item_id}", status_code=204)
def delete_action_item(
    meeting_id: UUID,
    item_id: UUID,
    session: Session = Depends(get_session),
):
    a = session.get(ActionItem, item_id)
    if not a or a.meeting_id != meeting_id:
        raise HTTPException(status_code=404, detail="Action item not found")
    session.delete(a)
    session.commit()


@router.patch("/{meeting_id}/open-questions/{question_id}")
def update_open_question(
    meeting_id: UUID,
    question_id: UUID,
    payload: OpenQuestionUpdate,
    session: Session = Depends(get_session),
):
    q = session.get(OpenQuestion, question_id)
    if not q or q.meeting_id != meeting_id:
        raise HTTPException(status_code=404, detail="Open question not found")
    if payload.text is not None:
        q.text = payload.text
    if payload.is_resolved is not None:
        q.is_resolved = payload.is_resolved
    q.is_edited = True
    session.add(q)
    session.commit()
    session.refresh(q)
    return {
        "id": str(q.id),
        "text": q.text,
        "is_resolved": q.is_resolved,
        "is_edited": q.is_edited,
    }


@router.delete("/{meeting_id}/open-questions/{question_id}", status_code=204)
def delete_open_question(
    meeting_id: UUID,
    question_id: UUID,
    session: Session = Depends(get_session),
):
    q = session.get(OpenQuestion, question_id)
    if not q or q.meeting_id != meeting_id:
        raise HTTPException(status_code=404, detail="Open question not found")
    session.delete(q)
    session.commit()


@router.patch("/{meeting_id}/speakers")
def rename_speaker(
    meeting_id: UUID,
    payload: SpeakerRename,
    session: Session = Depends(get_session),
):
    speaker = session.exec(
        select(Speaker).where(
            Speaker.meeting_id == meeting_id,
            (Speaker.anonymous_label == payload.from_) | (Speaker.assigned_name == payload.from_),
        )
    ).first()
    if not speaker:
        raise HTTPException(status_code=404, detail=f"Speaker '{payload.from_}' not found")
    speaker.assigned_name = payload.to
    session.add(speaker)
    session.commit()
    return {
        "ok": True,
        "speaker_id": str(speaker.id),
        "assigned_name": speaker.assigned_name,
    }


@router.get("/{meeting_id}/audio")
def get_audio(meeting_id: UUID, session: Session = Depends(get_session)):
    meeting = session.get(Meeting, meeting_id)
    if not meeting or not meeting.audio_path:
        raise HTTPException(status_code=404, detail="Audio not available")
    path = Path(meeting.audio_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Audio file missing from disk")
    mime, _ = mimetypes.guess_type(str(path))
    return FileResponse(path, media_type=mime or "audio/mpeg", filename=path.name)


def _render_markdown(
    meeting,
    summary,
    decisions,
    actions,
    questions,
    segments,
    speaker_names,
    include_transcript,
    include_artefacts,
):
    lines: list[str] = []
    lines.append(f"# {Path(meeting.filename).stem}")
    lines.append("")
    if meeting.uploaded_at:
        lines.append(f"**Date:** {meeting.uploaded_at.strftime('%Y-%m-%d %H:%M')}")
    lines.append(f"**Duration:** {int(meeting.duration_seconds // 60)} min")
    lines.append(f"**Speakers:** {', '.join(speaker_names.values()) or '—'}")
    lines.append("")

    if summary and summary.text:
        lines.append("## Summary")
        lines.append("")
        lines.append(summary.text.strip())
        lines.append("")

    if include_artefacts:
        if decisions:
            lines.append("## Decisions")
            lines.append("")
            for i, d in enumerate(decisions, 1):
                lines.append(f"{i}. {d.text}")
            lines.append("")

        if actions:
            lines.append("## Action items")
            lines.append("")
            for a in actions:
                status = a.status.value if hasattr(a.status, "value") else a.status
                owner = a.owner or "—"
                deadline = a.deadline.strftime("%Y-%m-%d") if a.deadline else "—"
                lines.append(f"- [ ] {a.task} — **{owner}** — {deadline} — _{status}_")
            lines.append("")

        if questions:
            lines.append("## Open questions")
            lines.append("")
            for q in questions:
                mark = "resolved" if q.is_resolved else "open"
                lines.append(f"- {q.text} _({mark})_")
            lines.append("")

    if include_transcript and segments:
        lines.append("## Transcript")
        lines.append("")
        for seg in segments:
            mm = int(seg.start_time // 60)
            ss = int(seg.start_time % 60)
            speaker = speaker_names.get(seg.speaker_id, "Unknown")
            lines.append(f"`{mm:02d}:{ss:02d}` **{speaker}:** {seg.text}")
        lines.append("")

    return "\n".join(lines)


@router.get("/{meeting_id}/export")
def export_meeting(
    meeting_id: UUID,
    format: str = Query("markdown", pattern="^(markdown|json)$"),
    include_transcript: bool = True,
    include_artefacts: bool = True,
    session: Session = Depends(get_session),
):
    meeting = session.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    summary = session.get(Summary, meeting_id)
    decisions = session.exec(
        select(Decision).where(Decision.meeting_id == meeting_id)
    ).all()
    actions = session.exec(
        select(ActionItem).where(ActionItem.meeting_id == meeting_id)
    ).all()
    questions = session.exec(
        select(OpenQuestion).where(OpenQuestion.meeting_id == meeting_id)
    ).all()
    segments = session.exec(
        select(TranscriptSegment)
        .where(TranscriptSegment.meeting_id == meeting_id)
        .order_by(TranscriptSegment.start_time)
    ).all()
    speaker_names = _speaker_names(session, meeting_id)

    base = Path(meeting.filename).stem

    if format == "markdown":
        content = _render_markdown(
            meeting,
            summary,
            decisions,
            actions,
            questions,
            segments,
            speaker_names,
            include_transcript,
            include_artefacts,
        )
        return Response(
            content=content,
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{base}.md"'},
        )

    data: dict = {
        "meeting": {
            "id": str(meeting.id),
            "filename": meeting.filename,
            "uploaded_at": meeting.uploaded_at.isoformat() if meeting.uploaded_at else None,
            "duration_seconds": meeting.duration_seconds,
        },
        "summary": {"text": summary.text, "is_edited": summary.is_edited} if summary else None,
    }
    if include_artefacts:
        data["decisions"] = [
            {"id": str(d.id), "text": d.text, "is_edited": d.is_edited} for d in decisions
        ]
        data["action_items"] = [
            {
                "id": str(a.id),
                "task": a.task,
                "owner": a.owner,
                "deadline": a.deadline.isoformat() if a.deadline else None,
                "status": a.status.value if hasattr(a.status, "value") else a.status,
                "is_edited": a.is_edited,
            }
            for a in actions
        ]
        data["open_questions"] = [
            {
                "id": str(q.id),
                "text": q.text,
                "is_resolved": q.is_resolved,
                "is_edited": q.is_edited,
            }
            for q in questions
        ]
    if include_transcript:
        data["transcript"] = [
            {
                "id": str(s.id),
                "start_time": s.start_time,
                "end_time": s.end_time,
                "speaker": speaker_names.get(s.speaker_id, "Unknown"),
                "text": s.text,
            }
            for s in segments
        ]

    content = json.dumps(data, indent=2, ensure_ascii=False)
    return Response(
        content=content,
        media_type="application/json; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{base}.json"'},
    )