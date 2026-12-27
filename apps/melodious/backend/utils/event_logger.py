import json
import threading
from pathlib import Path
from typing import Iterator

from models.history import PlayEventRecord
from utils.logging_config import get_log_settings, get_play_logger

_WRITE_LOCK = threading.Lock()


def get_events_log_path() -> Path:
    return get_log_settings().play_events_path


def _rotated_files_oldest_first(base_path: Path, backup_count: int) -> list[Path]:
    """Return existing log files ordered from oldest backup (.N) to active file."""
    files: list[Path] = []
    for i in range(backup_count, 0, -1):
        rotated = Path(f"{base_path}.{i}")
        if rotated.exists():
            files.append(rotated)
    if base_path.exists():
        files.append(base_path)
    return files


def append_play_event(record: PlayEventRecord) -> None:
    """Thread-safe append of a PlayEventRecord via RotatingFileHandler."""
    logger = get_play_logger()
    line = record.model_dump_json()
    with _WRITE_LOCK:
        logger.info(line)


def _read_jsonl_files(base_path: Path, backup_count: int, limit: int | None = None) -> list[dict]:
    events: list[dict] = []
    for path in _rotated_files_oldest_first(base_path, backup_count):
        with open(path, "r", encoding="utf-8") as f:
            for raw in f:
                raw = raw.strip()
                if not raw:
                    continue
                try:
                    events.append(json.loads(raw))
                except json.JSONDecodeError:
                    continue
    if limit is not None and limit > 0:
        return events[-limit:]
    return events


def read_play_events(limit: int | None = None) -> list[dict]:
    """Read play events across rotated files (most recent last)."""
    settings = get_log_settings()
    return _read_jsonl_files(settings.play_events_path, settings.backup_count, limit=limit)


def read_app_events(limit: int | None = None) -> list[dict]:
    """Read structured app events across rotated files (most recent last)."""
    settings = get_log_settings()
    return _read_jsonl_files(settings.app_events_path, settings.backup_count, limit=limit)


def iter_play_events() -> Iterator[PlayEventRecord]:
    """Stream validated PlayEventRecord objects oldest-first across rotated logs."""
    settings = get_log_settings()
    for path in _rotated_files_oldest_first(settings.play_events_path, settings.backup_count):
        with open(path, "r", encoding="utf-8") as f:
            for raw in f:
                raw = raw.strip()
                if not raw:
                    continue
                try:
                    yield PlayEventRecord.model_validate_json(raw)
                except Exception:
                    continue
