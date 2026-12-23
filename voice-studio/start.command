#!/bin/bash
# For Linux: run ./start.command. On a Mac, use the app instead (see README).
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/bin:$PATH"
if ! command -v uv >/dev/null; then
  echo "Setting up (first time only)..."
  curl -LsSf https://astral.sh/uv/install.sh | sh || { read -rp "Setup failed. Check your internet, then press Return."; exit 1; }
fi
echo "Starting Voice Studio. The first time takes several minutes."
uv run --script app.py || read -rp "Voice Studio stopped. Press Return to close."
