from contextlib import contextmanager
from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import sessionmaker, Session
from dotenv import dotenv_values, load_dotenv
from pathlib import Path
import os

from models.database import Base

# ---------- Config ----------
BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR    = BACKEND_DIR.parent


CONFIG_DIR = ROOT_DIR.parent.parent / "config"
load_dotenv(CONFIG_DIR / "ports.env")
load_dotenv(CONFIG_DIR / "secrets.env")

# Keep existing libraries working if DB_NAME was only set in the old backend file.
db_name = os.getenv("DB_NAME") or dotenv_values(BACKEND_DIR / ".env").get("DB_NAME") or "songs.db"
DB_PATH      = BACKEND_DIR / db_name
DATABASE_URL = f"sqlite:///{DB_PATH}"

# ---------- Engine ----------
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

# Enable foreign-key enforcement for every SQLite connection
@event.listens_for(engine, "connect")
def _set_sqlite_pragma(conn, _):
    conn.execute("PRAGMA foreign_keys = ON")

SessionLocal = sessionmaker(bind=engine)


# ---------- Helpers ----------
@contextmanager
def get_session():
    """Context-managed session — commits on success, rolls back on error."""
    session: Session = SessionLocal()
    try:
        yield session
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def _ensure_columns():
    """Safely add any missing columns to existing SQLite tables without dropping data."""
    migrations = {
        "songs": [
            ("play_count", "INTEGER DEFAULT 0"),
            ("skip_count", "INTEGER DEFAULT 0"),
            ("total_ms_played", "INTEGER DEFAULT 0"),
            ("first_played_at", "DATETIME"),
            ("last_played_at", "DATETIME"),
        ],
        "artists": [
            ("play_count", "INTEGER DEFAULT 0"),
            ("total_ms_played", "INTEGER DEFAULT 0"),
            ("last_played_at", "DATETIME"),
        ],
        "playlists": [
            ("play_count", "INTEGER DEFAULT 0"),
            ("last_played_at", "DATETIME"),
        ],
    }
    with engine.begin() as conn:
        for table, cols in migrations.items():
            existing = {
                row[1]
                for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
            }
            for col_name, col_def in cols:
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}"))


def init_db():
    """Create missing tables and safely add any missing columns."""
    Base.metadata.create_all(engine)
    _ensure_columns()
