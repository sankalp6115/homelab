import React, { useEffect } from 'react';
import SongCover from '../components/shared/SongCover';
import { usePlayerStore, selectCurrentSong } from '../stores/usePlayerStore';
import { useSongHoverHighlight } from '../utils/useSongHoverHighlight';

const Explore = () => {
  const songs = usePlayerStore((s) => s.songs);
  const playSong = usePlayerStore((s) => s.playSong);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const searchResults = usePlayerStore((s) => s.searchResults);
  const currentSong = usePlayerStore(selectCurrentSong);
  const { containerRef, highlightRef, onPointerMove, onPointerLeave } = useSongHoverHighlight();

  useEffect(() => {
    if (searchResults.length > 0 && containerRef.current) {
      const firstMatchId = searchResults[0];
      const row = containerRef.current.querySelector(`[data-id="${firstMatchId}"]`);
      if (row) {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [searchResults]);

  return (
    <div
      id="songList"
      className="song-list-container"
      ref={containerRef}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <div
        className="hover-highlight"
        ref={highlightRef}
        aria-hidden="true"
      />
      <table className="song-table">
        <thead>
          <tr>
            <th>#</th><th></th><th>Title</th><th>Artist</th><th>Album</th><th className="table-genre-header">Genre</th><th className="table-length-header">⏱︎</th>
          </tr>
        </thead>
        <tbody>
          {songs.map((song, index) => {
            const isActive = song.id === currentSong?.id;
            return (
              <tr
                key={song.id || index}
                data-id={song.id}
                data-song-id={song.id}
                className={`row ${isActive ? 'active-row' : ''} ${searchResults.includes(song.id) ? 'searchActive' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => playSong(index, songs)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    playSong(index, songs);
                  }
                }}
              >
                <td className="table-index">{index + 1}</td>
                <td className="table-art">
                  <SongCover src={song.albumArt} loading="lazy" className={`album-art ${isPlaying && isActive ? 'active-album-art' : ''}`} alt="album-art" />
                </td>
                <td className="table-title">{song.title}</td>
                <td className="table-artist" > {song.artists?.join(", ") || "Unknown"}</td>
                <td className="table-album">{song.album || "—"}</td>
                <td className="table-genre">{song.genre || "—"}</td>
                <td className="table-length" > {`${Math.floor((song.duration || 0) / 60)}:${String((song.duration || 0) % 60).padStart(2, "0")}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default Explore;
