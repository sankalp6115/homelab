import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, ArrowUpRight } from 'lucide-react';
import AppIcon from './AppIcon';
import { buildAppUrl } from '../utils/homelabConfig';

export default function SpotlightModal({ isOpen, onClose, apps, config }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return apps.slice(0, 7);
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.subdomain.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [apps, query]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelected(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected((s) => (filtered.length ? (s + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected((s) => (filtered.length ? (s - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter' && filtered[selected]) {
      window.open(buildAppUrl(filtered[selected], config), '_blank', 'noopener,noreferrer');
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="mac-spotlight-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
        >
          <motion.div
            className="mac-spotlight-box"
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
          >
            <div className="mac-spotlight-input-row">
              <Search size={18} className="mac-spotlight-search-icon" />
              <input
                ref={inputRef}
                type="text"
                className="mac-spotlight-input"
                placeholder={`Spotlight Search (${config.baseDomain})…`}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelected(0);
                }}
              />
              <kbd className="mac-kbd">ESC</kbd>
            </div>

            <div className="mac-spotlight-results">
              {filtered.length === 0 ? (
                <div className="mac-spotlight-empty">No matching homelab apps</div>
              ) : (
                filtered.map((app, i) => {
                  const url = buildAppUrl(app, config);
                  return (
                    <a
                      key={app.id}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`mac-spotlight-row ${i === selected ? 'selected' : ''}`}
                      onMouseEnter={() => setSelected(i)}
                      onClick={onClose}
                    >
                      <AppIcon app={app} size="sm" />
                      <div className="mac-spotlight-meta">
                        <span className="mac-spotlight-name">{app.name}</span>
                        <span className="mac-spotlight-url">{url.replace(/^https?:\/\//, '')}</span>
                      </div>
                      <ArrowUpRight size={15} className="mac-spotlight-arrow" />
                    </a>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
