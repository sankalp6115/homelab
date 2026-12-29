import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { buildApiUrl } from '../utils/api';
import { getAssetUrl } from '../utils/assets';
import { useSettingsStore } from '../stores/useSettingsStore';

const DEFAULT_ART = '/assets/album-arts/song-icon5.png';

export const queryKeys = {
  songs: (apiBase) => ['songs', apiBase || 'default'],
  lyrics: (apiBase) => ['lyrics', apiBase || 'default'],
  playlists: (apiBase) => ['playlists', apiBase || 'default'],
  playlist: (apiBase, id) => ['playlist', apiBase || 'default', String(id)],
  artists: (apiBase) => ['artists', apiBase || 'default'],
  artist: (apiBase, id) => ['artist', apiBase || 'default', String(id)],
  wallpapers: (apiBase) => ['wallpapers', apiBase || 'default'],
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

export function usePlaylist(id) {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.playlist(apiBase, id),
    enabled: Boolean(id),
    // Smart playlists change dynamically as songs are played, so keep staleTime shorter
    staleTime: id === 'forgotten-favorites' ? 15_000 : 60_000,
    queryFn: async () => {
      const res = await fetch(buildApiUrl(`/api/playlists/${id}`));
      if (!res.ok) throw new Error('Failed to load playlist');
      const data = await res.json();
      return {
        ...data,
        poster: getAssetUrl(data.poster),
        songs: Array.isArray(data.songs) ? data.songs.map(normalizeSong) : [],
      };
    },
  });
}

export function useArtists() {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.artists(apiBase),
    queryFn: async () => {
      const res = await fetch(buildApiUrl('/api/artists'));
      if (!res.ok) throw new Error('Failed to load artists');
      return res.json();
    },
  });
}

export function useArtist(id) {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.artist(apiBase, id),
    enabled: Boolean(id),
    queryFn: async () => {
      const res = await fetch(buildApiUrl(`/api/artists/${id}`));
      if (!res.ok) throw new Error('Failed to load artist');
      const data = await res.json();
      return {
        ...data,
        image: getAssetUrl(data.image),
        songs: Array.isArray(data.songs) ? data.songs.map(normalizeSong) : [],
      };
    },
  });
}

export function useUploadArtistImage(id) {
  const qc = useQueryClient();
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useMutation({
    mutationFn: async (formData) => {
      const res = await fetch(buildApiUrl(`/api/artists/${id}/image`), {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error('Failed to upload artist image');
      return res.json();
    },
    onSuccess: (data) => {
      const busted = `${getAssetUrl(data.image)}?t=${Date.now()}`;
      qc.setQueryData(queryKeys.artist(apiBase, id), (old) =>
        old ? { ...old, image: busted } : old
      );
      qc.invalidateQueries({ queryKey: queryKeys.artists(apiBase) });
    },
  });
}

export function useWallpapers() {
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useQuery({
    queryKey: queryKeys.wallpapers(apiBase),
    queryFn: async () => {
      const res = await fetch(buildApiUrl('/api/wallpaper'));
      if (!res.ok) throw new Error('Failed to load wallpapers');
      return res.json();
    },
  });
}

export function useUploadWallpaper() {
  const qc = useQueryClient();
  const apiBase = useSettingsStore((s) => s.apiBase);
  return useMutation({
    mutationFn: async (formData) => {
      const res = await fetch(buildApiUrl('/api/wallpaper/upload'), {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Upload failed');
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.wallpapers(apiBase) });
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
    refetchPlaylists: (playlistId = null) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.playlists(apiBase) }),
        ...(playlistId
          ? [qc.invalidateQueries({ queryKey: queryKeys.playlist(apiBase, playlistId) })]
          : []),
      ]),
  };
}
