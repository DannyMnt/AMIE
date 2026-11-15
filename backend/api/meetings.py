from typing import List
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File, Form
from sqlmodel import Session, select

from models.speaker import Speaker
from models.transcript import TranscriptSegment
from models.transcript import TranscriptSegment
from pipeline.orchestrator import process_meeting
from db.session import get_session, engine
from models.meeting import Meeting, DomainPreset, MeetingStatus
from services.validation import validate_audio_file, ValidationError
import tempfile
from pathlib import Path
from uuid import uuid4
from fastapi.responses import StreamingResponse
import asyncio
import json

router = APIRouter(prefix="/meetings", tags=["meetings"])
_event_queues: dict[UUID, asyncio.Queue] = {}

AUDIO_STORAGE_DIR = Path.home() / ".amie" / "audio"
AUDIO_STORAGE_DIR.mkdir(parents=True, exist_ok=True)

def get_event_queue(meeting_id: UUID) -> asyncio.Queue:
    if meeting_id not in _event_queues:
        _event_queues[meeting_id] = asyncio.Queue()
    return _event_queues[meeting_id]

async def push_event(meeting_id: UUID, event: dict) -> None:
    queue = get_event_queue(meeting_id)
    await queue.put(event)

@router.get("/{meeting_id}/events")
async def meeting_events(meeting_id: UUID):
    """Stream processing events for a meeting via Server-Sent Events."""
    queue = get_event_queue(meeting_id)

    async def event_generator():
        with Session(engine) as session:
            meeting = session.get(Meeting, meeting_id)
            if meeting:
                status_value = meeting.status.value if hasattr(meeting.status, "value") else meeting.status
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
                # Send a real keepalive event, not a comment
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

@router.get("/", response_model=List[Meeting])
def list_meetings(session: Session = Depends(get_session)):
    """Return all meetings, newest first."""
    meetings = session.exec(
        select(Meeting).order_by(Meeting.uploaded_at.desc())
    ).all()
    return meetings


@router.get("/{meeting_id}", response_model=Meeting)
def get_meeting(meeting_id: UUID, session: Session = Depends(get_session)):
    """Return a single meeting by ID."""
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


@router.get("/{meeting_id}/transcript")
def get_transcript(meeting_id: UUID, session: Session = Depends(get_session)):
    """Return all transcript segments for a meeting, with speaker info."""
    meeting = session.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    segments = session.exec(
        select(TranscriptSegment)
        .where(TranscriptSegment.meeting_id == meeting_id)
        .order_by(TranscriptSegment.start_time)
    ).all()

    speakers = session.exec(
        select(Speaker).where(Speaker.meeting_id == meeting_id)
    ).all()
    speaker_names = {s.id: (s.assigned_name or s.anonymous_label) for s in speakers}

    return [
        {
            "id": str(s.id),
            "speaker": speaker_names.get(s.speaker_id, "Unknown"),
            "start_time": s.start_time,
            "end_time": s.end_time,
            "text": s.text,
            "is_edited": s.is_edited,
        }
        for s in segments
    ]   