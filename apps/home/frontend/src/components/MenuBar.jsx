import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Wifi, WifiOff, Zap, CheckCircle2 } from 'lucide-react';

function formatMacDateTime(date) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayName = days[date.getDay()];
  const dayNum = date.getDate();
  const monthName = months[date.getMonth()];
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${dayName} ${dayNum} ${monthName}  ${hh}:${mm}`;
}

const TailscaleIcon = () => (
  <svg viewBox="0 0 18 18" className="menubar-svg-icon" aria-hidden="true">
    <circle cx="3.5" cy="3.5" r="1.45" opacity="0.45" fill="currentColor" />
    <circle cx="9" cy="3.5" r="1.45" opacity="0.45" fill="currentColor" />
    <circle cx="14.5" cy="3.5" r="1.45" opacity="0.45" fill="currentColor" />
    <circle cx="3.5" cy="9" r="1.45" fill="currentColor" />
    <circle cx="9" cy="9" r="1.45" fill="currentColor" />
    <circle cx="14.5" cy="9" r="1.45" fill="currentColor" />
    <circle cx="3.5" cy="14.5" r="1.45" opacity="0.45" fill="currentColor" />
    <circle cx="9" cy="14.5" r="1.45" fill="currentColor" />
    <circle cx="14.5" cy="14.5" r="1.45" opacity="0.45" fill="currentColor" />
  </svg>
);

const ControlCenterIcon = () => (
  <svg viewBox="0 0 18 18" className="menubar-svg-icon" aria-hidden="true">
    <rect x="2" y="2.5" width="14" height="5.5" rx="2.75" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="5.2" cy="5.25" r="1.7" fill="currentColor" />
    <rect x="2" y="10" width="14" height="5.5" rx="2.75" fill="none" stroke="currentColor" strokeWidth="1.4" />
    <circle cx="12.8" cy="12.75" r="1.7" fill="currentColor" />
  </svg>
);

export default function MenuBar({
  config,
  activeFilter,
  onSelectFilter,
  onOpenSpotlight,
  systemStatus,
}) {
  const [now, setNow] = useState(() => new Date());
  const [openPopover, setOpenPopover] = useState(null); // 'tailscale' | 'wifi' | 'control' | null
  const menuRef = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const battery = systemStatus?.battery || { level: 100, charging: true, status: 'AC' };
  const tailscale = systemStatus?.network?.tailscale || { interface: 'eth0', ip: config.tailscaleIp || '100.64.0.2', up: true };
  const wifi = systemStatus?.network?.wifi || { interface: 'eth2', ip: 'N/A', up: true };

  const batteryColor = battery.charging
    ? '#34c759'
    : battery.level <= 20
      ? '#ff453a'
      : battery.level <= 92
        ? '#ffd60a'
        : '#34c759';

  return (
    <header className="mac-menubar" ref={menuRef}>
      <div className="mac-menubar-left">
        <span className="mac-apple-mark" title={config.serverName}></span>
        <span className="mac-menubar-appname">{systemStatus?.overview?.hostname || config.serverName || 'Homelab'}</span>

        <nav className="mac-menubar-nav" aria-label="Workspace filter">
          <button
            type="button"
            className={`mac-menubar-item ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => onSelectFilter('all')}
          >
            Launchpad
          </button>
          <button
            type="button"
            className={`mac-menubar-item ${activeFilter === 'apps' ? 'active' : ''}`}
            onClick={() => onSelectFilter('apps')}
          >
            Apps
          </button>
          <button
            type="button"
            className={`mac-menubar-item ${activeFilter === 'docker' ? 'active' : ''}`}
            onClick={() => onSelectFilter('docker')}
          >
            Containers
          </button>
        </nav>
      </div>

      <div className="mac-menubar-right">
        <button
          type="button"
          className="mac-status-btn"
          onClick={onOpenSpotlight}
          title="Spotlight Search (⌘K)"
        >
          <Search size={13} strokeWidth={2.2} />
        </button>

        {/* Tailscale Status (eth0) */}
        <div className="mac-popover-anchor">
          <button
            type="button"
            className={`mac-status-btn ${openPopover === 'tailscale' ? 'active' : ''}`}
            onClick={() => setOpenPopover(openPopover === 'tailscale' ? null : 'tailscale')}
            title={`Tailscale (${tailscale.interface}): ${tailscale.ip}`}
          >
            <TailscaleIcon />
          </button>
          <AnimatePresence>
            {openPopover === 'tailscale' && (
              <motion.div
                className="mac-popover"
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.15 }}
              >
                <div className="mac-popover-title">Tailscale ({tailscale.interface})</div>
                <div className="mac-popover-row">
                  <span className={tailscale.up ? 'mac-dot-online' : 'mac-dot-offline'} />
                  <span>{tailscale.up ? 'Connected' : 'Down'}</span>
                  <span className="mac-mono">{tailscale.ip}</span>
                </div>
                <div className="mac-popover-sub">Domain: {config.baseDomain}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Wi-Fi Status (eth2) */}
        <div className="mac-popover-anchor">
          <button
            type="button"
            className={`mac-status-btn ${openPopover === 'wifi' ? 'active' : ''}`}
            onClick={() => setOpenPopover(openPopover === 'wifi' ? null : 'wifi')}
            title={`Wi-Fi (${wifi.interface}): ${wifi.ip}`}
          >
            {wifi.up ? <Wifi size={14} strokeWidth={2.2} /> : <WifiOff size={14} strokeWidth={2.2} />}
          </button>
          <AnimatePresence>
            {openPopover === 'wifi' && (
              <motion.div
                className="mac-popover"
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.15 }}
              >
                <div className="mac-popover-title">Wi-Fi ({wifi.interface})</div>
                <div className="mac-popover-row">
                  <CheckCircle2 size={14} color={wifi.up ? '#34c759' : '#ff453a'} />
                  <span>{wifi.up ? 'Connected' : 'Down'}</span>
                  <span className="mac-mono">{wifi.ip}</span>
                </div>
                {wifi.speed && <div className="mac-popover-sub">Link Speed: {wifi.speed}</div>}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* macOS Server Battery Pill */}
        <div
          className="mac-battery-wrap"
          title={`Server Battery: ${battery.level}% (${battery.status || (battery.charging ? 'Charging' : 'On Battery')})`}
        >
          <div className="mac-battery-pill">
            <div
              className="mac-battery-fill"
              style={{ width: `${Math.max(12, battery.level)}%`, backgroundColor: batteryColor }}
            />
            <span className="mac-battery-text">{battery.level}</span>
            {battery.charging && <Zap size={9} className="mac-battery-bolt" fill="currentColor" />}
          </div>
          <div className="mac-battery-cap" />
        </div>

        {/* Control Center */}
        <div className="mac-popover-anchor">
          <button
            type="button"
            className={`mac-status-btn ${openPopover === 'control' ? 'active' : ''}`}
            onClick={() => setOpenPopover(openPopover === 'control' ? null : 'control')}
            title="Control Center"
          >
            <ControlCenterIcon />
          </button>
          <AnimatePresence>
            {openPopover === 'control' && (
              <motion.div
                className="mac-popover mac-control-center"
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ duration: 0.15 }}
              >
                <div className="mac-popover-title">Server Control</div>
                <div className="mac-popover-row">
                  <span className="mac-dot-online" />
                  <span>{systemStatus?.overview?.hostname || config.serverName}</span>
                  <span className="mac-mono">{config.baseDomain}</span>
                </div>
                <div className="mac-popover-sub">
                  Uptime: {systemStatus?.overview?.uptime || '--'}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <span className="mac-menubar-clock">{formatMacDateTime(now)}</span>
      </div>
    </header>
  );
}
