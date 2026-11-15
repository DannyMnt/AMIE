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
from pipeline.merge import merge, AttributedSegmentDTO
from services.transcription import transcribe_file, TranscriptSegmentDTO
from services.diarization import diarize_file, SpeakerTurn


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

def _run_diarization(meeting: Meeting) -> list[SpeakerTurn]:
    logger.info(f"[{meeting.id}] Stage: diarization")
    _safe_push_event(meeting.id, {
        "status": "processing", 
        "stage": "diarization",
        "progress": 0.5,
        "message": "Identifying speakers…",
    })
    turns = diarize_file(Path(meeting.audio_path))
    logger.info(f"[{meeting.id}] Diarization produced {len(turns)} turns")
    return turns

def _run_merge(
    meeting: Meeting,
    segments: list[TranscriptSegmentDTO],
    turns: list[SpeakerTurn],
) -> list[AttributedSegmentDTO]:
    logger.info(f"[{meeting.id}] Stage: merging")
    _safe_push_event(meeting.id, {
        "status": "processing", 
        "stage": "merging",
        "progress": 0.75, 
        "message": "Attributing segments to speakers…",
    })
    attributed = merge(segments, turns)
    return attributed

def _persist(
    session: Session,
    meeting: Meeting,
    attributed: list[AttributedSegmentDTO],
) -> None:
    """Create Speaker rows (one per detected speaker) and TranscriptSegment rows."""
    logger.info(f"[{meeting.id}] Stage: persistence")
    _safe_push_event(meeting.id, {
        "status": "processing", "stage": "persistence",
        "progress": 0.9, "message": "Saving transcript and speakers…",
    })

    # Create one Speaker row per distinct anonymous label
    distinct_labels = sorted({seg.speaker_label for seg in attributed})
    speaker_id_by_label: dict[str, UUID] = {}
    for label in distinct_labels:
        speaker = Speaker(
            id=uuid4(),
            meeting_id=meeting.id,
            anonymous_label=label,
            assigned_name=None,
            name_source=NameSource.UNASSIGNED,
        )
        session.add(speaker)
        session.flush()
        speaker_id_by_label[label] = speaker.id

    # Persist transcript segments, each linked to its speaker
    for seg in attributed:
        session.add(TranscriptSegment(
            id=uuid4(),
            meeting_id=meeting.id,
            speaker_id=speaker_id_by_label[seg.speaker_label],
            start_time=seg.start_time,
            end_time=seg.end_time,
            text=seg.text,
            confidence=seg.confidence,
            is_edited=False,
        ))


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
            segments = _run_transcription(meeting)

            if not segments:
                raise RuntimeError(
                    "Transcription produced zero segments. "
                    "The audio file may be silent or unreadable."
                )

            turns = _run_diarization(meeting)

            attributed = _run_merge(meeting, segments, turns)

            _persist(session, meeting, attributed)
            
            meeting.status = MeetingStatus.READY
            meeting.processed_at = datetime.now(timezone.utc)
            meeting.processing_duration_s = time.perf_counter() - started_at
            meeting.models_used = {
                "whisper": "small",
                "diarization": "pyannote/speaker-diarization-3.1",
            }
            session.add(meeting)
            session.commit()

            logger.info(
                f"[{meeting_id}] Pipeline completed in "
                f"{meeting.processing_duration_s:.1f}s"
            )
            _safe_push_event(meeting_id, {
                "status": "ready", "stage": "complete",
                "progress": 1.0, "message": "Done",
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
                "status": "failed", "stage": "error",
                "progress": None, "error": str(e),
            })