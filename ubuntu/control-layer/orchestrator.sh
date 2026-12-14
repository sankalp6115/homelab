#!/usr/bin/env bash
set -euo pipefail

# ─── Paths ───────────────────────────────────────────────────────────────────

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ "$(basename "$SCRIPT_DIR")" == "control-layer" ]]; then
    CONTROL_DIR="$SCRIPT_DIR"
else
    CONTROL_DIR="$SCRIPT_DIR/control-layer"
fi

# ─── Make repo scripts executable ────────────────────────────────────────────

chmod +x "$CONTROL_DIR"/*.sh

# ─── Symlink 'homelab' entrypoint into ~/.local/bin ─────────────────────────

mkdir -p "$HOME/.local/bin"
ln -sf "$CONTROL_DIR/homelab.sh" "$HOME/.local/bin/homelab"
echo "✓ Linked $HOME/.local/bin/homelab → $CONTROL_DIR/homelab.sh"

# ─── Configure PATH in .bashrc and .zshrc ────────────────────────────────────

PATH_LINE="export PATH=\"\$HOME/.local/bin:$CONTROL_DIR:\$PATH\""

for rc in "$HOME/.bashrc" "$HOME/.zshrc"; do
    if [[ -f "$rc" ]]; then
        if ! grep -qF "$CONTROL_DIR" "$rc" 2>/dev/null; then
            echo "" >> "$rc"
            echo "# homelab control-layer" >> "$rc"
            echo "$PATH_LINE" >> "$rc"
            echo "✓ Added $CONTROL_DIR to PATH in $(basename "$rc")"
        else
            echo "· PATH already set in $(basename "$rc"), skipping"
        fi
    fi
done

echo ""
echo "Done! Run: source ~/.bashrc (or source ~/.zshrc)"
echo "Then use: homelab status, homelab app-list, homelab app-up <app>, homelab battery ..."
