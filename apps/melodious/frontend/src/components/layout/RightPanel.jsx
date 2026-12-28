import React from 'react';
import SongCover from '../shared/SongCover';
import { usePlayerStore, selectCurrentSong } from '../../stores/usePlayerStore';

const RightPanel = () => {
  const getNextSongInfo = usePlayerStore((s) => s.getNextSongInfo);
  const currentSong = usePlayerStore(selectCurrentSong);
  const defaultCurrentArt = usePlayerStore((s) => s.defaultCurrentArt);
  const defaultNextArt = usePlayerStore((s) => s.defaultNextArt);
  usePlayerStore((s) => s.currentSongIndex);
  usePlayerStore((s) => s.activeQueue);
  usePlayerStore((s) => s.songs);
  usePlayerStore((s) => s.isShuffled);
  usePlayerStore((s) => s.shufflePointer);

  const nextSong = getNextSongInfo();

  return (
    <aside className="right-panel">
      {/* <section className="playlist_poster">
        <div className="playlist-info">
          <span className="playlist-title">Urban Rock</span>
          <span className="playlist-owner"></span>
          <span className="playlist-length">{(activeQueue && activeQueue.length > 0) ? activeQueue.length : (songs?.length || 0)} Songs</span>
        </div>
      </section> */}

      <div className="side-menu">
        <SongCover
          src={currentSong?.albumArt || defaultCurrentArt} alt="Current Album Art" id="rightAlbumArt"
        />
        <div className="song-info">
          <div className="song-title">{currentSong?.title || "No Song Selected"}</div>
          <div className="artist-name">{currentSong?.artists?.join(', ') || "Unknown Artist"}</div>
        </div>

        <div className="nextSong">
          <SongCover
            src={nextSong?.albumArt || defaultNextArt}
            className="nextSongAlbumArt"
            alt="Next Album Art"
          />
          <div className="nextSongText">
            <div className="nextSongTitle">{nextSong?.title || "No Upcoming Song"}</div>
            <span>Upcoming</span>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default RightPanel;
