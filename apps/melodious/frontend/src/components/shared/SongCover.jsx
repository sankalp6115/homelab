import { useState, useEffect, useRef } from 'react';
import { getApiBase } from '../../utils/api';
import { getRandomFallbackArt } from '../../utils/assets';

const INLINE_FALLBACK_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
  '<svg fill={"#000000"} height={"1em"} width={"1em"} version={"1.1"} id={(id + "-1")} viewBox={"0 0 462.47 462.47"} xmlSpace={"preserve"} aria-hidden={"true"} focusable={"false"} {...props}><path id={(id + "-2")} d={"M455.585,10.396c0-6.654-6.179-11.594-12.659-10.142L162.271,62.98c-4.75,1.061-8.126,5.275-8.126,10.142  c0,3.575,0,286.795,0,290.482c-17.386-13.946-40.949-20.093-63.238-20.093c-45.419,0-84.022,25.371-84.022,59.48  c0,34.096,38.582,59.479,84.022,59.479c45.443,0,84.023-25.384,84.023-59.479V182.254l259.871-58.08V300.88  c-17.418-13.969-40.995-20.093-63.238-20.093c-45.43,0-84.023,25.376-84.023,59.479c0,34.093,38.577,59.479,84.023,59.479  c45.443,0,84.023-25.384,84.023-59.479C455.585,319.691,455.585,14.427,455.585,10.396z M434.8,23.368v17.155L174.93,98.603V81.448  L434.8,23.368z M90.907,441.685c-34.279,0-63.237-17.72-63.237-38.694c0-20.976,28.959-38.695,63.237-38.695  s63.238,17.72,63.238,38.695C154.145,423.966,125.185,441.685,90.907,441.685z M174.93,160.957V119.9L434.8,61.819v41.057  L174.93,160.957z M371.562,378.96c-34.279,0-63.238-17.72-63.238-38.694s28.96-38.694,63.238-38.694s63.238,17.72,63.238,38.694  S405.841,378.96,371.562,378.96z"} /></svg>'
  );

// A separate Melodious API permits CORS so the player can also read its cover
// pixels. Use the same request mode in every song image so Chrome can share it.
function artworkCrossOrigin(src) {
  const apiBase = getApiBase();
  if (!apiBase || !src || src.startsWith('data:')) return undefined;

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
  const retryCountRef = useRef(0);

  useEffect(() => {
    retryCountRef.current = 0;
    setImgSrc(src || getRandomFallbackArt());
  }, [src]);

  const handleError = (e) => {
    if (onError) onError(e);
    if (retryCountRef.current === 0) {
      retryCountRef.current = 1;
      setImgSrc((prev) => getRandomFallbackArt(prev));
    } else if (retryCountRef.current === 1) {
      retryCountRef.current = 2;
      setImgSrc(INLINE_FALLBACK_SVG);
    }
  };

  return <img {...props} crossOrigin={artworkCrossOrigin(imgSrc)} src={imgSrc} onError={handleError} />;
}
