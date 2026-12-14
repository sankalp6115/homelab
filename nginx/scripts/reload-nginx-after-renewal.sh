#!/usr/bin/env bash
set -euo pipefail
[[ "${RENEWED_LINEAGE:-}" == /etc/letsencrypt/live/homelab-wildcard ]] || exit 0
nginx -t
systemctl reload nginx
