#!/usr/bin/env bash
set -euo pipefail

CURR_DIR="$PWD"
SRC_DIR="$HOME/obsidian"
DEST_DIR="$HOME/storage/shared/obsidian"

cd "$SRC_DIR"
git pull origin main

mkdir -p "$DEST_DIR/Stash"
rsync -rtv --delete \
  --exclude="Stash" \
  --exclude=".trash/" \
  --exclude=".obsidian/workspace.json" \
  --exclude=".obsidian/workspace-mobile.json" \
  --exclude=".obsidian/cache" \
  --exclude=".git" \
  "$SRC_DIR/" "$DEST_DIR/"

cd "$CURR_DIR"