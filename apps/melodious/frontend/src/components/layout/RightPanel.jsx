import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
      <div className="side-menu">
        <SongCover
          src={currentSong?.albumArt || defaultCurrentArt}
          alt="Current Album Art"
          id="rightAlbumArt"
        />
        <div className="song-info">
          <div className="song-title">{currentSong?.title || 'No Song Selected'}</div>
          <div className="artist-name">{currentSong?.artists?.join(', ') || 'Unknown Artist'}</div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={nextSong?.id || 'empty-next'}
            className="nextSong"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ scale: 1.02 }}
          >
            <SongCover
              src={nextSong?.albumArt || defaultNextArt}
              className="nextSongAlbumArt"
              alt="Next Album Art"
            />
            <div className="nextSongText">
              <div className="nextSongTitle">{nextSong?.title || 'No Upcoming Song'}</div>
              <span>Upcoming</span>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </aside>
  );
};

export default RightPanel;
