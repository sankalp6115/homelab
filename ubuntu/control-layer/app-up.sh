#!/usr/bin/env bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/port-lookup.sh"

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
    echo ""
    echo "Usage: homelab app-up <app-name>"
    echo ""
    echo "Starts a homelab app by name."
    echo "  · Looks up the app's port from app-port-map.ini"
    echo "  · Checks if the app is already running (skips if so)"
    echo "  · Runs the app's start.sh script"
    echo ""
    echo "Example:"
    echo "  homelab app-up melodious"
    echo ""
    exit 0
fi

APP_NAME="${1:-}"

if [[ -z "$APP_NAME" ]]; then
    echo "Usage: homelab app-up <app-name>"
    exit 1
fi

PORTS_ENV="$(get_ports_env || true)"
if [[ -z "$PORTS_ENV" ]]; then
    echo "Error: config/ports.env not found"
    exit 1
fi

PORT="$(lookup_app_port "$APP_NAME" "$PORTS_ENV")"

if [[ -z "$PORT" ]]; then
    echo "Unknown app: $APP_NAME (not found in config/ports.env)"
    exit 1
fi

# Check if already running
if command -v pgrep &>/dev/null; then
    pids="$(pgrep -f "main.py --port $PORT" 2>/dev/null || true)"
else
    pids="$(ps aux | grep "main.py --port $PORT" | grep -v grep | awk '{print $2}')"
fi

if [[ -n "$pids" ]]; then
    echo "$APP_NAME is already running (PIDs: $pids, port $PORT)."
    exit 0
fi

# Find start script
HOMELAB_DIR="${HOMELAB_DIR:-}"
if [[ -z "$HOMELAB_DIR" || ! -d "$HOMELAB_DIR/apps" ]]; then
    GIT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || true)"
    if [[ -n "$GIT_ROOT" && -d "$GIT_ROOT/apps" ]]; then
        HOMELAB_DIR="$GIT_ROOT"
    elif [[ -d "$HOME/homelab/apps" ]]; then
        HOMELAB_DIR="$HOME/homelab"
    fi
fi

START_SCRIPT=""
if [[ -n "$HOMELAB_DIR" ]]; then
    if [[ -f "$HOMELAB_DIR/apps/$APP_NAME/start.sh" ]]; then
        START_SCRIPT="$HOMELAB_DIR/apps/$APP_NAME/start.sh"
    elif [[ -f "$HOMELAB_DIR/$APP_NAME/start.sh" ]]; then
        START_SCRIPT="$HOMELAB_DIR/$APP_NAME/start.sh"
    fi
fi

if [[ -z "$START_SCRIPT" ]]; then
    echo "No start.sh found for $APP_NAME (searched $HOMELAB_DIR/apps/$APP_NAME/start.sh)"
    exit 1
fi

echo "Starting $APP_NAME (port $PORT)..."
bash "$START_SCRIPT"
