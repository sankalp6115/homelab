import { useState, useEffect } from 'react';
import { getApiBase } from '../../utils/api';
import { getRandomFallbackArt } from '../../utils/assets';

// A separate Melodious API permits CORS so the player can also read its cover
// pixels. Use the same request mode in every song image so Chrome can share it.
function artworkCrossOrigin(src) {
  const apiBase = getApiBase();
  if (!apiBase || !src) return undefined;

  try {
    const origin = new URL(src, document.baseURI).origin;
    if (origin !== window.location.origin && origin === new URL(apiBase, document.baseURI).origin) {
      return 'anonymous';
    }
  } catch {
    // Let the image use its normal error handling.
  }
  return undefined;
}

export default function SongCover({ src, onError, ...props }) {
  const [imgSrc, setImgSrc] = useState(() => src || getRandomFallbackArt());

  useEffect(() => {
    setImgSrc(src || getRandomFallbackArt());
  }, [src]);

  const handleError = (e) => {
    if (onError) onError(e);
    setImgSrc(prev => {
      const next = getRandomFallbackArt(prev);
      return next === prev ? undefined : next;
    });
  };

  return <img {...props} crossOrigin={artworkCrossOrigin(imgSrc)} src={imgSrc} onError={handleError} />;
}
