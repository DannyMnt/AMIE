from pathlib import Path
from sqlmodel import SQLModel, Session, create_engine

APP_DATA_DIR = Path.home() / ".amie"
APP_DATA_DIR.mkdir(exist_ok=True)

DB_PATH = APP_DATA_DIR / "amie.db"
DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False,
)

def init_db():
    import models
    SQLModel.metadata.create_all(engine)

def get_session():
    with Session(engine) as session:
        yield session
        