from pathlib import Path
from typing import BinaryIO

import magic
import soundfile as sf
from loguru import logger


MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024
MAX_DURATION_SECONDS = 60 * 60
MIN_DURATION_SECONDS = 1

ALLOWED_MIME_TYPES = {
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/vnd.wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/x-m4a",
    "audio/aac",
}


class ValidationError(Exception):
    """Raised when a file fails validation."""


def validate_size(size_bytes: int) -> None:
    if size_bytes <= 0:
        raise ValidationError("File is empty.")
    if size_bytes > MAX_FILE_SIZE_BYTES:
        mb = size_bytes / 1024 / 1024
        max_mb = MAX_FILE_SIZE_BYTES / 1024 / 1024
        raise ValidationError(
            f"File is too large: {mb:.1f} MB. Maximum allowed is {max_mb:.0f} MB."
        )


def validate_mime_type(file_path: Path) -> str:
    try:
        detected = magic.from_file(str(file_path), mime=True)
    except Exception as e:
        logger.error(f"Could not inspect file {file_path}: {e}")
        raise ValidationError("Could not read file for format verification.") from e

    if detected not in ALLOWED_MIME_TYPES:
        raise ValidationError(
            f"Unsupported audio format: {detected}. "
            f"Supported formats are WAV, MP3, and M4A."
        )
    return detected


def validate_decodable(file_path: Path) -> tuple[float, int]:
    try:
        info = sf.info(str(file_path))
    except Exception as e:
        logger.error(f"Could not decode audio {file_path}: {e}")
        raise ValidationError(
            "Audio file could not be decoded. It may be corrupted or use an unsupported codec."
        ) from e
    
    duration = info.frames / info.samplerate
    return duration, info.samplerate


def validate_duration(duration_seconds: float) -> None:
    if duration_seconds < MIN_DURATION_SECONDS:
        raise ValidationError(
            f"Recording is too short: {duration_seconds:.1f} seconds. "
            f"Minimum is {MIN_DURATION_SECONDS} second."
        )
    if duration_seconds > MAX_DURATION_SECONDS:
        minutes = duration_seconds / 60
        max_minutes = MAX_DURATION_SECONDS / 60
        raise ValidationError(
            f"Recording is too long: {minutes:.1f} minutes. "
            f"Maximum supported is {max_minutes:.0f} minutes."
        )


def validate_audio_file(file_path: Path, size_bytes: int) -> dict:
    validate_size(size_bytes)
    mime_type = validate_mime_type(file_path)
    duration, sample_rate = validate_decodable(file_path)
    validate_duration(duration)
    
    return {
        "mime_type": mime_type,
        "duration_seconds": duration,
        "sample_rate": sample_rate,
        "size_bytes": size_bytes,
    }