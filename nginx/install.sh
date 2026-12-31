#!/usr/bin/env bash
set -Eeuo pipefail

SRC="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
DEST=/etc/nginx
HOOK=/etc/letsencrypt/renewal-hooks/deploy/50-homelab-nginx
CERT=/etc/letsencrypt/live/homelab-wildcard
PORTS_ENV="$(dirname -- "$SRC")/config/ports.env"

if [[ ${1:-} == --help ]]; then
    echo "Usage: sudo bash nginx/install.sh [--check]"
    echo "Validate and install Homelab Nginx config; --check validates and restores without reloading."
    exit 0
fi
if [[ $# -gt 1 || ( $# -eq 1 && $1 != --check ) ]]; then
    echo "Usage: sudo bash nginx/install.sh [--check]" >&2
    exit 2
fi
check_only=${1:-}
[[ -f "$PORTS_ENV" && -r "$PORTS_ENV" ]] ||
    { echo "Missing or unreadable $PORTS_ENV. See config/ports.env.example." >&2; exit 1; }
(( EUID == 0 )) || { echo "Run with sudo." >&2; exit 1; }
command -v nginx >/dev/null || { echo "Install Nginx first." >&2; exit 1; }
[[ -r "$CERT/fullchain.pem" && -r "$CERT/privkey.pem" ]] ||
    { echo "Missing certificate or key in $CERT." >&2; exit 1; }

exec 9>/run/lock/homelab-nginx.lock
flock -n 9 || { echo "Another Homelab Nginx install is running." >&2; exit 1; }

umask 077
stage="$(mktemp -d)"
backup="$(mktemp -d /var/backups/homelab-nginx.XXXXXX)"
declare -a destinations=() originals=()
committed=0
reload_attempted=0
finish() {
    local code=$? i dest
    trap - EXIT
    set +e
    if (( ! committed )); then
        for (( i=${#destinations[@]}-1; i>=0; i-- )); do
            dest=${destinations[i]}
            if [[ -n ${originals[i]} ]]; then
                cp -aT -- "${originals[i]}" "$dest" || code=1
            else
                rm -f -- "$dest" || code=1
            fi
        done
        if (( reload_attempted )); then
            nginx -t && systemctl reload nginx || code=1
        fi
        if (( ${#destinations[@]} )); then
            echo "Restored previous config. Backups: $backup" >&2
        fi
    fi
    rm -rf -- "$stage"
    exit "$code"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Read only the exact numeric port assignment. Never source the credentials file.
env_port() {
    local var=$1
    awk -v key="$var" '
        $0 ~ "^[[:space:]]*(export[[:space:]]+)?" key "[[:space:]]*=" {
            v=$0; sub(/^[^=]*=/,"",v); sub(/[[:space:]]+#.*/,"",v);
            gsub(/^[[:space:]]+|[[:space:]]+$/,"",v);
            if (v ~ /^("[0-9]+"|\047[0-9]+\047)$/) v=substr(v,2,length(v)-2);
            found=1
        }
        END { if (found && v!="" && v!="\"\"" && v!="\047\047") print v }
    ' "$PORTS_ENV"
}

app_port_var() {
    case "$1" in
        melodious) echo MELODIOUS_PORT ;;
        nas) echo FILE_SERVER_PORT ;;
        paper_boy) echo PAPER_BOY_PORT ;;
        naas) echo NO_AS_A_SERVICE_PORT ;;
        quote) echo QUOTE_PORT ;;
        yt_downloader) echo YT_DOWNLOADER_PORT ;;
        monitor) echo MONITOR_PORT ;;
        keybinder) echo KEYBINDER_PORT ;;
        idea_inbox) echo IDEA_INBOX_PORT ;;
        home) echo HOME_PORT ;;
        gotify) echo GOTIFY_PORT ;;
        uptimekuma) echo UPTIME_KUMA_PORT ;;
        macdock) echo MACDOCK_PORT ;;
        monitoring) echo MONITORING_PORT ;;
    esac
}

shopt -s nullglob
mkdir -p "$stage/apps"
for source_file in "$SRC"/apps/*.conf "$SRC"/optional/*.conf.template; do
    name=${source_file##*/}
    name=${name%%.conf*}
    if ! grep -q '__PORT__' "$source_file"; then
        {
            echo '# Managed by homelab/nginx/install.sh'
            cat "$source_file"
        } > "$stage/apps/$name.conf"
        continue
    fi
    var="$(app_port_var "$name")"
    if [[ -z "$var" ]]; then
        echo "$name: no port key mapped for this vhost." >&2
        exit 1
    fi
    port="$(env_port "$var")"
    if [[ -z "$port" ]]; then
        if [[ "$source_file" == *.template ]]; then
            echo "Skipping $name: set $var in config/ports.env to enable the local service."
            continue
        fi
        echo "$name: missing required $var in $PORTS_ENV." >&2
        exit 1
    fi
    if [[ ! "$port" =~ ^[1-9][0-9]{0,4}$ ]] || (( port < 1024 || port > 65535 )); then
        echo "$name: $var must be a port between 1024 and 65535 in $PORTS_ENV." >&2
        exit 1
    fi
    if [[ -f "$stage/port-$port" ]]; then
        echo "$name and $(<"$stage/port-$port") both use port $port. Fix the port settings before installing." >&2
        exit 1
    fi
    printf '%s\n' "$name" > "$stage/port-$port"
    {
        echo '# Managed by homelab/nginx/install.sh'
        sed -E "s/(server 127\.0\.0\.1:)__PORT__;/\1$port;/" "$source_file"
    } > "$stage/apps/$name.conf"
done

save_target() {
    local dest=$1 saved=""
    [[ ! -d "$dest" ]] || { echo "Unexpected directory at $dest" >&2; exit 1; }
    if [[ -e "$dest" || -L "$dest" ]]; then
        saved="$backup${dest}"
        mkdir -p -- "$(dirname -- "$saved")"
        cp -a -- "$dest" "$saved"
    fi
    destinations+=("$dest")
    originals+=("$saved")
}

install_conf() {
    local source_file=$1 dest=$2 mode=$3 next
    mkdir -p -- "$(dirname -- "$dest")"
    save_target "$dest"
    next="$(mktemp "$(dirname -- "$dest")/.homelab-nginx.XXXXXX")"
    if ! install -m "$mode" -- "$source_file" "$next" || ! mv -fT -- "$next" "$dest"; then
        rm -f -- "$next"
        return 1
    fi
}

install_conf "$SRC/nginx.conf" "$DEST/nginx.conf" 0644
for file in "$SRC"/snippets/*.conf; do
    install_conf "$file" "$DEST/snippets/${file##*/}" 0644
done
for file in "$stage"/apps/*.conf; do
    install_conf "$file" "$DEST/apps/${file##*/}" 0644
done
for name in macdock monitoring; do
    dest="$DEST/apps/$name.conf"
    if [[ ! -f "$stage/apps/$name.conf" && -f "$dest" ]] &&
        grep -Fxq '# Managed by homelab/nginx/install.sh' "$dest"; then
        save_target "$dest"
        rm -f -- "$dest"
    fi
done

test_output="$(nginx -t 2>&1)" || { printf '%s\n' "$test_output" >&2; exit 1; }
printf '%s\n' "$test_output"
if [[ "$test_output" == *"conflicting server name"* ]]; then
    echo "Duplicate hostname found in active config. Refusing to reload." >&2
    exit 1
fi
if [[ "$check_only" == --check ]]; then
    echo "Validation passed. No reload requested."
    exit 0
fi

install_conf "$SRC/scripts/reload-nginx-after-renewal.sh" "$HOOK" 0755
reload_attempted=1
systemctl reload nginx
committed=1
echo "Installed and reloaded Homelab Nginx. Backups: $backup"
echo 'Check the client protocol with: sudo tail -f /var/log/nginx/access.log'
