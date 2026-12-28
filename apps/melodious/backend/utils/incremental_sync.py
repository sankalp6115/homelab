from pathlib import Path
from sqlalchemy import select

from database.database import get_session
from database.songs import create_song
from models.database import Song
from models.songs import SongCreate
from tools.library_sync import extract_metadata
from utils.hashing import compute_file_hash
from utils.logging_config import log_app_event
from utils.path_resolver import get_songs_dir
from utils.audio_strip import strip_embedded_art

SUPPORTED_EXTENSIONS = {".mp3", ".flac", ".ogg", ".wav", ".m4a", ".mp4", ".opus"}


def scan_new_songs() -> dict:
    """
    Incrementally scan assets/songs/ for new or renamed audio files.
    Never drops tables, never deletes playlists, and never overwrites artist images.
    """
    songs_dir = get_songs_dir()
    if not songs_dir.exists():
        return {"added": 0, "relocated": 0, "skipped": 0}

    files = sorted(
        [
            p for p in songs_dir.rglob("*")
            if p.is_file() and p.suffix.lower() in SUPPORTED_EXTENSIONS and "lyrics" not in p.parts
        ],
        key=lambda p: p.name.lower(),
    )

    with get_session() as session:
        known_paths = {
            s.file_path: s.id
            for s in session.scalars(select(Song)).all()
            if s.file_path
        }

    added = 0
    relocated = 0
    skipped = 0

    for file_path in files:
        rel_path = file_path.relative_to(songs_dir).as_posix()
        if rel_path in known_paths:
            skipped += 1
            continue

        file_hash = compute_file_hash(file_path)

        with get_session() as session:
            existing = session.get(Song, file_hash)
            if existing:
                if existing.file_path != rel_path:
                    existing.file_path = rel_path
                    session.commit()
                    relocated += 1
                else:
                    skipped += 1
                continue

        meta = extract_metadata(file_path)
        if not meta:
            skipped += 1
            continue

        create_song(
            SongCreate(
                id=file_hash,
                title=meta["title"],
                album=meta["album"],
                genre=meta["genre"],
                year=meta["year"],
                duration=meta["duration"],
                file_path=rel_path,
                album_art=meta["albumArt"],
                artist_names=meta["artists"],
            )
        )
        strip_embedded_art(file_path)
        added += 1

    summary = {"added": added, "relocated": relocated, "skipped": skipped}
    log_app_event("library_scan", "Incremental library scan completed", details=summary)
    return summary
