import { useEffect, useState } from 'react';

const DEFAULT_MEDIA_ART = '/icons/icon512.png';
const NO_SONG_ART = '/assets/album-arts/song-icon5.png';
const MAX_EDGE = 256;

function thumbnailFromImage(image) {
  const { naturalWidth, naturalHeight } = image;
  if (!naturalWidth || !naturalHeight) return null;

  const scale = Math.min(1, MAX_EDGE / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));

  try {
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL('image/webp', 0.85);
    if (src === 'data:,') return null;
    return { src, sizes: `${canvas.width}x${canvas.height}` };
  } catch {
    // Third-party images without CORS can display, but their pixels aren't readable.
    return null;
  }
}

export function useMediaSessionMetadata(song) {
  const [loadedCover, setLoadedCover] = useState(null);
  const session = navigator.mediaSession;
  const supported = Boolean(session) && typeof MediaMetadata === 'function';
  const coverSrc = song?.albumArt;
  const hasCover = Boolean(coverSrc && coverSrc !== NO_SONG_ART);

  const onCoverLoad = ({ currentTarget }) => {
    if (!supported || !hasCover) return;
    // Reuse the decoded player image; never give the OS a cover URL to download.
    setLoadedCover({ url: coverSrc, artwork: thumbnailFromImage(currentTarget) });
  };

  const onCoverError = () => {
    if (supported && hasCover) setLoadedCover({ url: coverSrc, artwork: null });
  };

  const title = song ? song.title || 'Unknown Title' : null;
  const artists = Array.isArray(song?.artists) ? song.artists.filter(Boolean).join(', ') : song?.artists;
  const artist = artists || 'Unknown Artist';
  const album = song?.album || '';
  const cover = hasCover && loadedCover?.url === coverSrc ? loadedCover : null;
  const artwork = cover?.artwork;
  const needsFallback = !hasCover || (cover !== null && !artwork);

  useEffect(() => {
    if (!supported) return;
    session.metadata = title === null ? null : new MediaMetadata({
      title,
      artist,
      album,
      artwork: artwork ? [artwork] : needsFallback
        ? [{ src: new URL(DEFAULT_MEDIA_ART, document.baseURI).href }]
        : [],
    });
  }, [session, supported, title, artist, album, coverSrc, artwork, needsFallback]);

  useEffect(() => {
    if (!supported) return;
    return () => { session.metadata = null; };
  }, [session, supported]);

  return { onCoverLoad, onCoverError };
}
