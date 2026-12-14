# Homelab Nginx on Ubuntu

Nginx serves each app over HTTP on port 80 and HTTPS with HTTP/2 on port 443. The apps remain HTTP/1.1 upstreams. There is no redirect, tunnel, or firewall change.

- `nginx.conf`: Ubuntu main config; loads `/etc/nginx/apps/*.conf` and the shared snippets.
- `apps/`: virtual hosts for the standard Homelab apps, Gotify and Uptime Kuma.
- `optional/`: templates for MacDock and the separate Termux Monitoring API. They are installed only when the matching port is set on the Nginx host.
- `snippets/`: TLS certificate paths, app listeners/local-network ACL, default servers, and proxy headers.
- `scripts/`: Certbot deploy hook. It reloads Nginx after successful renewal of the Homelab certificate.
- `../config/ports.env`: the only source for upstream ports. Run the installer to render the templates.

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

| Host | App | Key in `config/ports.env` |
| --- | --- | --- |
| `melodious` | Melodious | `MELODIOUS_PORT` |
| `nas` (also `file-server`) | File Server | `FILE_SERVER_PORT` |
| `paper-boy` | Paper Boy | `PAPER_BOY_PORT` |
| `naas` (also `no-as-a-service`) | No-as-a-Service | `NO_AS_A_SERVICE_PORT` |
| `quote` | Quote | `QUOTE_PORT` |
| `yt-downloader` | YouTube Downloader | `YT_DOWNLOADER_PORT` |
| `monitor` | Monitor | `MONITOR_PORT` |
| `keybinder` | Keybinder | `KEYBINDER_PORT` |
| `idea-inbox` (legacy `idea_inbox` also routes) | Idea Inbox | `IDEA_INBOX_PORT` |
| `home` | Home | `HOME_PORT` |
| `gotify` | Gotify | `GOTIFY_PORT` |
| `uptimekuma` (also `uptime-kuma`) | Uptime Kuma | `UPTIME_KUMA_PORT` |
| `macdock` | MacDock, if on this host | set `MACDOCK_PORT` |
| `monitoring` | Termux Monitoring API, if on this host | set `MONITORING_PORT` |

Create `config/ports.env` on the Nginx host using `config/ports.env.example` as a guide, keeping the ports your running backends use. Use plain `NAME=1234` assignments. The installer reads this file as data, never loads secrets, and stops before installing if a required port is missing, invalid, or shared by two enabled vhosts. For Docker services use the published **host** port. Leave `MACDOCK_PORT` and `MONITORING_PORT` unset or blank unless the corresponding service runs on this host with a distinct port. After changing a port, make sure the backend is listening there and rerun the installer.

## Verify the protocol

From a client on the LAN:

```bash
curl -i --http2 https://melodious.sankalpomar.me/health
```

Expect `HTTP/2 200`. The Nginx access log records `protocol=HTTP/2.0` for the **client-to-Nginx** connection and the upstream address separately. Uvicorn reporting `HTTP/1.1` for the **Nginx-to-app** connection is expected.
