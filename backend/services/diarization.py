import os
import time
from functools import lru_cache
from pathlib import Path
from typing import Optional

import psutil
import torch
from loguru import logger
from pyannote.audio import Pipeline
from pyannote.audio.pipelines.utils.hook import ProgressHook
from pydantic import BaseModel


DEFAULT_MODEL = "pyannote/speaker-diarization-3.1"


class SpeakerTurn(BaseModel):
    start_time: float
    end_time: float
    speaker_label: str

def _get_physical_core_count() -> int:
    try:
        physical = psutil.cpu_count(logical=False)
        if physical is None or physical < 1:
            physical = max(1, (os.cpu_count() or 4) // 2)
    except Exception:
        physical = max(1, (os.cpu_count() or 4) // 2)
    return physical


def _get_optimal_thread_count() -> int:
    physical = _get_physical_core_count()
    return min(16, max(1, physical - 1))


def _get_optimal_batch_size(threads: int) -> int:
    return max(8, min(64, threads * 4))

@lru_cache(maxsize=2)
def _load_pipeline(model_name: str) -> Pipeline:
    threads = _get_optimal_thread_count()
    batch_size = _get_optimal_batch_size(threads)

    logger.info(
        f"Loading diarization pipeline: {model_name} "
        f"(threads={threads}, batch_size={batch_size})"
    )

    torch.set_num_threads(threads)
    torch.set_num_interop_threads(max(1, threads // 4))

    pipeline = Pipeline.from_pretrained(model_name)
    pipeline.segmentation_batch_size = batch_size
    pipeline.embedding_batch_size = batch_size

    return pipeline

def diarize_file(
    audio_path: Path,
    min_speakers: Optional[int] = None,
    max_speakers: Optional[int] = None,
    num_speakers: Optional[int] = None,
) -> list[SpeakerTurn]:
    logger.info(f"Diarizing {audio_path.name}")
    pipeline = _load_pipeline(DEFAULT_MODEL)

    kwargs: dict = {}
    if num_speakers is not None:
        kwargs["num_speakers"] = num_speakers
        logger.info(f"Using fixed speaker count hint: {num_speakers}")
    else:
        if min_speakers is not None:
            kwargs["min_speakers"] = min_speakers
        if max_speakers is not None:
            kwargs["max_speakers"] = max_speakers
        if min_speakers is not None or max_speakers is not None:
            logger.info(
                f"Using speaker range hint: "
                f"min={min_speakers}, max={max_speakers}"
            )

    t_start = time.perf_counter()
    with ProgressHook() as hook:
        diarization = pipeline(str(audio_path), hook=hook, **kwargs)
    t_pipeline = time.perf_counter() - t_start
    logger.info(f"pipeline(...) took {t_pipeline:.1f}s (includes invisible post-processing)")

    t_start = time.perf_counter()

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

    t_normalise = time.perf_counter() - t_start
    logger.info(
        f"Diarization found {len(seen_labels)} distinct speakers "
        f"across {len(turns)} turns "
        f"(normalisation took {t_normalise * 1000:.0f}ms)"
    )
    return turns