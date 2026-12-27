from fastapi import APIRouter, Query

import database.history as db
from models.history import PlayEventCreate, PlayEventAck
from utils.event_logger import read_play_events, read_app_events
from utils.logging_config import get_log_settings, log_app_event

router = APIRouter()


@router.post("/events", response_model=PlayEventAck)
def log_play_event(event: PlayEventCreate):
    record, counted = db.record_play_event(event)
    return PlayEventAck(
        status="logged",
        event_id=record.event_id,
        counted_as_play=counted,
    )


@router.get("/events")
def get_recent_events(limit: int = Query(50, ge=1, le=500)):
    return read_play_events(limit=limit)


@router.get("/app-events")
def get_app_events(limit: int = Query(50, ge=1, le=500)):
    return read_app_events(limit=limit)


@router.get("/logging-config")
def get_logging_config():
    settings = get_log_settings()
    return {
        "log_dir": str(settings.log_dir),
        "play_events_file": str(settings.play_events_path),
        "app_events_file": str(settings.app_events_path),
        "max_bytes": settings.max_bytes,
        "backup_count": settings.backup_count,
        "level": settings.level,
    }


@router.post("/replay")
def replay_events_to_db():
    replayed = db.rebuild_stats_from_jsonl()
    log_app_event("history_replayed", f"Replayed {replayed} play events into DB", details={"events_processed": replayed})
    return {"status": "replayed", "events_processed": replayed}
