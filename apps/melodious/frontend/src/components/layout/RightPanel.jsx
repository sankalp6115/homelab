import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import SongCover from '../shared/SongCover';
import { usePlayerStore, selectCurrentSong } from '../../stores/usePlayerStore';

const RightPanel = () => {
  const getNextSongInfo = usePlayerStore((s) => s.getNextSongInfo);
  const currentSong = usePlayerStore(selectCurrentSong);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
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
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSong?.id || 'empty-current'}
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
          >
            <motion.div
              animate={
                isPlaying
                  ? { boxShadow: ['0 0 18px rgba(0,210,255,0.2)', '0 0 28px rgba(0,210,255,0.45)', '0 0 18px rgba(0,210,255,0.2)'] }
                  : { boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }
              }
              transition={isPlaying ? { duration: 2.6, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.3 }}
              style={{ borderRadius: '14px', overflow: 'hidden' }}
            >
              <SongCover
                src={currentSong?.albumArt || defaultCurrentArt}
                alt="Current Album Art"
                id="rightAlbumArt"
              />
            </motion.div>
            <div className="song-info">
              <div className="song-title">{currentSong?.title || 'No Song Selected'}</div>
              <div className="artist-name">{currentSong?.artists?.join(', ') || 'Unknown Artist'}</div>
            </div>
          </motion.div>
        </AnimatePresence>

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
