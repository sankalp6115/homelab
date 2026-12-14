#!/usr/bin/env bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/port-lookup.sh"

# ─── Help ─────────────────────────────────────────────────────────────────────

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
    echo ""
    echo "Usage: homelab app-list"
    echo ""
    echo "Lists all apps defined in app-port-map.ini with their running status."
    echo "  · Green ● = running   Red ○ = stopped"
    echo "  · Shows app name and port for each entry"
    echo ""
    exit 0
fi

HOMELAB_DIR="$(resolve_homelab_dir || true)"
PORTS_ENV="$(get_ports_env || true)"
if [[ -z "$HOMELAB_DIR" || -z "$PORTS_ENV" ]]; then
    echo "Error: config/ports.env not found"
    exit 1
fi

# ─── Colours ──────────────────────────────────────────────────────────────────

BOLD="\033[1m"
GREEN="\033[1;32m"
RED="\033[1;31m"
DIM="\033[2m"
RESET="\033[0m"

# ─── Header ───────────────────────────────────────────────────────────────────

echo ""
echo -e "${BOLD}Apps${RESET}"
echo ""
printf "  ${DIM}%-22s %-8s %s${RESET}\n" "NAME" "PORT" "STATUS"
printf "  ${DIM}%-22s %-8s %s${RESET}\n" "----" "----" "------"

# ─── List ─────────────────────────────────────────────────────────────────────

for app_dir in "$HOMELAB_DIR/apps"/*/; do
    [[ -d "$app_dir" ]] || continue
    APP_NAME="$(basename "$app_dir")"
    PORT="$(lookup_app_port "$APP_NAME" "$PORTS_ENV")"
    [[ -z "$PORT" ]] && continue

    # Check if running
    if command -v pgrep &>/dev/null; then
        pids="$(pgrep -f "main.py --port $PORT" 2>/dev/null || true)"
    else
        pids="$(ps aux | grep "main.py --port $PORT" | grep -v grep | awk '{print $2}')"
    fi

    if [[ -n "$pids" ]]; then
        STATUS="${GREEN}● running${RESET}"
    else
        STATUS="${RED}○ stopped${RESET}"
    fi

    printf "  %-22s ${DIM}%-8s${RESET} %b\n" "$APP_NAME" "$PORT" "$STATUS"

done

echo ""
