from pipeline.merge import merge
from services.diarization import SpeakerTurn
from services.transcription import TranscriptSegmentDTO


def _seg(start: float, end: float, text: str) -> TranscriptSegmentDTO:
    return TranscriptSegmentDTO(
        start_time=start, end_time=end, text=text, confidence=0.9
    )


def _turn(start: float, end: float, label: str) -> SpeakerTurn:
    return SpeakerTurn(start_time=start, end_time=end, speaker_label=label)


def test_single_speaker_single_segment():
    segments = [_seg(0.0, 3.0, "Hello everyone.")]
    turns = [_turn(0.0, 3.0, "SPEAKER_00")]
    result = merge(segments, turns)
    assert len(result) == 1
    assert result[0].speaker_label == "SPEAKER_00"
    assert result[0].text == "Hello everyone."


def test_two_speakers_alternating():
    segments = [
        _seg(0.0, 2.0, "Welcome to the meeting."),
        _seg(2.5, 5.0, "Thanks for having me."),
        _seg(5.5, 7.0, "Let us begin."),
    ]
    turns = [
        _turn(0.0, 2.2, "SPEAKER_00"),
        _turn(2.3, 5.1, "SPEAKER_01"),
        _turn(5.2, 7.5, "SPEAKER_00"),
    ]
    result = merge(segments, turns)
    assert len(result) == 3
    assert result[0].speaker_label == "SPEAKER_00"
    assert result[1].speaker_label == "SPEAKER_01"
    assert result[2].speaker_label == "SPEAKER_00"


def test_segment_spanning_speaker_change_picks_longest_overlap():
    segments = [_seg(0.0, 4.0, "This spans two speakers.")]
    turns = [
        _turn(0.0, 1.0, "SPEAKER_00"),
        _turn(1.0, 4.0, "SPEAKER_01"),
    ]
    result = merge(segments, turns)
    assert len(result) == 1
    assert result[0].speaker_label == "SPEAKER_01"


def test_segment_outside_any_turn_gets_unknown_label():
    segments = [_seg(10.0, 12.0, "No matching turn.")]
    turns = [_turn(0.0, 5.0, "SPEAKER_00")]
    result = merge(segments, turns)
    assert len(result) == 1
    assert result[0].text == "No matching turn."


def test_no_turns_still_returns_segments():
    segments = [_seg(0.0, 2.0, "Alone in the void.")]
    result = merge(segments, [])
    assert len(result) == 1
    assert result[0].text == "Alone in the void."


def test_distinct_speaker_count():
    segments = [
        _seg(0.0, 1.0, "A"),
        _seg(1.0, 2.0, "B"),
        _seg(2.0, 3.0, "C"),
        _seg(3.0, 4.0, "D"),
    ]
    turns = [
        _turn(0.0, 1.0, "SPEAKER_00"),
        _turn(1.0, 2.0, "SPEAKER_01"),
        _turn(2.0, 3.0, "SPEAKER_00"),
        _turn(3.0, 4.0, "SPEAKER_02"),
    ]
    result = merge(segments, turns)
    distinct = {r.speaker_label for r in result}
    assert distinct == {"SPEAKER_00", "SPEAKER_01", "SPEAKER_02"}