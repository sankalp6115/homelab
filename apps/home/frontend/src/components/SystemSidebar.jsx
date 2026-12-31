import React, { useState } from 'react';
import {
  BatteryCharging,
  Battery,
  HardDrive,
  Network,
  Server,
  Activity,
  Copy,
  Check,
} from 'lucide-react';

export default function SystemSidebar({ systemStatus }) {
  const [copiedKey, setCopiedKey] = useState(null);
  const overview = systemStatus?.overview || {};
  const battery = systemStatus?.battery || { level: 100, charging: true, status: '--' };
  const storage = systemStatus?.storage || { total: '--', used: '--', left: '--', percent: 0 };
  const network = systemStatus?.network || {};
  const tailscale = network.tailscale || { interface: 'eth0', ip: 'N/A', up: false };
  const wifi = network.wifi || { interface: 'eth2', ip: 'N/A', up: false };
  const apps = systemStatus?.apps || [];

  const runningCount = apps.filter((a) => a.status === 'running').length;

  const copyIp = (key, ip) => {
    if (!ip || ip === 'N/A') return;
    navigator.clipboard?.writeText(ip).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
  };

  return (
    <aside className="mac-stats-sidebar" aria-label="Server Telemetry">
      {/* Host Telemetry: System + Battery + Storage */}
      <div className="mac-widget">
        <div className="mac-widget-head">
          <Server size={14} />
          <span>Host Telemetry</span>
          <span className="mac-widget-badge">{overview.hostname || 'ROG'}</span>
        </div>

        <div className="mac-stat-row">
          <span className="mac-stat-label">Uptime</span>
          <span className="mac-stat-val">{overview.uptime || '--'}</span>
        </div>

        <div className="mac-stat-grid-2">
          <div className="mac-mini-box">
            <span className="mac-stat-label">CPU</span>
            <span className="mac-stat-strong">{overview.cpu || '--'}</span>
          </div>
          <div className="mac-mini-box">
            <span className="mac-stat-label">RAM</span>
            <span className="mac-stat-strong">{overview.ram || '--'}</span>
          </div>
        </div>

        <div className="mac-widget-divider" />

        {/* Battery */}
        <div className="mac-meter-block">
          <div className="mac-stat-row">
            <span className="mac-stat-label">
              {battery.charging ? (
                <BatteryCharging size={14} color="#34c759" />
              ) : (
                <Battery size={14} color="#ffd60a" />
              )}
              <span>Battery · {battery.status || (battery.charging ? 'Charging' : 'On Battery')}</span>
            </span>
            <span className="mac-stat-val">{battery.level}%</span>
          </div>
          <div className="mac-bar-track">
            <div
              className="mac-bar-fill"
              style={{
                width: `${Math.max(4, battery.level)}%`,
                background: battery.charging
                  ? 'linear-gradient(90deg, #30d158, #34c759)'
                  : battery.level <= 20
                    ? '#ff453a'
                    : '#ffd60a',
              }}
            />
          </div>
        </div>

        {/* Storage */}
        <div className="mac-meter-block">
          <div className="mac-stat-row">
            <span className="mac-stat-label">
              <HardDrive size={14} />
              <span>Storage ({storage.left} free)</span>
            </span>
            <span className="mac-stat-val">{storage.percent ?? 0}%</span>
          </div>
          <div className="mac-bar-track">
            <div
              className="mac-bar-fill"
              style={{
                width: `${Math.max(3, storage.percent || 0)}%`,
                background:
                  (storage.percent || 0) > 85
                    ? 'linear-gradient(90deg, #ff6961, #ff453a)'
                    : 'linear-gradient(90deg, #38bdf8, #60a5fa)',
              }}
            />
          </div>
          <div className="mac-meter-sub">{storage.used} of {storage.total}</div>
        </div>
      </div>

      {/* Network (eth0 Tailscale & eth2 Wi-Fi) */}
      <div className="mac-widget">
        <div className="mac-widget-head">
          <Network size={14} />
          <span>Network</span>
        </div>

        <button
          type="button"
          className="mac-net-row"
          onClick={() => copyIp('tailscale', tailscale.ip)}
          title={tailscale.ip !== 'N/A' ? 'Click to copy Tailscale IP' : undefined}
        >
          <span className="mac-stat-label">
            <span className={`mac-inline-dot ${tailscale.up ? 'up' : 'down'}`} />
            Tailscale ({tailscale.interface})
          </span>
          <span className="mac-mono">{tailscale.ip}</span>
          {tailscale.ip !== 'N/A' && (
            <span className="mac-copy-icon">
              {copiedKey === 'tailscale' ? <Check size={12} color="#34c759" /> : <Copy size={12} />}
            </span>
          )}
        </button>

        <button
          type="button"
          className="mac-net-row"
          onClick={() => copyIp('wifi', wifi.ip)}
          title={wifi.ip !== 'N/A' ? 'Click to copy Wi-Fi IP' : undefined}
        >
          <span className="mac-stat-label">
            <span className={`mac-inline-dot ${wifi.up ? 'up' : 'down'}`} />
            Wi-Fi ({wifi.interface})
          </span>
          <span className="mac-mono">{wifi.ip}</span>
          {wifi.ip !== 'N/A' && (
            <span className="mac-copy-icon">
              {copiedKey === 'wifi' ? <Check size={12} color="#34c759" /> : <Copy size={12} />}
            </span>
          )}
        </button>
      </div>

      {/* App Services (homelab app-list) */}
      <div className="mac-widget">
        <div className="mac-widget-head">
          <Activity size={14} />
          <span>Services</span>
          <span className="mac-widget-badge">{runningCount}/{apps.length} up</span>
        </div>
        <div className="mac-services-list">
          {apps.length === 0 ? (
            <div className="mac-stat-label">Waiting for telemetry…</div>
          ) : (
            apps.map((svc) => (
              <div className="mac-service-row" key={svc.name}>
                <span className={`mac-inline-dot ${svc.status === 'running' ? 'up' : 'down'}`} />
                <span className="mac-service-name">{svc.name}</span>
                <span className="mac-service-port">:{svc.port}</span>
                <span className={`mac-service-state ${svc.status}`}>
                  {svc.status === 'running' ? 'running' : 'stopped'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </aside>
  );
}
