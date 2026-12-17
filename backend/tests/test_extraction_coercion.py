from datetime import date

from pipeline.extract import (
    ActionItemDTO,
    DecisionDTO,
    ExtractionResult,
    OpenQuestionDTO,
)


def test_decision_accepts_bare_string():
    d = DecisionDTO.model_validate("Switch the default model to Qwen 2.5")
    assert d.text == "Switch the default model to Qwen 2.5"


def test_decision_accepts_dict():
    d = DecisionDTO.model_validate({"text": "Document the migration"})
    assert d.text == "Document the migration"


def test_open_question_accepts_bare_string():
    q = OpenQuestionDTO.model_validate("What rate limit should we use?")
    assert q.text == "What rate limit should we use?"


def test_open_question_accepts_dict():
    q = OpenQuestionDTO.model_validate({"text": "Who owns the migration?"})
    assert q.text == "Who owns the migration?"


def test_action_item_valid_iso_deadline():
    a = ActionItemDTO.model_validate(
        {"task": "Set up CI", "owner": "Daniel", "deadline": "2026-12-20"}
    )
    assert a.deadline == date(2026, 12, 20)
    assert a.owner == "Daniel"


def test_action_item_null_deadline_strings():
    for null_like in (None, "", "null", "None"):
        a = ActionItemDTO.model_validate(
            {"task": "Follow up with Alice", "owner": None, "deadline": null_like}
        )
        assert a.deadline is None


def test_action_item_invalid_deadline_becomes_none():
    a = ActionItemDTO.model_validate(
        {"task": "Ship the migration", "owner": "Marco", "deadline": "next Friday"}
    )
    assert a.deadline is None


def test_action_item_task_only():
    a = ActionItemDTO.model_validate({"task": "Review PR #482"})
    assert a.task == "Review PR #482"
    assert a.owner is None
    assert a.deadline is None


def test_extraction_result_mixes_string_and_dict_decisions():
    raw = {
        "summary": "Short meeting about migration plans.",
        "decisions": [
            "Use the new schema",
            {"text": "Freeze the legacy API"},
        ],
        "action_items": [
            {"task": "Write migration doc", "owner": "Marco", "deadline": "2026-12-19"}
        ],
        "open_questions": [
            "Who signs off?",
            {"text": "What is the rollback plan?"},
        ],
    }
    result = ExtractionResult.model_validate(raw)
    assert result.summary.startswith("Short meeting")
    assert len(result.decisions) == 2
    assert result.decisions[0].text == "Use the new schema"
    assert result.decisions[1].text == "Freeze the legacy API"
    assert len(result.action_items) == 1
    assert result.action_items[0].deadline == date(2026, 12, 19)
    assert len(result.open_questions) == 2


def test_extraction_result_empty_defaults():
    result = ExtractionResult.model_validate({})
    assert result.summary == ""
    assert result.decisions == []
    assert result.action_items == []
    assert result.open_questions == []