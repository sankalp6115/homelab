#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
PORTS_ENV="$ROOT_DIR/config/ports.env"
SECRETS_ENV="$ROOT_DIR/config/secrets.env"

for env_file in "$PORTS_ENV" "$SECRETS_ENV"; do
  if [[ ! -f "$env_file" ]]; then
    echo "Error: $env_file not found" >&2
    exit 1
  fi
done

set -a
source "$PORTS_ENV"
source "$SECRETS_ENV"
set +a

cd "$SCRIPT_DIR/backend"
uv run main.py --port "${YT_DOWNLOADER_PORT:?YT_DOWNLOADER_PORT is not set}"
