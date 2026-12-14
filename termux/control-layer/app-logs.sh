#!/usr/bin/env bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/port-lookup.sh"

# ─── Help ─────────────────────────────────────────────────────────────────────

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
    echo ""
    echo "Usage: homelab app-logs <app-name>"
    echo ""
    echo "Attaches to the tmux session for a running homelab app."
    echo "  · Session name matches the app name (e.g. 'melodious')"
    echo "  · If no tmux session found, falls back to showing process info"
    echo "  · Detach from tmux with: Ctrl+B then D (or Ctrl+A then D with custom tmux.conf)"
    echo ""
    echo "Example:"
    echo "  homelab app-logs melodious"
    echo ""
    exit 0
fi

# ─── Args ─────────────────────────────────────────────────────────────────────

APP_NAME="${1:-}"

if [[ -z "$APP_NAME" ]]; then
    echo "Usage: homelab app-logs <app-name>"
    exit 1
fi

PORTS_ENV="$(get_ports_env || true)"
if [[ -z "$PORTS_ENV" ]]; then
    echo "Error: config/ports.env not found"
    exit 1
fi

# ─── Verify app is known ──────────────────────────────────────────────────────

PORT="$(lookup_app_port "$APP_NAME" "$PORTS_ENV")"

if [[ -z "$PORT" ]]; then
    echo "Unknown app: $APP_NAME (not found in config/ports.env)"
    exit 1
fi

# ─── Try tmux session ────────────────────────────────────────────────────────

if command -v tmux &>/dev/null; then
    if tmux has-session -t "$APP_NAME" 2>/dev/null; then
        echo "Attaching to tmux session '$APP_NAME'  (Ctrl+B D or Ctrl+A D to detach)"
        echo ""
        tmux attach-session -t "$APP_NAME"
        exit 0
    else
        echo "No tmux session named '$APP_NAME' found."
        echo ""
    fi
fi

# ─── Fallback: show process info ─────────────────────────────────────────────

echo "Falling back to process info for $APP_NAME (port $PORT):"
echo ""

if command -v pgrep &>/dev/null; then
    pids="$(pgrep -f "main.py --port $PORT" 2>/dev/null || true)"
else
    pids="$(ps aux | grep "main.py --port $PORT" | grep -v grep | awk '{print $2}')"
fi

if [[ -n "$pids" ]]; then
    ps -p $pids -o pid,etime,cmd 2>/dev/null || ps aux | grep "main.py --port $PORT" | grep -v grep
else
    echo "  $APP_NAME does not appear to be running."
fi
echo ""
