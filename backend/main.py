import os
import platform
from pathlib import Path

_BUNDLED_PYANNOTE_DIR = Path(__file__).parent / "models" / "pyannote"
if _BUNDLED_PYANNOTE_DIR.exists():
    os.environ["PYANNOTE_CACHE"] = str(_BUNDLED_PYANNOTE_DIR)
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"

if platform.system() == "Darwin" and platform.machine() == "x86_64":
    os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"
    os.environ["OBJC_DISABLE_INITIALIZE_FORK_SAFETY"] = "YES"

import asyncio
import shutil
import subprocess
import warnings
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger
from sqlmodel import Session, select

from api import health, meetings
from db.session import engine, init_db

warnings.filterwarnings(
    "ignore",
    message="The MPEG_LAYER_III subtype is unknown to TorchAudio.*",
)
warnings.filterwarnings(
    "ignore",
    message=r"std\(\): degrees of freedom is <= 0.*",
)

OLLAMA_URL = "http://127.0.0.1:11434"
_ollama_process: subprocess.Popen | None = None


async def _ollama_reachable() -> bool:
    try:
        async with httpx.AsyncClient(timeout=2.0) as c:
            return (await c.get(f"{OLLAMA_URL}/api/tags")).status_code == 200
    except Exception:
        return False


async def _start_ollama() -> None:
    global _ollama_process
    if await _ollama_reachable():
        return

    binary = shutil.which("ollama")
    if binary is None:
        for candidate in ("/usr/local/bin/ollama", "/opt/homebrew/bin/ollama"):
            if Path(candidate).is_file() and os.access(candidate, os.X_OK):
                binary = candidate
                break
    if binary is None:
        raise RuntimeError(
            "Could not find the 'ollama' binary. Install Ollama from "
            "https://ollama.com and make sure it is on PATH."
        )

    _ollama_process = subprocess.Popen(
        [binary, "serve"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    for _ in range(30):
        await asyncio.sleep(0.5)
        if await _ollama_reachable():
            return
    raise RuntimeError("Ollama did not become reachable within 15 seconds.")


def _stop_ollama() -> None:
    global _ollama_process
    if _ollama_process is None:
        return
    _ollama_process.terminate()
    try:
        _ollama_process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        _ollama_process.kill()
    _ollama_process = None


def _recover_stuck_meetings() -> None:
    from models.meeting import Meeting, MeetingStatus

    with Session(engine) as session:
        stale = session.exec(
            select(Meeting).where(Meeting.status == MeetingStatus.PROCESSING)
        ).all()
        if not stale:
            return
        logger.warning(
            f"Recovering {len(stale)} stale meeting(s) marked as 'processing' from a prior run"
        )
        for m in stale:
            m.status = MeetingStatus.FAILED
            m.error_message = "Processing was interrupted by backend restart"
            session.add(m)
        session.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting AMIE backend")

    await _start_ollama()
    logger.info("Ollama ready")

    init_db()
    logger.info("Database initialised")

    logger.info("Preloading pyannote pipeline…")
    from services.diarization import DEFAULT_MODEL, _load_pipeline
    _load_pipeline(DEFAULT_MODEL)
    logger.info("Pyannote pipeline preloaded")

    _recover_stuck_meetings()

    yield

    logger.info("Shutting down AMIE backend")
    _stop_ollama()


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