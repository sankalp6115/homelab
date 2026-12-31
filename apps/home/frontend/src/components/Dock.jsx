import React, { useState } from 'react';
import { motion } from 'framer-motion';
import AppIcon from './AppIcon';
import { buildAppUrl } from '../utils/homelabConfig';

export default function Dock({ apps, config, statusMap = {} }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const pinned = apps.filter((a) => a.dockPinned);

  return (
    <div className="mac-dock-outer">
      <nav className="mac-dock" aria-label="Pinned Apps Dock" onMouseLeave={() => setHoveredIdx(null)}>
        {pinned.map((app, idx) => {
          const dist = hoveredIdx === null ? 99 : Math.abs(hoveredIdx - idx);
          const scale = dist === 0 ? 1.32 : dist === 1 ? 1.14 : 1;
          const y = dist === 0 ? -10 : dist === 1 ? -4 : 0;
          const isRunning = statusMap[app.id] === 'up';

          return (
            <motion.a
              key={app.id}
              href={buildAppUrl(app, config)}
              target="_blank"
              rel="noopener noreferrer"
              className="mac-dock-item"
              onMouseEnter={() => setHoveredIdx(idx)}
              animate={{ scale, y }}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            >
              {hoveredIdx === idx && (
                <motion.span
                  className="mac-dock-tooltip"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.12 }}
                >
                  {app.name}
                </motion.span>
              )}
              <AppIcon app={app} size="dock" />
              <span className={`mac-dock-dot ${isRunning ? 'active' : ''}`} />
            </motion.a>
          );
        })}
      </nav>
    </div>
  );
}
