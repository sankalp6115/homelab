import React, { useState } from 'react';
import {
  Activity,
  Ban,
  BellRing,
  Globe,
  Keyboard,
  Lightbulb,
  Quote,
  Tv,
} from 'lucide-react';

const LUCIDE_MAP = {
  Activity,
  Ban,
  BellRing,
  Globe,
  Keyboard,
  Lightbulb,
  Quote,
  Tv,
};

export default function AppIcon({ app, size = 'md' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const IconComp = app.lucide ? LUCIDE_MAP[app.lucide] || Globe : Globe;
  const bg = app.gradient || 'linear-gradient(145deg, #1e293b, #334155)';
  const showImage = Boolean(app.icon) && !imgFailed;

  return (
    <div className={`mac-squircle-wrap mac-squircle-wrap-${size}`}>
      {size === 'md' && (
        <div
          className="mac-squircle-aura"
          style={{ background: bg }}
          aria-hidden="true"
        />
      )}
      <div className={`mac-squircle mac-squircle-${size}`} style={{ background: bg }}>
        <div className="mac-squircle-inner-ring" aria-hidden="true" />
        <div className="mac-squircle-gloss" aria-hidden="true" />
        {showImage ? (
          <img
            src={app.icon}
            alt={app.name}
            className="mac-squircle-img"
            draggable={false}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <IconComp className="mac-squircle-lucide" strokeWidth={2} />
        )}
      </div>
    </div>
  );
}
