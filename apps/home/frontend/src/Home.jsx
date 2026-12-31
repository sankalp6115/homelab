import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, ArrowUpRight } from 'lucide-react';
import MenuBar from './components/MenuBar';
import AppIcon from './components/AppIcon';
import Dock from './components/Dock';
import SpotlightModal from './components/SpotlightModal';
import SystemSidebar from './components/SystemSidebar';
import {
  buildAppUrl,
  buildBackendStatusUrl,
  getBackendPollInterval,
  getHomelabConfig,
} from './utils/homelabConfig';
import './styles/macos.css';

export default function Home() {
  const config = useMemo(() => getHomelabConfig(), []);
  const [activeFilter, setActiveFilter] = useState('all');
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [systemStatus, setSystemStatus] = useState(null);

  // Cmd+K / Ctrl+K Spotlight shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Poll server telemetry & app-list from configured FastAPI backend
  useEffect(() => {
    let cancelled = false;
    const statusUrl = buildBackendStatusUrl(config);
    const pollIntervalMs = getBackendPollInterval(config);

    const poll = async () => {
      try {
        const res = await fetch(statusUrl);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data && typeof data === 'object') {
          setSystemStatus(data);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    poll();
    const interval = setInterval(poll, pollIntervalMs);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [config]);

  const statusMap = systemStatus?.appStatusMap || {};

  const homelabApps = useMemo(
    () => config.apps.filter((a) => a.category === 'apps'),
    [config]
  );
  const dockerApps = useMemo(
    () => config.apps.filter((a) => a.category === 'docker'),
    [config]
  );

  const showApps = activeFilter === 'all' || activeFilter === 'apps';
  const showDocker = activeFilter === 'all' || activeFilter === 'docker';

  return (
    <div className="mac-desktop">
      <MenuBar
        config={config}
        activeFilter={activeFilter}
        onSelectFilter={setActiveFilter}
        onOpenSpotlight={() => setSpotlightOpen(true)}
        systemStatus={systemStatus}
      />

      <main className="mac-workspace">
        <div className="mac-hero-bar">
          <div className="mac-hero-left">
            <div className="mac-hero-title-row">
              <h1 className="mac-hero-title">{systemStatus?.overview?.hostname || config.serverName}</h1>
              <span className={`mac-host-pill ${systemStatus?.online ? 'online' : 'offline'}`}>
                <span className={`mac-inline-dot ${systemStatus?.online ? 'up' : 'down'}`} />
                {systemStatus?.online ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="mac-hero-sub">
              {config.apps.length} services on <span className="mac-mono">{config.baseDomain}</span>
            </p>
          </div>

          <div className="mac-hero-controls">
            <div className="mac-segmented" role="tablist" aria-label="Filter services">
              {[
                { id: 'all', label: 'All' },
                { id: 'apps', label: 'Apps' },
                { id: 'docker', label: 'Docker' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === tab.id}
                  className={`mac-segmented-btn ${activeFilter === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="mac-search-trigger"
              onClick={() => setSpotlightOpen(true)}
            >
              <Search size={14} />
              <span>Search…</span>
              <kbd className="mac-kbd">⌘K</kbd>
            </button>
          </div>
        </div>

        <div className="mac-main-layout">
          <div className="mac-apps-column">
            {showApps && (
              <section>
                <div className="mac-section-head">
                  <h2 className="mac-section-title">Homelab Apps</h2>
                  <span className="mac-section-count">{homelabApps.length}</span>
                </div>
                <motion.div
                  className="mac-apps-grid"
                  initial="hidden"
                  animate="visible"
                  variants={{
                    hidden: {},
                    visible: { transition: { staggerChildren: 0.035 } },
                  }}
                >
                  {homelabApps.map((app) => {
                    const url = buildAppUrl(app, config);
                    const status = statusMap[app.id];
                    return (
                      <motion.a
                        key={app.id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mac-app-card"
                        variants={{
                          hidden: { opacity: 0, y: 12, scale: 0.96 },
                          visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
                        }}
                        whileHover={{ y: -5, scale: 1.025 }}
                        whileTap={{ scale: 0.97 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                      >
                        {status && (
                          <span
                            className={`mac-app-status-dot ${status === 'up' ? 'up' : 'down'}`}
                            title={status === 'up' ? 'Running' : 'Stopped'}
                          />
                        )}
                        <AppIcon app={app} size="md" />
                        <span className="mac-app-name">{app.name}</span>
                      </motion.a>
                    );
                  })}
                </motion.div>
              </section>
            )}

            {showDocker && (
              <section>
                <div className="mac-section-head">
                  <h2 className="mac-section-title">Docker Containers</h2>
                  <span className="mac-section-count">{dockerApps.length}</span>
                </div>
                <motion.div
                  className="mac-apps-grid"
                  initial="hidden"
                  animate="visible"
                  variants={{
                    hidden: {},
                    visible: { transition: { staggerChildren: 0.045 } },
                  }}
                >
                  {dockerApps.map((app) => {
                    const url = buildAppUrl(app, config);
                    const status = statusMap[app.id];
                    return (
                      <motion.a
                        key={app.id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mac-app-card"
                        variants={{
                          hidden: { opacity: 0, y: 12, scale: 0.96 },
                          visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] } },
                        }}
                        whileHover={{ y: -5, scale: 1.025 }}
                        whileTap={{ scale: 0.97 }}
                        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                      >
                        {status && (
                          <span
                            className={`mac-app-status-dot ${status === 'up' ? 'up' : 'down'}`}
                            title={status === 'up' ? 'Running' : 'Stopped'}
                          />
                        )}
                        <AppIcon app={app} size="md" />
                        <span className="mac-app-name">{app.name}</span>
                      </motion.a>
                    );
                  })}
                </motion.div>
              </section>
            )}
          </div>

          <SystemSidebar systemStatus={systemStatus} />
        </div>
      </main>

      <Dock apps={config.apps} config={config} statusMap={statusMap} />

      <SpotlightModal
        isOpen={spotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        apps={config.apps}
        config={config}
      />
    </div>
  );
}
