import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import Fuse from 'fuse.js';
import { buildApiUrl } from '../utils/api';
import { getRandomFallbackArt } from '../utils/assets';
import { useProgressStore } from './useProgressStore';
import { useSettingsStore } from './useSettingsStore';

const defaultCurrentArt = getRandomFallbackArt();
const defaultNextArt = getRandomFallbackArt(defaultCurrentArt);

let playSession = {
  song: null,
  startedAt: null,
  accumulatedMs: 0,
  segmentStartMs: null,
  playlistId: null,
  artistId: null,
};

export function startPlaySession(song, contextMeta = null) {
  if (!song) return;
  playSession = {
    song,
    startedAt: Date.now(),
    accumulatedMs: 0,
    segmentStartMs: Date.now(),
    playlistId: contextMeta?.playlistId ?? null,
    artistId: contextMeta?.artistId ?? null,
  };
}

export function pausePlaySession() {
  if (playSession.segmentStartMs !== null) {
    playSession.accumulatedMs += Math.max(0, Date.now() - playSession.segmentStartMs);
    playSession.segmentStartMs = null;
  }
}

export function resumePlaySession(fallbackSong = null) {
  if (!playSession.song && fallbackSong) {
    startPlaySession(fallbackSong);
  } else if (playSession.segmentStartMs === null && playSession.song) {
    playSession.segmentStartMs = Date.now();
  }
}

export function flushPlayEvent(endReason, useBeacon = false) {
  if (!playSession.song || !playSession.startedAt) return;

  const nowMs = Date.now();
  let totalMs = playSession.accumulatedMs;
  if (playSession.segmentStartMs !== null) {
    totalMs += Math.max(0, nowMs - playSession.segmentStartMs);
  }

  const { song, startedAt, playlistId, artistId } = playSession;
  playSession = {
    song: null,
    startedAt: null,
    accumulatedMs: 0,
    segmentStartMs: null,
    playlistId: null,
    artistId: null,
  };

  if (totalMs < 0) totalMs = 0;

  const audioEl = usePlayerStore.getState().audioEl;
  const durationSec = audioEl?.duration || song.duration || 0;
  const completionPct = durationSec > 0
    ? Math.min(1, Math.max(0, totalMs / (durationSec * 1000)))
    : (endReason === 'finished' ? 1 : 0);

  const payload = JSON.stringify({
    track_id: String(song.id),
    playlist_id: playlistId,
    album: song.album || null,
    artist_id: artistId,
    started_at: new Date(startedAt).toISOString(),
    ended_at: new Date(nowMs).toISOString(),
    ms_played: Math.round(totalMs),
    completion_pct: Number(completionPct.toFixed(4)),
    end_reason: endReason,
  });

  const url = buildApiUrl('/api/history/events');
  if (useBeacon && navigator.sendBeacon) {
    navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' }));
  } else {
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }
}

export function parseLyrics(text) {
  if (!text) return [];
  return text.split('\n').map((line) => {
    const match = line.match(/^\[(\d+):(\d+)\.(\d+)\](.*)/);
    if (match) {
      return {
        time: parseInt(match[1], 10) * 60 + parseInt(match[2], 10) + parseInt(match[3], 10) / 1000,
        text: match[4].trim(),
      };
    }
    return { time: null, text: line.trim() };
  }).filter((l) => l.text);
}

function buildShuffleIndices(length, currentIndex) {
  const indices = Array.from({ length }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const pos = indices.indexOf(currentIndex);
  return { indices, pointer: pos !== -1 ? pos : 0 };
}

export const usePlayerStore = create(
  persist(
    (set, get) => ({
      songs: [],
      lyrics: [],
      activeQueue: [],
      currentSongIndex: 0,
      isPlaying: false,
      isShuffled: false,
      shuffledIndices: [],
      shufflePointer: 0,
      isLooped: false,
      volume: 50,
      playbackRate: 1.0,
      is3dEnabled: false,
      auraEngine: null,
      audioEl: null,
      searchQuery: '',
      searchResults: [],
      recentSongIds: [],
      isRestored: false,
      defaultCurrentArt,
      defaultNextArt,

      setAudioEl: (audioEl) => set({ audioEl }),
      setAuraEngine: (auraEngine) => set({ auraEngine }),

      syncLibrary: (songs, lyrics) => {
        const state = get();
        const updates = { songs, lyrics };

        if (songs.length > 0 && !state.isRestored) {
          const savedId = localStorage.getItem('melodious_current_song_id:v1');
          const savedTime = localStorage.getItem('melodious_current_time:v1');
          if (savedId) {
            const idx = songs.findIndex((s) => String(s.id) === String(savedId));
            if (idx !== -1) {
              updates.currentSongIndex = idx;
              if (savedTime) {
                useProgressStore.getState().setCurrentTime(Number(savedTime));
              }
            }
          }
          updates.isRestored = true;
        }

        if (state.isShuffled && songs.length > 0 && state.shuffledIndices.length !== songs.length) {
          const idx = updates.currentSongIndex ?? state.currentSongIndex;
          const { indices, pointer } = buildShuffleIndices(songs.length, idx);
          updates.shuffledIndices = indices;
          updates.shufflePointer = pointer;
        }

        if (state.searchQuery) {
          const fuse = new Fuse(songs, { threshold: 0.4, keys: ['title', 'artists', 'album', 'genre'] });
          updates.searchResults = fuse.search(state.searchQuery).map((r) => r.item.id);
        }

        set(updates);
      },

      setActiveQueue: (activeQueue) => set({ activeQueue }),

      setSearchQuery: (searchQuery) => {
        const { songs } = get();
        if (!searchQuery) {
          set({ searchQuery: '', searchResults: [] });
          return;
        }
        const fuse = new Fuse(songs, { threshold: 0.4, keys: ['title', 'artists', 'album', 'genre'] });
        set({ searchQuery, searchResults: fuse.search(searchQuery).map((r) => r.item.id) });
      },

      addToRecents: (songId) => {
        const maxRecents = useSettingsStore.getState().maxRecents;
        set((state) => ({
          recentSongIds: [songId, ...state.recentSongIds.filter((id) => String(id) !== String(songId))].slice(0, maxRecents),
        }));
      },

      playSong: (index, queue = null, isFromRecents = false, contextMeta = null) => {
        flushPlayEvent('skipped');
        const state = get();
        const targetQueue = queue || (state.activeQueue.length > 0 ? state.activeQueue : state.songs);
        const song = targetQueue[index];

        if (song) {
          startPlaySession(song, contextMeta);
          if (!isFromRecents) state.addToRecents(song.id);
        }

        useProgressStore.getState().setCurrentTime(0);
        try { localStorage.setItem('melodious_current_time:v1', '0'); } catch {}
        if (state.audioEl) state.audioEl.currentTime = 0;

        let shufflePointer = state.shufflePointer;
        if (state.isShuffled && state.shuffledIndices.length > 0) {
          const pos = state.shuffledIndices.indexOf(index);
          if (pos !== -1) shufflePointer = pos;
        }

        set({
          ...(queue ? { activeQueue: queue } : {}),
          currentSongIndex: index,
          shufflePointer,
          isPlaying: true,
        });
      },

      togglePlayPause: () => {
        const { audioEl, isPlaying } = get();
        if (!audioEl) return;
        if (isPlaying) {
          audioEl.pause();
          set({ isPlaying: false });
        } else {
          audioEl.play().catch(() => {});
          set({ isPlaying: true });
        }
      },

      nextSong: (endReason = 'skipped') => {
        if (typeof endReason !== 'string') endReason = 'skipped';
        flushPlayEvent(endReason);
        const state = get();
        const queue = state.activeQueue.length > 0 ? state.activeQueue : state.songs;
        if (queue.length === 0) return;

        useProgressStore.getState().setCurrentTime(0);
        try { localStorage.setItem('melodious_current_time:v1', '0'); } catch {}
        if (state.audioEl) state.audioEl.currentTime = 0;

        let nextIdx;
        let nextPointer = state.shufflePointer;
        if (state.isShuffled && queue.length > 0) {
          let indices = state.shuffledIndices;
          if (indices.length !== queue.length) {
            const rebuilt = buildShuffleIndices(queue.length, state.currentSongIndex);
            indices = rebuilt.indices;
            nextPointer = rebuilt.pointer;
          }
          nextPointer = (nextPointer + 1) % indices.length;
          nextIdx = indices[nextPointer];
          if (queue[nextIdx]) startPlaySession(queue[nextIdx]);
          set({ currentSongIndex: nextIdx, shufflePointer: nextPointer, shuffledIndices: indices, isPlaying: true });
          return;
        } else {
          nextIdx = (state.currentSongIndex + 1) % queue.length;
        }

        if (queue[nextIdx]) startPlaySession(queue[nextIdx]);
        set({ currentSongIndex: nextIdx, shufflePointer: nextPointer, isPlaying: true });
      },

      prevSong: () => {
        const state = get();
        const queue = state.activeQueue.length > 0 ? state.activeQueue : state.songs;
        if (queue.length === 0) return;

        if (state.audioEl && state.audioEl.currentTime > 3) {
          state.audioEl.currentTime = 0;
          return;
        }

        flushPlayEvent('skipped');
        useProgressStore.getState().setCurrentTime(0);
        try { localStorage.setItem('melodious_current_time:v1', '0'); } catch {}
        if (state.audioEl) state.audioEl.currentTime = 0;

        let prevIdx;
        let prevPointer = state.shufflePointer;
        if (state.isShuffled && queue.length > 0) {
          let indices = state.shuffledIndices;
          if (indices.length !== queue.length) {
            const rebuilt = buildShuffleIndices(queue.length, state.currentSongIndex);
            indices = rebuilt.indices;
            prevPointer = rebuilt.pointer;
          }
          prevPointer = (prevPointer - 1 + indices.length) % indices.length;
          prevIdx = indices[prevPointer];
          if (queue[prevIdx]) startPlaySession(queue[prevIdx]);
          set({ currentSongIndex: prevIdx, shufflePointer: prevPointer, shuffledIndices: indices, isPlaying: true });
          return;
        } else {
          prevIdx = (state.currentSongIndex - 1 + queue.length) % queue.length;
        }

        if (queue[prevIdx]) startPlaySession(queue[prevIdx]);
        set({ currentSongIndex: prevIdx, shufflePointer: prevPointer, isPlaying: true });
      },

      addToQueueNext: (song) => {
        const state = get();
        const queue = state.activeQueue.length > 0 ? state.activeQueue : state.songs;
        const newQueue = [...queue];
        newQueue.splice(state.currentSongIndex + 1, 0, song);
        set({ activeQueue: newQueue });
      },

      addToQueueLast: (song) => {
        const state = get();
        const queue = state.activeQueue.length > 0 ? state.activeQueue : state.songs;
        set({ activeQueue: [...queue, song] });
      },

      setIsShuffled: (val) => {
        const state = get();
        const next = typeof val === 'function' ? val(state.isShuffled) : val;
        if (next && state.songs.length > 0) {
          const { indices, pointer } = buildShuffleIndices(state.songs.length, state.currentSongIndex);
          set({ isShuffled: true, shuffledIndices: indices, shufflePointer: pointer });
        } else {
          set({ isShuffled: false, shuffledIndices: [] });
        }
      },

      setIsLooped: (val) => set((s) => ({ isLooped: typeof val === 'function' ? val(s.isLooped) : val })),
      setVolume: (val) => set((s) => {
        const raw = typeof val === 'function' ? val(s.volume) : val;
        const clamped = Number.isFinite(Number(raw)) ? Math.max(0, Math.min(100, Number(raw))) : s.volume;
        return { volume: clamped };
      }),
      setPlaybackRate: (val) => set((s) => {
        const raw = typeof val === 'function' ? val(s.playbackRate) : val;
        return { playbackRate: Number.isFinite(Number(raw)) ? Number(raw) : s.playbackRate };
      }),

      setIs3dEnabled: (val) => {
        const next = typeof val === 'function' ? val(get().is3dEnabled) : val;
        const { auraEngine } = get();
        if (auraEngine?.aura && auraEngine.aura.isEnabled() !== next) {
          auraEngine.aura.setEnabled(next);
        }
        set({ is3dEnabled: next });
      },

      toggle3d: () => {
        const { auraEngine, is3dEnabled } = get();
        if (auraEngine?.ctx?.state === 'suspended') {
          auraEngine.ctx.resume().catch(() => {});
        }
        const next = !is3dEnabled;
        if (auraEngine?.aura && auraEngine.aura.isEnabled() !== next) {
          auraEngine.aura.setEnabled(next);
        }
        set({ is3dEnabled: next });
      },

      seek: (time) => {
        const { audioEl } = get();
        if (audioEl) {
          audioEl.currentTime = time;
          useProgressStore.getState().setCurrentTime(time);
        }
      },

      getNextSongInfo: () => {
        const state = get();
        const queue = state.activeQueue.length > 0 ? state.activeQueue : state.songs;
        if (queue.length === 0) return null;
        if (state.isShuffled && state.shuffledIndices.length > 0) {
          const nextPointer = (state.shufflePointer + 1) % state.shuffledIndices.length;
          return queue[state.shuffledIndices[nextPointer]];
        }
        return queue[(state.currentSongIndex + 1) % queue.length];
      },
    }),
    {
      name: 'melodious_player_store:v1',
      partialize: (state) => ({
        isShuffled: state.isShuffled,
        isLooped: state.isLooped,
        volume: state.volume,
        playbackRate: state.playbackRate,
        is3dEnabled: state.is3dEnabled,
        recentSongIds: state.recentSongIds,
      }),
    }
  )
);

export const selectCurrentSong = (state) =>
  state.activeQueue.length > 0 ? state.activeQueue[state.currentSongIndex] : state.songs[state.currentSongIndex];
