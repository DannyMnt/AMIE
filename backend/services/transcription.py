from pathlib import Path

import numpy as np
import soundfile as sf
from pydub import AudioSegment
from faster_whisper import WhisperModel
from loguru import logger
from functools import lru_cache
from pydantic import BaseModel
import os
import psutil
import imageio_ffmpeg
from pydub import AudioSegment

AudioSegment.converter = imageio_ffmpeg.get_ffmpeg_exe()
AudioSegment.ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
AudioSegment.ffprobe = imageio_ffmpeg.get_ffmpeg_exe()


class TranscriptSegmentDTO(BaseModel):
    start_time: float
    end_time: float
    text: str
    confidence: float | None = None


DEFAULT_MODEL_SIZE = "small"
DEFAULT_COMPUTE_TYPE = "int8"
DEFAULT_LANGUAGE = "en"
DEFAULT_BEAM_SIZE = 5

def _get_whisper_threads() -> int:
    try:
        physical = psutil.cpu_count(logical=False) or 4
    except Exception:
        physical = max(1, (os.cpu_count() or 4) // 2)
    return min(16, max(1, physical))



@lru_cache(maxsize=4)
def _load_model(model_size: str, compute_type: str) -> WhisperModel:
    logger.info(f"Loading Whisper model: {model_size} ({compute_type})")
    return WhisperModel(model_size, device="cpu", cpu_threads=_get_whisper_threads(), compute_type=compute_type)


def _load_audio_as_float32(audio_path: Path) -> tuple[np.ndarray, int]:
    audio = AudioSegment.from_file(str(audio_path))
    # Convert to mono, 16kHz (what Whisper expects)
    audio = audio.set_channels(1).set_frame_rate(16000)
    # Export to numpy
    samples = np.array(audio.get_array_of_samples(), dtype=np.float32)
    # Normalise to -1.0 .. 1.0 range (pydub returns int16)
    samples /= float(1 << (8 * audio.sample_width - 1))
    return samples, 16000


def transcribe_file(
    audio_path: Path,
    model_size: str = DEFAULT_MODEL_SIZE,
    compute_type: str = DEFAULT_COMPUTE_TYPE,
    language: str = DEFAULT_LANGUAGE,
    beam_size: int = DEFAULT_BEAM_SIZE,
) -> list[TranscriptSegmentDTO]:
    logger.info(f"Transcribing {audio_path.name}")
    audio_data, sample_rate = _load_audio_as_float32(audio_path)
    logger.info(
        f"Loaded audio: duration={len(audio_data) / sample_rate:.1f}s, "
        f"max_amplitude={abs(audio_data).max():.4f}"
    )

    model = _load_model(model_size, compute_type)
    segments_iter, info = model.transcribe(
        audio_data,
        language=language,
        beam_size=beam_size,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
    )

    segments = [
        TranscriptSegmentDTO(
            start_time=s.start,
            end_time=s.end,
            text=s.text.strip(),
            confidence=getattr(s, "avg_logprob", None),
        )
        for s in segments_iter
    ]
    logger.info(f"Transcribed {len(segments)} segments from {audio_path.name}")
    return segments