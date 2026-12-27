import json
import logging
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path

from utils.path_resolver import get_data_dir


@dataclass(frozen=True)
class LogSettings:
    log_dir: Path
    max_bytes: int
    backup_count: int
    level: str

    @property
    def play_events_path(self) -> Path:
        return self.log_dir / "play_events.jsonl"

    @property
    def app_events_path(self) -> Path:
        return self.log_dir / "app_events.jsonl"


def get_log_settings() -> LogSettings:
    """Centralized logging configuration driven by environment variables."""
    raw_dir = os.getenv("MELODIOUS_LOG_DIR", "").strip()
    log_dir = Path(raw_dir).expanduser() if raw_dir else (get_data_dir() / "logs")

    max_bytes = max(1024, int(os.getenv("MELODIOUS_LOG_MAX_BYTES", str(5 * 1024 * 1024))))
    backup_count = max(1, int(os.getenv("MELODIOUS_LOG_BACKUP_COUNT", "5")))
    level = os.getenv("MELODIOUS_LOG_LEVEL", "INFO").upper()

    log_dir.mkdir(parents=True, exist_ok=True)
    return LogSettings(
        log_dir=log_dir,
        max_bytes=max_bytes,
        backup_count=backup_count,
        level=level,
    )


class JsonlFormatter(logging.Formatter):
    """Formats log records as single-line JSON objects for app_events.jsonl."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "event": getattr(record, "event", "log"),
            "message": record.getMessage(),
        }
        details = getattr(record, "details", None)
        if details is not None:
            payload["details"] = details
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False, default=str)


class RawLineFormatter(logging.Formatter):
    """Emits the pre-serialized JSON line as-is for play_events.jsonl."""

    def format(self, record: logging.LogRecord) -> str:
        return record.getMessage()


_app_logger: logging.Logger | None = None
_play_logger: logging.Logger | None = None


def get_app_logger(name: str = "melodious") -> logging.Logger:
    global _app_logger
    if _app_logger is not None:
        return _app_logger

    settings = get_log_settings()
    logger = logging.getLogger("melodious.app")
    logger.setLevel(getattr(logging, settings.level, logging.INFO))
    logger.propagate = False

    if not logger.handlers:
        handler = RotatingFileHandler(
            settings.app_events_path,
            maxBytes=settings.max_bytes,
            backupCount=settings.backup_count,
            encoding="utf-8",
        )
        handler.setFormatter(JsonlFormatter())
        logger.addHandler(handler)

    _app_logger = logger
    return _app_logger


def get_play_logger() -> logging.Logger:
    global _play_logger
    if _play_logger is not None:
        return _play_logger

    settings = get_log_settings()
    logger = logging.getLogger("melodious.play_events")
    logger.setLevel(logging.INFO)
    logger.propagate = False

    if not logger.handlers:
        handler = RotatingFileHandler(
            settings.play_events_path,
            maxBytes=settings.max_bytes,
            backupCount=settings.backup_count,
            encoding="utf-8",
        )
        handler.setFormatter(RawLineFormatter())
        logger.addHandler(handler)

    _play_logger = logger
    return _play_logger


def log_app_event(
    event: str,
    message: str,
    level: str = "INFO",
    details: dict | None = None,
) -> None:
    """Write a structured event to app_events.jsonl."""
    logger = get_app_logger()
    lvl = getattr(logging, level.upper(), logging.INFO)
    logger.log(lvl, message, extra={"event": event, "details": details})
