from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


EndReason = Literal["skipped", "finished", "seeked_away", "manual_stop"]


class PlayEventCreate(BaseModel):
    track_id:       str
    playlist_id:    int | None = None
    album:          str | None = None
    artist_id:      int | None = None
    started_at:     datetime
    ended_at:       datetime
    ms_played:      int        = Field(ge=0)
    completion_pct: float      = Field(ge=0.0, le=1.0)
    end_reason:     EndReason


class PlayEventRecord(PlayEventCreate):
    event_id: str


class PlayEventAck(BaseModel):
    status:          str
    event_id:        str
    counted_as_play: bool
