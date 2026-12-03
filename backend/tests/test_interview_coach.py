import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.interview_sandbox import _validate_code
from app.questions import validate_feedback
from app import coach


def _feedback(stronger_answer: str = "I led a team of five engineers.") -> dict:
    return {
        "scores": {"relevance": 9, "structure": 9, "depth": 9, "clarity": 9, "confidence": 9},
        "what_worked": ["A response was provided."],
        "what_to_improve": ["Add detail."],
        "stronger_answer": stronger_answer,
        "model_answer": "An illustrative model answer.",
        "should_follow_up": False,
        "follow_up_question": "",
    }


def test_short_vague_behavioral_answer_is_scored_low_and_not_invented():
    result = validate_feedback(_feedback(), "behavioral", "I worked on project.")

    assert max(result["scores"].values()) <= 3
    assert "team of five" not in result["stronger_answer"]
    assert "I worked on project." in result["stronger_answer"]
    assert len(result["what_to_improve"]) <= 3


def test_invalid_feedback_score_is_rejected():
    payload = _feedback()
    payload["scores"]["relevance"] = 11

    with pytest.raises(ValueError, match="between 0 and 10"):
        validate_feedback(payload, "behavioral", "A detailed answer with some real context.")


def test_realistic_session_withholds_feedback_until_end(monkeypatch):
    monkeypatch.setattr(coach, "_session_row", lambda _session_id: {"id": 8, "mode": "realistic", "status": "active"})

    result = coach.get_feedback(8)

    assert result["feedback_available"] is False
    assert "held until" in result["message"]


@pytest.mark.parametrize(
    "source",
    [
        'def solution(path): return open(path).read()',
        'import socket\ndef solution(value): return value',
        'import os\ndef solution(value): return value',
    ],
)
def test_sandbox_blocks_file_and_network_access(source):
    with pytest.raises(ValueError, match="blocked"):
        _validate_code(source)
