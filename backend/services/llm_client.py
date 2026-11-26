"""
Ollama-based local LLM client.
"""
import json
from typing import Any

import ollama
from loguru import logger


DEFAULT_MODEL = "phi3"
DEFAULT_OPTIONS = {
    "temperature": 0.1,
    "num_predict": 2000,
}


def generate_json(
    system_prompt: str,
    user_prompt: str,
    model: str = DEFAULT_MODEL,
) -> dict[str, Any]:
    logger.debug(f"Calling LLM: model={model}")
    response = ollama.chat(
        model=model,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        format="json",   # ask Ollama to constrain to JSON output
        options=DEFAULT_OPTIONS,
    )
    content = response["message"]["content"].strip()

    try:
        return json.loads(content)
    except json.JSONDecodeError as e:
        try:
            from json_repair import repair_json
            repaired = repair_json(content, return_objects=True)
            if isinstance(repaired, dict):
                return repaired
        except Exception:
            pass
        logger.error(f"LLM returned invalid JSON: {content[:500]}")
        raise ValueError(f"LLM output was not valid JSON: {e}") from e