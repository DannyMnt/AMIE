import os
import platform
import warnings
from pathlib import Path


_BUNDLED_PYANNOTE_DIR = Path(__file__).parent / "models" / "pyannote"
if _BUNDLED_PYANNOTE_DIR.exists():
    os.environ["PYANNOTE_CACHE"] = str(_BUNDLED_PYANNOTE_DIR)
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"

if platform.system() == "Darwin" and platform.machine() == "x86_64":
    os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"
    os.environ["OBJC_DISABLE_INITIALIZE_FORK_SAFETY"] = "YES"

warnings.filterwarnings(
    "ignore",
    message="The MPEG_LAYER_III subtype is unknown to TorchAudio.*",
)
warnings.filterwarnings(
    "ignore",
    message=r"std\(\): degrees of freedom is <= 0.*",
)

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger
from sqlmodel import Session, select

from db.session import init_db, engine
from api import meetings, health

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting AMIE backend")

    init_db()
    logger.info("Database initialised")

    logger.info("Preloading pyannote pipeline…")
    from services.diarization import _load_pipeline, DEFAULT_MODEL
    _load_pipeline(DEFAULT_MODEL)
    logger.info("Pyannote pipeline preloaded")

    _recover_stuck_meetings()

    yield

    logger.info("Shutting down AMIE backend")


def _recover_stuck_meetings() -> None:
    from models.meeting import Meeting, MeetingStatus

    with Session(engine) as session:
        stale = session.exec(
            select(Meeting).where(Meeting.status == MeetingStatus.PROCESSING)
        ).all()
        if not stale:
            return
        logger.warning(
            f"Recovering {len(stale)} stale meeting(s) marked as 'processing' "
            f"from a prior run"
        )
        for m in stale:
            m.status = MeetingStatus.FAILED
            m.error_message = "Processing was interrupted by backend restart"
            session.add(m)
        session.commit()

app = FastAPI(
    title="AMIE API",
    description="Local meeting summariser backend",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

app.include_router(health.router)
app.include_router(meetings.router)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host="127.0.0.1",
        port=8000,
        reload=False,
        log_level="info",
    )