from functools import lru_cache
from uuid import UUID

from loguru import logger
from presidio_analyzer import AnalyzerEngine

from models.pii import PIIEntityType, PIIFlag, PIISource

_PRESIDIO_TO_INTERNAL = {
    "EMAIL_ADDRESS": PIIEntityType.EMAIL,
    "PHONE_NUMBER":  PIIEntityType.PHONE,
    "PERSON":        PIIEntityType.PERSON,
    "LOCATION":      PIIEntityType.LOCATION,
    "URL":           PIIEntityType.URL,
    "CREDIT_CARD":   PIIEntityType.CREDIT_CARD,
    "IBAN_CODE":     PIIEntityType.OTHER,
    "US_SSN":        PIIEntityType.OTHER,
    "MONEY":         PIIEntityType.AMOUNT,
}

_PRESIDIO_ENTITIES = list(_PRESIDIO_TO_INTERNAL.keys())

MIN_CONFIDENCE = 0.5


@lru_cache(maxsize=1)
def _analyzer() -> AnalyzerEngine:
    logger.info("Initialising Presidio analyzer")
    return AnalyzerEngine()


def scan_text(
    meeting_id: UUID,
    source: PIISource,
    text: str,
    segment_id: UUID | None = None,
) -> list[PIIFlag]:
    if not text or not text.strip():
        return []
    results = _analyzer().analyze(
        text=text, language="en", entities=_PRESIDIO_ENTITIES
    )
    flags: list[PIIFlag] = []
    for r in results:
        if r.score < MIN_CONFIDENCE:
            continue
        entity = _PRESIDIO_TO_INTERNAL.get(r.entity_type, PIIEntityType.OTHER)
        flags.append(
            PIIFlag(
                meeting_id=meeting_id,
                segment_id=segment_id,
                source=source,
                entity_type=entity,
                detected_text=text[r.start : r.end],
                start_offset=r.start,
                end_offset=r.end,
                confidence=r.score,
            )
        )
    return flags