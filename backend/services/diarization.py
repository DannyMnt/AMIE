from functools import lru_cache
from pathlib import Path

from loguru import logger
from pyannote.audio import Pipeline
from pydantic import BaseModel
from pyannote.audio.pipelines.utils.hook import ProgressHook


DEFAULT_MODEL = "pyannote/speaker-diarization-3.1"


class SpeakerTurn(BaseModel):
    """A single speaker turn from diarization."""
    start_time: float
    end_time: float
    speaker_label: str  # "Speaker_01", "Speaker_02", …


@lru_cache(maxsize=2)
def _load_pipeline(model_name: str) -> Pipeline:
    logger.info(f"Loading diarization pipeline: {model_name}")
    pipeline = Pipeline.from_pretrained(model_name)
    return pipeline


def diarize_file(
    audio_path: Path,
    min_speakers: int | None = None,
    max_speakers: int | None = None,
) -> list[SpeakerTurn]:
    logger.info(f"Diarizing {audio_path.name}")
    pipeline = _load_pipeline(DEFAULT_MODEL)

    kwargs = {}
    if min_speakers is not None:
        kwargs["min_speakers"] = min_speakers
    if max_speakers is not None:
        kwargs["max_speakers"] = max_speakers

    with ProgressHook() as hook:
        diarization = pipeline(str(audio_path), hook=hook, **kwargs)

    diarization = pipeline(str(audio_path), **kwargs)

    seen_labels: dict[str, str] = {}
    turns: list[SpeakerTurn] = []

    for segment, _, speaker in diarization.itertracks(yield_label=True):
        if speaker not in seen_labels:
            seen_labels[speaker] = f"Speaker_{len(seen_labels) + 1:02d}"
        turns.append(SpeakerTurn(
            start_time=segment.start,
            end_time=segment.end,
            speaker_label=seen_labels[speaker],
        ))

    logger.info(
        f"Diarization found {len(seen_labels)} distinct speakers "
        f"across {len(turns)} turns"
    )
    return turns