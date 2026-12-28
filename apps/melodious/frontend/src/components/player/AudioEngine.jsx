import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Aura3D } from '@aura3d/js/audio/Aura3D.js';
import { DEFAULT_PRESET } from '@aura3d/js/audio/presets.js';
import { useSongs, useLyrics } from '../../hooks/useLibraryQueries';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useProgressStore } from '../../stores/useProgressStore';
import {
  usePlayerStore,
  selectCurrentSong,
  flushPlayEvent,
  pausePlaySession,
  resumePlaySession,
} from '../../stores/usePlayerStore';

const DEFAULT_WALLPAPER = '/assets/images/backgrounds/BG2.jpg';

const AppWallpaper = ({ source }) => {
  const [src, setSrc] = useState(source);
  if (!src) return null;

  return (
    <img
      className="app-wallpaper"
      src={src}
      alt=""
      onError={() => setSrc(src === DEFAULT_WALLPAPER ? null : DEFAULT_WALLPAPER)}
    />
  );
};

export default function AudioEngine() {
  const audioRef = useRef(null);
  const { data: songsData } = useSongs();
  const { data: lyricsData } = useLyrics();

  const wallpaper = useSettingsStore((s) => s.wallpaper);
  const updateWallpaper = useSettingsStore((s) => s.updateWallpaper);

  const songs = usePlayerStore((s) => s.songs);
  const activeQueue = usePlayerStore((s) => s.activeQueue);
  const currentSongIndex = usePlayerStore((s) => s.currentSongIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const volume = usePlayerStore((s) => s.volume);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const isLooped = usePlayerStore((s) => s.isLooped);
  const isRestored = usePlayerStore((s) => s.isRestored);
  const currentSong = usePlayerStore(selectCurrentSong);

  const syncLibrary = usePlayerStore((s) => s.syncLibrary);
  const setAudioEl = usePlayerStore((s) => s.setAudioEl);
  const setAuraEngine = usePlayerStore((s) => s.setAuraEngine);
  const setIs3dEnabled = usePlayerStore((s) => s.setIs3dEnabled);
  const nextSong = usePlayerStore((s) => s.nextSong);
  const prevSong = usePlayerStore((s) => s.prevSong);

  // Sync TanStack Query library data into Zustand player store
  useEffect(() => {
    if (songsData) {
      syncLibrary(songsData, lyricsData || []);
    }
  }, [songsData, lyricsData, syncLibrary]);

  // Wallpaper cross-tab sync
  useEffect(() => {
    const channel = new BroadcastChannel('melodious_wallpaper_channel');
    channel.onmessage = (event) => {
      if (event.data?.type === 'WALLPAPER_CHANGED') {
        updateWallpaper(event.data.wallpaper);
      }
    };
    return () => channel.close();
  }, [updateWallpaper]);

  // Flush active play event on tab close
  useEffect(() => {
    const onUnload = () => flushPlayEvent('manual_stop', true);
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  // Persist current song ID
  useEffect(() => {
    if (!isRestored || !currentSong) return;
    try {
      localStorage.setItem('melodious_current_song_id:v1', String(currentSong.id));
    } catch {}
  }, [currentSong, isRestored]);

  // Reset playback position when track index changes after restore
  const prevSongIndexRef = useRef(currentSongIndex);
  useEffect(() => {
    if (isRestored && prevSongIndexRef.current !== currentSongIndex) {
      useProgressStore.getState().setCurrentTime(0);
      try { localStorage.setItem('melodious_current_time:v1', '0'); } catch {}
      if (audioRef.current) audioRef.current.currentTime = 0;
    }
    prevSongIndexRef.current = currentSongIndex;
  }, [currentSongIndex, isRestored]);

  // Media Session API integration
  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session) return;

    const handlers = {
      play: () => {
        audioRef.current?.play().then(() => usePlayerStore.setState({ isPlaying: true })).catch(() => {});
      },
      pause: () => {
        audioRef.current?.pause();
        usePlayerStore.setState({ isPlaying: false });
      },
      previoustrack: prevSong,
      nexttrack: () => nextSong('skipped'),
    };
    const registered = [];
    for (const [action, handler] of Object.entries(handlers)) {
      try {
        session.setActionHandler(action, handler);
        registered.push(action);
      } catch {}
    }

    return () => {
      for (const action of registered) session.setActionHandler(action, null);
    };
  }, [prevSong, nextSong]);

  const hasAudio = songs.length > 0;

  // Initialize Web Audio + Aura3D pipeline once per <audio> element
  useEffect(() => {
    const audioElement = audioRef.current;
    if (!hasAudio || !audioElement) return;

    setAudioEl(audioElement);

    if (!audioElement.__melodiousAudio) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioContextClass({ latencyHint: 'interactive' });
      const source = ctx.createMediaElementSource(audioElement);
      const aura = new Aura3D(ctx);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.8;

      let savedPreset = DEFAULT_PRESET;
      try {
        const stored = localStorage.getItem('aura3d.preset');
        if (stored && Aura3D.presets[stored]) savedPreset = stored;
      } catch {}
      aura.setPreset(savedPreset);
      aura.setEnabled(usePlayerStore.getState().is3dEnabled);

      source.connect(aura.input);
      aura.output.connect(analyser);
      analyser.connect(ctx.destination);

      audioElement.__melodiousAudio = { ctx, source, aura, analyser, output: aura.output };
    }

    const engine = audioElement.__melodiousAudio;
    setAuraEngine(engine);

    const unsubscribe = engine.aura.rack.subscribe(() => {
      setIs3dEnabled(engine.aura.isEnabled());
    });

    const handlePlay = () => {
      if (engine.ctx.state === 'suspended') {
        engine.ctx.resume().catch(() => {});
      }
    };
    audioElement.addEventListener('play', handlePlay);

    return () => {
      unsubscribe();
      audioElement.removeEventListener('play', handlePlay);
    };
  }, [hasAudio, setAudioEl, setAuraEngine, setIs3dEnabled]);

  useLayoutEffect(() => {
    if (!hasAudio || !audioRef.current) return;
    const safeVol = Number.isFinite(volume) ? Math.max(0, Math.min(100, volume)) : 50;
    const safeRate = Number.isFinite(playbackRate) ? playbackRate : 1;
    audioRef.current.volume = (safeVol / 100) * 0.7;
    audioRef.current.playbackRate = safeRate;
    audioRef.current.loop = isLooped;
  }, [hasAudio, volume, playbackRate, isLooped]);

  useEffect(() => {
    if (audioRef.current && (activeQueue.length > 0 || songs.length > 0)) {
      const savedTime = useProgressStore.getState().currentTime;
      if (isRestored && savedTime > 0 && audioRef.current.currentTime === 0) {
        audioRef.current.currentTime = savedTime;
      }
      if (isPlaying) {
        const t = setTimeout(() => {
          audioRef.current?.play().catch(() => {});
        }, 50);
        return () => clearTimeout(t);
      }
    }
  }, [currentSongIndex, isPlaying, activeQueue, songs, isRestored]);

  return (
    <>
      <AppWallpaper key={wallpaper} source={wallpaper || DEFAULT_WALLPAPER} />
      {hasAudio && (
        <audio
          ref={audioRef}
          src={currentSong?.file}
          onTimeUpdate={() => {
            if (audioRef.current) {
              const ct = audioRef.current.currentTime;
              const dur = audioRef.current.duration || 0;
              useProgressStore.getState().setProgress(ct, dur);
              if (isRestored) {
                try { localStorage.setItem('melodious_current_time:v1', String(ct)); } catch {}
              }
            }
          }}
          onPlay={() => resumePlaySession(currentSong)}
          onPause={() => pausePlaySession()}
          onEnded={() => {
            if (isLooped) {
              flushPlayEvent('finished');
            } else {
              nextSong('finished');
            }
          }}
          autoPlay={isPlaying}
          crossOrigin="anonymous"
        />
      )}
    </>
  );
}
