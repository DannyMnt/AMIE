from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger

from db.session import init_db
from api import meetings, health


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("Starting AMIE backend")
    init_db()
    yield
    # Shutdown
    logger.info("Shutting down AMIE backend")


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
)

# Register routers
app.include_router(health.router)
app.include_router(meetings.router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
    )