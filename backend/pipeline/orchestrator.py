"""
Pipeline orchestrator — runs the full processing pipeline for a meeting.

Current implementation includes Whisper transcription and persistence.
Diarization, LLM extraction, and PII detection will be added in subsequent iterations.

Called as a FastAPI BackgroundTask after a successful upload. Pushes
progress events to the SSE event queue so the frontend can display real-time
status updates without polling.
"""
from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from loguru import logger
from sqlmodel import Session

from db.session import engine
from models.meeting import Meeting, MeetingStatus
from models.speaker import Speaker, NameSource
from models.transcript import TranscriptSegment
from services.transcription import transcribe_file


# ---------------------------------------------------------------------------
# Event pushing (SSE)
# ---------------------------------------------------------------------------
# The orchestrator pushes progress events to an in-memory queue consumed by
# the SSE endpoint. Because the orchestrator runs in a background thread
# (synchronous), and the queue lives in the main asyncio event loop, we need
# a small bridge to schedule the async put() safely from the thread.
# If the event loop or push function isn't available (e.g. during unit tests),
# event pushes are silently dropped.


def _safe_push_event(meeting_id: UUID, event: dict) -> None:
    """
    Push an event to the SSE queue without crashing the orchestrator if the
    SSE infrastructure isn't available (e.g. in tests or if the module
    hasn't been imported yet).
    """
    try:
        from api.meetings import push_event  # local import avoids circular dependency
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
        if loop.is_running():
            asyncio.run_coroutine_threadsafe(push_event(meeting_id, event), loop)
        else:
            loop.run_until_complete(push_event(meeting_id, event))
    except Exception as e:
        logger.debug(f"Could not push event for meeting {meeting_id}: {e}")


# ---------------------------------------------------------------------------
# Pipeline stages
# ---------------------------------------------------------------------------


def _run_transcription(meeting: Meeting) -> list:
    """Stage 1: transcribe the audio file using Whisper."""
    logger.info(f"[{meeting.id}] Stage: transcription")
    _safe_push_event(meeting.id, {
        "status": "processing",
        "stage": "transcription",
        "progress": 0.1,
        "message": "Transcribing audio…",
    })
    audio_path = Path(meeting.audio_path)
    segments = transcribe_file(audio_path)
    logger.info(f"[{meeting.id}] Transcription produced {len(segments)} segments")
    return segments


def _persist_transcript(
    session: Session, meeting: Meeting, segments: list
) -> Speaker:
    """
    Stage 2: persist the transcript segments to the database.
    Creates a placeholder speaker for all segments until diarization is added.
    """
    logger.info(f"[{meeting.id}] Stage: persistence")
    _safe_push_event(meeting.id, {
        "status": "processing",
        "stage": "persistence",
        "progress": 0.8,
        "message": "Saving transcript…",
    })

    # Placeholder speaker (replace with real diarization output once implemented)
    speaker = Speaker(
        id=uuid4(),
        meeting_id=meeting.id,
        anonymous_label="Speaker_01",
        assigned_name=None,
        name_source=NameSource.UNASSIGNED,
    )
    session.add(speaker)
    session.flush()

    for seg in segments:
        session.add(TranscriptSegment(
            id=uuid4(),
            meeting_id=meeting.id,
            speaker_id=speaker.id,
            start_time=seg.start_time,
            end_time=seg.end_time,
            text=seg.text,
            confidence=seg.confidence,
            is_edited=False,
        ))
    return speaker


# ---------------------------------------------------------------------------
# Orchestrator entry point
# ---------------------------------------------------------------------------


def process_meeting(meeting_id: UUID) -> None:
    """
    Run the full processing pipeline for a meeting.
    Called as a background task after an audio file is uploaded.
    """
    logger.info(f"[{meeting_id}] Pipeline started")
    started_at = time.perf_counter()

    with Session(engine) as session:
        meeting = session.get(Meeting, meeting_id)
        if not meeting:
            logger.error(f"[{meeting_id}] Meeting not found in database")
            return

        # Mark as processing
        meeting.status = MeetingStatus.PROCESSING
        session.add(meeting)
        session.commit()
        session.refresh(meeting)

        _safe_push_event(meeting_id, {
            "status": "processing",
            "stage": "init",
            "progress": 0.0,
            "message": "Starting pipeline…",
        })

        try:
            # Stage 1: Transcription
            segments = _run_transcription(meeting)

            if not segments:
                raise RuntimeError(
                    "Transcription produced zero segments. "
                    "The audio file may be silent or unreadable."
                )

            # Stage 2: Persist transcript
            _persist_transcript(session, meeting, segments)

            # TODO (Sprint C3): Stage 3 — Diarization (pyannote)
            # TODO (Sprint C3): Stage 4 — Segment merging
            # TODO (Sprint C4): Stage 5 — Chunking
            # TODO (Sprint C4): Stage 6 — Prompt management
            # TODO (Sprint C4): Stage 7 — LLM extraction
            # TODO (Sprint C4): Stage 8 — Output validation
            # TODO (Sprint C4): Stage 9 — PII detection
            # TODO (Sprint C4): Stage 10 — Speaker name resolution

            # Finalise
            meeting.status = MeetingStatus.READY
            meeting.processed_at = datetime.now(timezone.utc)
            meeting.processing_duration_s = time.perf_counter() - started_at
            meeting.models_used = {"whisper": "small"}
            session.add(meeting)
            session.commit()

            logger.info(
                f"[{meeting_id}] Pipeline completed in "
                f"{meeting.processing_duration_s:.1f}s"
            )
            _safe_push_event(meeting_id, {
                "status": "ready",
                "stage": "complete",
                "progress": 1.0,
                "message": "Done",
                "duration_s": meeting.processing_duration_s,
            })

        except Exception as e:
            logger.exception(f"[{meeting_id}] Pipeline failed")
            meeting.status = MeetingStatus.FAILED
            meeting.error_message = str(e)
            meeting.processing_duration_s = time.perf_counter() - started_at
            session.add(meeting)
            session.commit()

            _safe_push_event(meeting_id, {
                "status": "failed",
                "stage": "error",
                "progress": None,
                "error": str(e),
            })