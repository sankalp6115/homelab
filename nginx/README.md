# Homelab Nginx on Ubuntu

Nginx serves each app over HTTP on port 80 and HTTPS with HTTP/2 on port 443. The apps remain HTTP/1.1 upstreams. There is no redirect, tunnel, or firewall change.

- `nginx.conf`: Ubuntu main config; loads `/etc/nginx/apps/*.conf` and the shared snippets.
- `apps/`: virtual hosts for the standard Homelab apps, Gotify and Uptime Kuma.
- `optional/`: templates for MacDock and the separate Termux Monitoring API. They are installed only when the matching port is set on the Nginx host.
- `snippets/`: TLS certificate paths, app listeners/local-network ACL, default servers, and proxy headers.
- `scripts/`: Certbot deploy hook. It reloads Nginx after successful renewal of the Homelab certificate.
- `app-port-map.ini`: reference ports used by the Homelab launchers; a configured port on the server overrides a vhost's default.

## Install

Prerequisites: Ubuntu/systemd, running Nginx **1.25.1+** built with HTTP/2, and an existing Certbot wildcard certificate under `/etc/letsencrypt/live/homelab-wildcard/`. Keep Cloudflare DNS records DNS-only and pointing to the LAN address. Do not forward ports 80/443, and keep any direct backend ports private too. Never put the certificate's private key or the Cloudflare token in Git.

From the Homelab checkout on the **Nginx server**:

```bash
sudo bash nginx/install.sh --check
sudo bash nginx/install.sh
sudo certbot renew --dry-run
```

The script replaces the repo-managed main config, snippets and vhosts at their existing paths under `/etc/nginx`, validates with `nginx -t`, and reloads once. It backs up touched files under `/var/backups/homelab-nginx.*` and restores them on failure. The check-only mode restores the previous files without reloading. The main config uses `apps/*.conf`, not Ubuntu's stock `sites-enabled` layout. Keep any extra active Homelab sites in `/etc/nginx/apps/`; unrelated files there are not removed.

## Routes

All hosts below are under `sankalpomar.me`. Upstreams are local to the Nginx host. A 502 for an unused app means its backend has not been started there.

| Host | App | Default port |
| --- | --- | --- |
| `melodious` | Melodious | 3000 |
| `nas` (also `file-server`) | File Server | 3001 |
| `paper-boy` | Paper Boy | 3002 |
| `naas` (also `no-as-a-service`) | No-as-a-Service | 3003 |
| `quote` | Quote | 3004 |
| `yt-downloader` | YouTube Downloader | 3005 |
| `monitor` | Monitor | 3006 |
| `keybinder` | Keybinder | 3007 |
| `idea-inbox` (legacy `idea_inbox` also routes) | Idea Inbox | 3008 |
| `home` | Home | 3009 |
| `gotify` | Gotify | 8000 |
| `uptimekuma` (also `uptime-kuma`) | Uptime Kuma | 8001 |
| `macdock` | MacDock, if on this host | set `MACDOCK_PORT` |
| `monitoring` | Termux Monitoring API, if on this host | set `MONITORING_PORT` |

Put Python app port overrides in `apps/.env` on this host. Set optional app ports there only if those apps actually run on the Nginx host. For a different Docker published port, set `GOTIFY_PORT` or `UPTIME_KUMA_PORT` in `docker/.env` to match the container. The installer reads just those port assignments; it does not execute either file. `apps/pages` is static, and Notifiya is reserved in the port map but has no backend in this checkout.

## Verify the protocol

From a client on the LAN:

```bash
curl -i --http2 https://melodious.sankalpomar.me/health
```

Expect `HTTP/2 200`. The Nginx access log records `protocol=HTTP/2.0` for the **client-to-Nginx** connection and the upstream address separately. Uvicorn reporting `HTTP/1.1` for the **Nginx-to-app** connection is expected.
