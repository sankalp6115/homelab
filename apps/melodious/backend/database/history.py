from datetime import datetime, timedelta, timezone
from uuid import uuid4
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from .database import get_session
from .songs import _to_response
from models.database import Song, Artist, Playlist
from models.songs import SongResponse
from models.history import PlayEventCreate, PlayEventRecord
from utils.event_logger import append_play_event, iter_play_events


def _to_naive_utc(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _is_counted_play(ms_played: int, completion_pct: float, end_reason: str) -> bool:
    return end_reason == "finished" or ms_played >= 15000 or completion_pct >= 0.30


def _apply_event_to_session(session, event: PlayEventCreate | PlayEventRecord) -> bool:
    """Apply one play event's aggregated stats to SQLite via ORM. Returns True if counted as a play."""
    counted_play = _is_counted_play(event.ms_played, event.completion_pct, event.end_reason)
    played_at = _to_naive_utc(event.ended_at)

    song = session.scalar(
        select(Song).options(selectinload(Song.artists)).where(Song.id == event.track_id)
    )
    if song:
        song.total_ms_played = (song.total_ms_played or 0) + event.ms_played

        if counted_play:
            song.play_count = (song.play_count or 0) + 1
            if not song.first_played_at or played_at < song.first_played_at:
                song.first_played_at = played_at
            if not song.last_played_at or played_at > song.last_played_at:
                song.last_played_at = played_at
        elif event.end_reason == "skipped":
            song.skip_count = (song.skip_count or 0) + 1

        # Update artist stats (for all artists on the song, plus explicit context artist if any)
        target_artists = list(song.artists)
        if event.artist_id is not None and all(a.id != event.artist_id for a in target_artists):
            ctx_artist = session.get(Artist, event.artist_id)
            if ctx_artist:
                target_artists.append(ctx_artist)

        for artist in target_artists:
            artist.total_ms_played = (artist.total_ms_played or 0) + event.ms_played
            if counted_play:
                artist.play_count = (artist.play_count or 0) + 1
                if not artist.last_played_at or played_at > artist.last_played_at:
                    artist.last_played_at = played_at

    if event.playlist_id is not None and counted_play:
        playlist = session.get(Playlist, event.playlist_id)
        if playlist:
            playlist.play_count = (playlist.play_count or 0) + 1
            if not playlist.last_played_at or played_at > playlist.last_played_at:
                playlist.last_played_at = played_at

    return counted_play


def record_play_event(event: PlayEventCreate) -> tuple[PlayEventRecord, bool]:
    """Append event to JSONL log and update SQLite ORM stats."""
    record = PlayEventRecord(event_id=str(uuid4()), **event.model_dump())
    append_play_event(record)

    with get_session() as session:
        counted = _apply_event_to_session(session, record)
        session.commit()

    return record, counted


def get_forgotten_favorites(days: int = 30, min_plays: int = 3, limit: int = 25) -> list[SongResponse]:
    """
    Return songs the user loved or played often in the past,
    but hasn't played in the last `days` days.
    """
    cutoff = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
    with get_session() as session:
        songs = session.scalars(
            select(Song)
            .options(selectinload(Song.artists))
            .where(
                (Song.is_favorite == True) | (Song.play_count >= min_plays),
                Song.last_played_at.is_not(None),
                Song.last_played_at < cutoff,
            )
            .order_by(
                Song.is_favorite.desc(),
                Song.play_count.desc(),
                Song.last_played_at.asc(),
            )
            .limit(limit)
        ).all()
        return [_to_response(s) for s in songs]


def get_recently_played(limit: int = 25) -> list[SongResponse]:
    """Return most recently played songs."""
    with get_session() as session:
        songs = session.scalars(
            select(Song)
            .options(selectinload(Song.artists))
            .where(Song.last_played_at.is_not(None))
            .order_by(Song.last_played_at.desc())
            .limit(limit)
        ).all()
        return [_to_response(s) for s in songs]


def rebuild_stats_from_jsonl() -> int:
    """Reset play stats on Song/Artist/Playlist and replay all events from play_events.jsonl."""
    count = 0
    with get_session() as session:
        for song in session.scalars(select(Song)).all():
            song.play_count = 0
            song.skip_count = 0
            song.total_ms_played = 0
            song.first_played_at = None
            song.last_played_at = None

        for artist in session.scalars(select(Artist)).all():
            artist.play_count = 0
            artist.total_ms_played = 0
            artist.last_played_at = None

        for playlist in session.scalars(select(Playlist)).all():
            playlist.play_count = 0
            playlist.last_played_at = None

        session.flush()

        for record in iter_play_events():
            _apply_event_to_session(session, record)
            count += 1

        session.commit()

    return count
