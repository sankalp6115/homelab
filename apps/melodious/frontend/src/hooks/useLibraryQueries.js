import { useQuery, useQueryClient } from '@tanstack/react-query';
import { buildApiUrl } from '../utils/api';
import { getAssetUrl } from '../utils/assets';
import { useSettingsStore } from '../stores/useSettingsStore';

const DEFAULT_ART = '/assets/album-arts/song-icon5.png';

export const queryKeys = {
  songs: (apiBase) => ['songs', apiBase || 'default'],
  lyrics: (apiBase) => ['lyrics', apiBase || 'default'],
  playlists: (apiBase) => ['playlists', apiBase || 'default'],
  forgottenFavorites: (apiBase, days = 30) => ['songs', 'forgotten-favorites', apiBase || 'default', days],
  recentlyPlayed: (apiBase, limit = 25) => ['songs', 'recently-played', apiBase || 'default', limit],
};

function normalizeSong(song) {
  return {
    ...song,
    file: buildApiUrl(`/api/songs/stream/${encodeURIComponent(song.file)}`),
    albumArt: getAssetUrl(song.albumArt) || DEFAULT_ART,
    artists: Array.isArray(song.artists) ? song.artists : (song.artists ? [song.artists] : []),
  };
}

export function useSongs() {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.songs(apiBase),
    queryFn: async () => {
      const res = await fetch(buildApiUrl('/api/songs'));
      if (!res.ok) throw new Error('Failed to load songs');
      const data = await res.json();
      return Array.isArray(data) ? data.map(normalizeSong) : [];
    },
  });
}

export function useLyrics() {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.lyrics(apiBase),
    queryFn: async () => {
      const res = await fetch(buildApiUrl('/api/lyrics'));
      if (!res.ok) throw new Error('Failed to load lyrics');
      return res.json();
    },
  });
}

export function usePlaylists() {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.playlists(apiBase),
    queryFn: async () => {
      const res = await fetch(buildApiUrl('/api/playlists'));
      if (!res.ok) throw new Error('Failed to load playlists');
      return res.json();
    },
  });
}

export function useForgottenFavorites(days = 30, minPlays = 3, limit = 25) {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.forgottenFavorites(apiBase, days),
    queryFn: async () => {
      const res = await fetch(buildApiUrl(`/api/songs/forgotten-favorites?days=${days}&min_plays=${minPlays}&limit=${limit}`));
      if (!res.ok) throw new Error('Failed to load forgotten favorites');
      const data = await res.json();
      return Array.isArray(data) ? data.map(normalizeSong) : [];
    },
  });
}

export function useRecentlyPlayed(limit = 25) {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.recentlyPlayed(apiBase, limit),
    queryFn: async () => {
      const res = await fetch(buildApiUrl(`/api/songs/recently-played?limit=${limit}`));
      if (!res.ok) throw new Error('Failed to load recently played');
      const data = await res.json();
      return Array.isArray(data) ? data.map(normalizeSong) : [];
    },
  });
}

export function useLibraryRefetch() {
  const qc = useQueryClient();
  const apiBase = useSettingsStore((s) => s.apiBase);

  return {
    refetchSongs: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.songs(apiBase) }),
        qc.invalidateQueries({ queryKey: queryKeys.lyrics(apiBase) }),
      ]),
    refetchPlaylists: () => qc.invalidateQueries({ queryKey: queryKeys.playlists(apiBase) }),
  };
}
