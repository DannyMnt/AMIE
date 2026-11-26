from datetime import date
from pathlib import Path
from typing import Optional

from jinja2 import Environment, FileSystemLoader
from loguru import logger
from pydantic import BaseModel, Field, field_validator

from services.llm_client import generate_json


PROMPTS_DIR = Path(__file__).parent / "prompts"
_env = Environment(loader=FileSystemLoader(PROMPTS_DIR))

class ActionItemDTO(BaseModel):
    task: str
    owner: Optional[str] = None
    deadline: Optional[date] = None

    @field_validator("deadline", mode="before")
    @classmethod
    def _parse_deadline(cls, v):
        if v in (None, "", "null", "None"):
            return None
        if isinstance(v, date):
            return v
        try:
            return date.fromisoformat(v)
        except (ValueError, TypeError):
            return None


class DecisionDTO(BaseModel):
    text: str

    @classmethod
    def model_validate(cls, value):
        if isinstance(value, str):
            return cls(text=value)
        return super().model_validate(value)


class OpenQuestionDTO(BaseModel):
    text: str

    @classmethod
    def model_validate(cls, value):
        if isinstance(value, str):
            return cls(text=value)
        return super().model_validate(value)


class ExtractionResult(BaseModel):
    summary: str = ""
    decisions: list[DecisionDTO] = Field(default_factory=list)
    action_items: list[ActionItemDTO] = Field(default_factory=list)
    open_questions: list[OpenQuestionDTO] = Field(default_factory=list)

def extract_artefacts(
    attributed_segments: list,
    domain_preset: str = "general",
) -> ExtractionResult:
    template_name = f"{domain_preset}.jinja"
    try:
        template = _env.get_template(template_name)
    except Exception:
        logger.warning(f"Template {template_name} not found, falling back to general.jinja")
        template = _env.get_template("general.jinja")

    user_prompt = template.render(segments=[
        {"speaker": s.speaker_label, "text": s.text} for s in attributed_segments
    ])

    system_prompt = (
        "You are an expert meeting assistant. "
        "You respond ONLY with a single JSON object matching the user's schema. "
        "Do not include explanations, markdown, or text outside the JSON."
    )

    logger.info(f"Running LLM extraction (preset={domain_preset}, "
                f"{len(attributed_segments)} segments)")

    raw = generate_json(system_prompt, user_prompt)
    result = ExtractionResult.model_validate(raw)

    logger.info(
        f"LLM produced {len(result.decisions)} decisions, "
        f"{len(result.action_items)} action items, "
        f"{len(result.open_questions)} open questions"
    )
    return result