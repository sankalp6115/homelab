import React, { useState, useEffect, useRef, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import SongCover from '../shared/SongCover';
import { useMediaSessionMetadata } from '../../utils/useMediaSessionMetadata';
import { usePlayerStore, selectCurrentSong, parseLyrics } from '../../stores/usePlayerStore';
import { useProgressStore } from '../../stores/useProgressStore';
import { ListMusic } from 'lucide-react';
import VoiceControl from '../shared/VoiceControl';
import Visualizer from '../shared/Visualizer';
import VolumeControl from '../shared/VolumeControl';

const transportPaths = {
  shuffle: 'M3 6h3c4 0 5 12 10 12h5m-3-3 3 3-3 3M3 18h3c4 0 5-12 10-12h5m-3-3 3 3-3 3',
  previous: 'M3 5v14m17-14.5a1.5 1.5 0 0 0-2.3-1.3L7 10.7a1.6 1.6 0 0 0 0 2.6l10.7 7.5a1.5 1.5 0 0 0 2.3-1.3Z',
  play: 'M4.6 4.5a1.5 1.5 0 0 1 2.3-1.3l11.7 7.5a1.5 1.5 0 0 1 0 2.6L6.9 20.8a1.5 1.5 0 0 1-2.3-1.3Z',
  pause: 'M4 4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Zm10 0a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1Z',
  next: 'M21 5v14M4 4.5a1.5 1.5 0 0 1 2.3-1.3L17 10.7a1.6 1.6 0 0 1 0 2.6L6.3 20.8A1.5 1.5 0 0 1 4 19.5Z',
  repeat: 'M10 5H9a7 7 0 0 0 0 14h1M8 3l2 2-2 2m6 12h1a7 7 0 0 0 0-14h-1m2 12-2 2 2 2',
};

const TransportIcon = ({ name, className = '', ...props }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
    className={`transport-glyph ${className}`} aria-hidden="true" {...props}>
    <path d={transportPaths[name]} />
  </svg>
);

const PlayerControl = () => {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const nextSong = usePlayerStore((s) => s.nextSong);
  const prevSong = usePlayerStore((s) => s.prevSong);
  const isShuffled = usePlayerStore((s) => s.isShuffled);
  const setIsShuffled = usePlayerStore((s) => s.setIsShuffled);
  const isLooped = usePlayerStore((s) => s.isLooped);
  const setIsLooped = usePlayerStore((s) => s.setIsLooped);
  const is3dEnabled = usePlayerStore((s) => s.is3dEnabled);
  const toggle3d = usePlayerStore((s) => s.toggle3d);
  const currentSong = usePlayerStore(selectCurrentSong);
  const defaultCurrentArt = usePlayerStore((s) => s.defaultCurrentArt);
  const lyrics = usePlayerStore((s) => s.lyrics);

  const parsedLyrics = useMemo(() => {
    if (!currentSong) return [];
    const found = lyrics.find((l) => String(l.song_id) === String(currentSong.id));
    return found ? parseLyrics(found.lyrics) : [];
  }, [currentSong, lyrics]);

  const currentTime = useProgressStore((s) => s.currentTime);
  const duration = useProgressStore((s) => s.duration);
  const seek = usePlayerStore((s) => s.seek);

  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [showVolume, setShowVolume] = useState(false);
  const lyricsContainerRef = useRef(null);

  // Find the active lyric line
  const activeLyric = parsedLyrics.reduce((prev, curr) => {
    if (curr.time <= currentTime) return curr;
    return prev;
  }, null);

  // Auto-scroll logic
  useEffect(() => {
    if (lyricsOpen && activeLyric && lyricsContainerRef.current) {
      const activeEl = lyricsContainerRef.current.querySelector('.lyrics-line.active');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [activeLyric, lyricsOpen]);

  const handleProgressChange = (e) => {
    seek(Number(e.target.value));
  };

  const handleVolumeChange = (e) => {
    setVolume(Number(e.target.value));
  };

  const formatTime = (seconds) => {
    if (isNaN(seconds) || seconds < 0) return "00:00";
    return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${Math.floor(seconds % 60).toString().padStart(2, "0")}`;
  };

  const { onCoverLoad, onCoverError } = useMediaSessionMetadata(currentSong);

  const currentPct = duration ? (currentTime / duration) * 100 : 0;

  return (
    <div className="container">
      <div className="player">
        <div className="albumArt_and_songInfo">
          <div className="player-album-art">
            <SongCover key={currentSong?.albumArt || defaultCurrentArt} src={currentSong?.albumArt || defaultCurrentArt} alt="Album Art" id="player-album-art-img"
              onLoad={onCoverLoad} onError={onCoverError} />
          </div>
          <div className="player-song-info">
            <div className="player-song-title" id="songTitle">
              {currentSong?.title || 'No Song Selected'}
            </div>
            <div className="player-artist" id="songArtist">
              {currentSong?.artists?.join(', ') || 'Unknown Artist'}
            </div>
          </div>
        </div>

        <div className="controls_and_progress">
          <div className="controls">
            <VoiceControl />
            <motion.button type="button" whileHover={{ scale: 1.12 }} whileTap={{ scale: 0.88 }} className="control_button" id="shuffleBtn"
              onClick={() => setIsShuffled(!isShuffled)} aria-label="Shuffle" aria-pressed={isShuffled} title="Shuffle">
              <TransportIcon name="shuffle" className="control-toggle-glyph" />
            </motion.button>
            <motion.button type="button" whileHover={{ scale: 1.12 }} whileTap={{ scale: 0.88 }} className="control_button" id="prevBtn" onClick={prevSong}
              aria-label="Previous track" title="Previous track">
              <TransportIcon name="previous" />
            </motion.button>
            <motion.button type="button" whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.9 }} transition={{ type: 'spring', stiffness: 450, damping: 22 }} className="control_button control-button-primary" id="playPauseBtn" onClick={togglePlayPause}
              aria-label={isPlaying ? "Pause" : "Play"} title={isPlaying ? "Pause" : "Play"}>
              <span className="control-glyphs" aria-hidden="true">
                <TransportIcon name="play" data-visible={!isPlaying} />
                <TransportIcon name="pause" data-visible={isPlaying} />
              </span>
            </motion.button>
            <motion.button type="button" whileHover={{ scale: 1.12 }} whileTap={{ scale: 0.88 }} className="control_button" id="nextBtn" onClick={() => nextSong('skipped')}
              aria-label="Next track" title="Next track">
              <TransportIcon name="next" />
            </motion.button>
            <motion.button type="button" whileHover={{ scale: 1.12 }} whileTap={{ scale: 0.88 }} className="control_button" id="repeatBtn"
              onClick={() => setIsLooped(!isLooped)} aria-label="Repeat track" aria-pressed={isLooped} title="Repeat track">
              <TransportIcon name="repeat" className="control-toggle-glyph" />
            </motion.button>
            <motion.button type="button" whileHover={{ scale: 1.12 }} whileTap={{ scale: 0.88 }} className="control_button" onClick={() => setLyricsOpen(!lyricsOpen)}
              aria-label="Lyrics" aria-expanded={lyricsOpen} title="Lyrics">
              <ListMusic className="control-toggle-glyph" aria-hidden="true" />
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.12 }}
              whileTap={{ scale: 0.88 }}
              id="spatial3dBtn"
              className={`control_button control-3d-btn ${is3dEnabled ? 'active' : ''}`}
              onClick={toggle3d}
              aria-label="3D Audio Mode"
              aria-pressed={is3dEnabled}
              title={is3dEnabled ? '3D Audio: ON (click to disable)' : '3D Audio: OFF (click to enable)'}
            >
              <img src="/assets/images/icons/3d-audio.png" alt="3D Audio" className="control-3d-icon" />
            </motion.button>
          </div>

          <Visualizer />

          <div className="progress-bar">
            {/* Native hidden range fallback */}
            <input
              type="range"
              id="progressBar"
              className="progressBar"
              value={duration ? currentTime : 0}
              max={duration || 100}
              step="0.1"
              onChange={handleProgressChange}
            />
          </div>
          <div
            className="progress-container"
            id="progress-container"
            role="slider"
            aria-label="Playback progress"
            aria-valuenow={currentTime}
            aria-valuemin={0}
            aria-valuemax={duration || 100}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                seek(Math.min(duration, currentTime + 5));
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                seek(Math.max(0, currentTime - 5));
              }
            }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              seek(ratio * duration);
            }}
          >
            <span id="elapsed_time" className="elapsed_time time">{formatTime(currentTime)}</span>
            <div className="progress-bar" id="progress-bar" style={{ width: `${currentPct}%` }}></div>
            <span aria-hidden="true" className="progress-indicator" style={{ left: `${currentPct}%` }} />
            <span id="total_time" className="total_time time">{formatTime(duration)}</span>
          </div>
        </div>

        <div className="player-right-container">
          <div className="volume-control">
            <VolumeControl />
          </div>
          <img src="/assets/images/icons/side_cartoon.gif" className="side_cartoon" alt="cartoon" />
        </div>

        <div className="active-lyric-line">{activeLyric?.text || ""}</div>
      </div>

      <AnimatePresence>
        {lyricsOpen && (
          <motion.div
            id="lyrics-container"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ display: 'block' }}
            ref={lyricsContainerRef}
            role="region"
            aria-label="Lyrics display"
          >
            {parsedLyrics.length > 0 ? (
              parsedLyrics.map((line) => (
                <div
                  key={line.time}
                  className={`lyrics-line ${activeLyric === line ? 'active' : ''}`}
                  onClick={() => seek(line.time)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      seek(line.time);
                    }
                  }}
                  style={{ cursor: 'pointer', padding: '10px', transition: '0.3s' }}
                  role="button"
                  tabIndex={0}
                >
                  {line.text}
                </div>
              ))
            ) : (
              <div className="no-lyrics" style={{ color: '#fff', textAlign: 'center', marginTop: 20 }}>No lyrics found</div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PlayerControl;
