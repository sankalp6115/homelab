#!/usr/bin/env bash
# Shared helper: resolves HOMELAB_DIR and reads app ports from config/ports.env

resolve_homelab_dir() {
    if [[ -n "${HOMELAB_DIR:-}" && -d "$HOMELAB_DIR/config" ]]; then
        echo "$HOMELAB_DIR"
        return 0
    fi
    local script_root
    script_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
    if [[ -d "$script_root/config" ]]; then
        echo "$script_root"
        return 0
    fi
    local git_root
    git_root="$(git rev-parse --show-toplevel 2>/dev/null || true)"
    if [[ -n "$git_root" && -d "$git_root/config" ]]; then
        echo "$git_root"
        return 0
    fi
    return 1
}

get_ports_env() {
    local root
    root="$(resolve_homelab_dir)" || return 1
    local ports_env="$root/config/ports.env"
    [[ -f "$ports_env" ]] && echo "$ports_env"
}

lookup_app_port() {
    local app_name="$1"
    local ports_env="$2"
    local var_name
    var_name="$(printf '%s_PORT' "$app_name" | tr '[:lower:]-' '[:upper:]_')"
    grep -E "^${var_name}=" "$ports_env" | tail -n1 | cut -d'=' -f2- | tr -d '[:space:]"'"'"
}
