from pydantic import BaseModel


class LyricsResponse(BaseModel):
    song_id: str
    lyrics:  str | None = None

