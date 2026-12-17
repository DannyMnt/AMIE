import asyncio
import time
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID, uuid4

from loguru import logger
from sqlmodel import Session

from db.session import engine
from models.artefacts import ActionItem, Decision, OpenQuestion
from models.meeting import Meeting, MeetingStatus
from models.speaker import NameSource, Speaker
from models.transcript import Summary, TranscriptSegment
from pipeline.extract import ExtractionResult, extract_artefacts
from pipeline.merge import AttributedSegmentDTO, merge
from services.diarization import SpeakerTurn, diarize_file
from services.pii_scanner import scan_text
from services.transcription import TranscriptSegmentDTO, transcribe_file
from models.pii import PIISource

def _safe_push_event(meeting_id: UUID, event: dict) -> None:
    try:
        from api.meetings import push_event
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


def _run_transcription(meeting: Meeting) -> list[TranscriptSegmentDTO]:
    logger.info(f"[{meeting.id}] Stage: transcription")
    _safe_push_event(meeting.id, {
        "status": "processing",
        "stage": "transcription",
        "progress": 0.1,
        "message": "Transcribing audio…",
    })
    segments = transcribe_file(Path(meeting.audio_path))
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
    return merge(segments, turns)


def _run_extraction(
    meeting: Meeting,
    attributed: list[AttributedSegmentDTO],
) -> ExtractionResult:
    logger.info(f"[{meeting.id}] Stage: extraction")
    _safe_push_event(meeting.id, {
        "status": "processing",
        "stage": "extraction",
        "progress": 0.85,
        "message": "Extracting artefacts with local LLM…",
    })
    return extract_artefacts(attributed, domain_preset=meeting.domain_preset.value)


def _persist(
    session: Session,
    meeting: Meeting,
    attributed: list[AttributedSegmentDTO],
) -> None:
    logger.info(f"[{meeting.id}] Stage: persistence")
    _safe_push_event(meeting.id, {
        "status": "processing",
        "stage": "persistence",
        "progress": 0.9,
        "message": "Saving transcript and speakers…",
    })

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


def _persist_artefacts(
    session: Session,
    meeting: Meeting,
    extraction: ExtractionResult,
) -> None:
    logger.info(f"[{meeting.id}] Persisting extracted artefacts")

    if extraction.summary:
        session.add(Summary(
            meeting_id=meeting.id,
            text=extraction.summary,
            is_edited=False,
        ))

    for d in extraction.decisions:
        session.add(Decision(
            id=uuid4(),
            meeting_id=meeting.id,
            text=d.text,
            supporting_segment_ids=[],
            is_user_added=False,
            is_edited=False,
        ))

    for a in extraction.action_items:
        session.add(ActionItem(
            id=uuid4(),
            meeting_id=meeting.id,
            task=a.task,
            owner=a.owner,
            deadline=a.deadline,
            supporting_segment_ids=[],
            is_user_added=False,
            is_edited=False,
        ))

    for q in extraction.open_questions:
        session.add(OpenQuestion(
            id=uuid4(),
            meeting_id=meeting.id,
            text=q.text,
            supporting_segment_ids=[],
            is_resolved=False,
            is_user_added=False,
            is_edited=False,
        ))


def _scan_for_pii(
    session: Session,
    meeting_id: UUID,
    extraction: ExtractionResult,
) -> int:
    count = 0
    if extraction.summary:
        for f in scan_text(meeting_id, PIISource.SUMMARY, extraction.summary):
            session.add(f)
            count += 1
    for d in extraction.decisions:
        for f in scan_text(meeting_id, PIISource.DECISION, d.text):
            session.add(f)
            count += 1
    for a in extraction.action_items:
        combined = f"{a.task or ''} {a.owner or ''}".strip()
        for f in scan_text(meeting_id, PIISource.ACTION_ITEM, combined):
            session.add(f)
            count += 1
    for q in extraction.open_questions:
        for f in scan_text(meeting_id, PIISource.OPEN_QUESTION, q.text):
            session.add(f)
            count += 1
    return count


def process_meeting(meeting_id: UUID) -> None:
    logger.info(f"[{meeting_id}] Pipeline started")
    started_at = time.perf_counter()

    with Session(engine) as session:
        meeting = session.get(Meeting, meeting_id)
        if not meeting:
            logger.error(f"[{meeting_id}] Meeting not found in database")
            return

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

            extraction = _run_extraction(meeting, attributed)
            _persist_artefacts(session, meeting, extraction)

            _safe_push_event(meeting_id, {
                "status": "processing",
                "stage": "pii_scan",
                "progress": 0.95,
                "message": "Scanning for sensitive information…",
            })
            flag_count = _scan_for_pii(session, meeting.id, extraction)
            logger.info(f"[{meeting_id}] PII scan: {flag_count} flags")

            meeting.status = MeetingStatus.READY
            meeting.processed_at = datetime.now(timezone.utc)
            meeting.processing_duration_s = time.perf_counter() - started_at
            meeting.models_used = {
                "whisper": "small",
                "diarization": "pyannote/speaker-diarization-3.1",
                "llm": "qwen2.5:7b",
                "pii": "presidio-analyzer",
            }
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
