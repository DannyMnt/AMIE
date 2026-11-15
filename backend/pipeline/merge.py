"""
Segment merger — aligns Whisper transcript segments with pyannote speaker turns.

Each Whisper segment is attributed to the speaker whose turn has the greatest
temporal overlap with the segment.
"""
from loguru import logger
from pydantic import BaseModel

from services.transcription import TranscriptSegmentDTO
from services.diarization import SpeakerTurn


class AttributedSegmentDTO(BaseModel):
    """A transcript segment with its speaker label attached."""
    start_time: float
    end_time: float
    text: str
    confidence: float | None
    speaker_label: str  # "Speaker_01", etc.


def _overlap_seconds(a_start: float, a_end: float, b_start: float, b_end: float) -> float:
    """Compute temporal overlap between two intervals in seconds."""
    return max(0.0, min(a_end, b_end) - max(a_start, b_start))


def _best_matching_speaker(
    seg_start: float,
    seg_end: float,
    turns: list[SpeakerTurn],
    default: str,
) -> str:
    """Find the speaker whose turn overlaps the given segment most."""
    best_speaker = default
    best_overlap = 0.0
    for turn in turns:
        overlap = _overlap_seconds(seg_start, seg_end, turn.start_time, turn.end_time)
        if overlap > best_overlap:
            best_overlap = overlap
            best_speaker = turn.speaker_label
    return best_speaker


def merge(
    segments: list[TranscriptSegmentDTO],
    turns: list[SpeakerTurn],
) -> list[AttributedSegmentDTO]:
    """
    Attach a speaker label to each transcript segment based on temporal overlap
    with the diarization output.
    """
    if not turns:
        logger.warning("No speaker turns provided — attributing all to Speaker_01")
        default_speaker = "Speaker_01"
    else:
        default_speaker = turns[0].speaker_label

    attributed = [
        AttributedSegmentDTO(
            start_time=seg.start_time,
            end_time=seg.end_time,
            text=seg.text,
            confidence=seg.confidence,
            speaker_label=_best_matching_speaker(
                seg.start_time, seg.end_time, turns, default_speaker
            ),
        )
        for seg in segments
    ]

    distinct = len({s.speaker_label for s in attributed})
    logger.info(
        f"Merged {len(segments)} transcript segments with diarization: "
        f"{distinct} distinct speakers in attributed output"
    )
    return attributed