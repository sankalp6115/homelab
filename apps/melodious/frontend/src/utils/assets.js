import { getApiBase } from './api';

const FALLBACK_SONG_ICONS = [
  'album-arts/fallback/song-icon2.png',
  'album-arts/fallback/song-icon3.png',
  'album-arts/fallback/song-icon4.png',
  'album-arts/fallback/song-icon5.png',
  'album-arts/fallback/song-icon7.png',
  'album-arts/fallback/song-icon8.png',
  'album-arts/fallback/song-icon9.png',
  'album-arts/fallback/song-icon10.png',
  'album-arts/fallback/song-icon11.png',
  'album-arts/fallback/song-icon12.png',
  'album-arts/fallback/song-icon13.png',
];

export const getRandomFallbackArt = (excludePath = null) => {
  const pool = excludePath
    ? FALLBACK_SONG_ICONS.filter(p => getAssetUrl(p) !== excludePath)
    : FALLBACK_SONG_ICONS;
  const pick = pool[Math.floor(Math.random() * pool.length)] || FALLBACK_SONG_ICONS[0];
  return getAssetUrl(pick);
};

export const getAssetUrl = (path) => {
  const DEFAULT_ART = '/assets/album-arts/song-icon5.png';

  if (!path || path === 'None' || path === 'null' || path === 'undefined') return null;
  if (path.startsWith('http')) return path;

  let cleanPath = path
    .replace(/^\/+/, '')
    .replace(/^\.\.\/\.\.\/Assets\/Images\//i, '')
    .replace(/^\.\.\/\.\.\//, '')
    .replace(/^assets\//i, '')
    .replace(/^playlist-poster\//i, 'playlist-posters/')
    .replace(/^album-art\//i, 'album-arts/')
    .replace(/^artist-image\//i, 'artist-images/')
    .replace(/^\/+/, '');

  const apiBase = getApiBase();
  if (!path) return null;

  if (!cleanPath) {
    return apiBase ? `${apiBase}/assets` : DEFAULT_ART;
  }

  return apiBase ? `${apiBase}/assets/${cleanPath}` : `/assets/${cleanPath}`;
};
