import config from '../config/homelab.json';

export function buildAppUrl(app, cfg = config) {
  const protocol = cfg.protocol || 'https';
  const baseDomain = cfg.baseDomain || 'sankalpomar.me';
  const sub = app.subdomain || app.id;
  return `${protocol}://${sub}.${baseDomain}`;
}

export function buildBackendStatusUrl(cfg = config) {
  const backend = cfg.backend || {};
  const rawPath = backend.statusPath || '/api/system-status';
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const ip = backend.ip !== undefined ? backend.ip : cfg.tailscaleIp;

  if (!ip) {
    return path;
  }

  const protocol = backend.protocol || 'http';
  const portPart = backend.port ? `:${backend.port}` : '';
  return `${protocol}://${ip}${portPart}${path}`;
}

export function getBackendPollInterval(cfg = config) {
  const ms = Number(cfg.backend?.pollIntervalMs);
  return Number.isFinite(ms) && ms > 0 ? ms : 15_000;
}

export function getHomelabConfig() {
  return config;
}
