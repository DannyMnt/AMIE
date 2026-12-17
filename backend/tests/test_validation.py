from pathlib import Path

import pytest

from services.validation import ValidationError, validate_audio_file


def test_valid_wav_accepted(tiny_wav: Path):
    metadata = validate_audio_file(tiny_wav, size_bytes=tiny_wav.stat().st_size)
    assert "duration_seconds" in metadata
    assert metadata["duration_seconds"] > 0


def test_empty_file_rejected(empty_file: Path):
    with pytest.raises(ValidationError):
        validate_audio_file(empty_file, size_bytes=0)


def test_junk_file_rejected(junk_file: Path):
    with pytest.raises(ValidationError):
        validate_audio_file(junk_file, size_bytes=junk_file.stat().st_size)


def test_nonexistent_path_rejected(tmp_path: Path):
    missing = tmp_path / "nope.mp3"
    with pytest.raises(Exception):
        validate_audio_file(missing, size_bytes=0)


def test_oversize_rejected(tiny_wav: Path):
    too_big = 10 * 1024 * 1024 * 1024
    with pytest.raises(ValidationError):
        validate_audio_file(tiny_wav, size_bytes=too_big)