#!/bin/bash
# Voice Studio for Mac. Everything lives in one folder, so removing that folder uninstalls it.
UV_URL="https://files.pythonhosted.org/packages/60/43/ec2de11ef008e76a8d01c34d573c939c565694f72c0d008d200aa3a5eac3/uv-0.11.32-py3-none-macosx_11_0_arm64.whl"
UV_SHA="2a56d1abf16337350e878b2c869b256b8448ecc4a722b98f8d41e1b3680a587b"
RES="$(cd "$(dirname "$0")/../Resources" && pwd)"
ROOT="$HOME/Library/Application Support/Voice Studio"
SITE="http://localhost:7788"
LOG="$ROOT/log.txt"
PIDFILE="$ROOT/running.pid"

alert() {
  osascript -e 'on run argv' -e 'display alert "Voice Studio" message (item 1 of argv)' -e 'end run' "$1" >/dev/null 2>&1
}

install_uv() {
  [ -x "$ROOT/bin/uv" ] && return 0
  local tmp ok=1
  tmp="$(mktemp -d)" || return 1
  curl -fsSL --retry 3 "$UV_URL" -o "$tmp/uv.zip" &&
    echo "$UV_SHA  $tmp/uv.zip" | shasum -a 256 -c - &&
    unzip -qoj "$tmp/uv.zip" '*/scripts/uv' -d "$tmp" &&
    chmod +x "$tmp/uv" && mv "$tmp/uv" "$ROOT/bin/uv" && ok=0
  rm -rf "$tmp"
  return $ok
}

serve() {
  export UV_CACHE_DIR="$ROOT/engine/packages" UV_PYTHON_INSTALL_DIR="$ROOT/engine/python"
  export UV_PYTHON_PREFERENCE=only-managed HF_HOME="$ROOT/engine/model"
  export VOICE_STUDIO_DATA="$ROOT/data" VOICE_STUDIO_NO_BROWSER=1 VOICE_STUDIO_IDLE_EXIT=1800
  export PYTORCH_ENABLE_MPS_FALLBACK=1
  if ! { install_uv && cd "$ROOT/app" && "$ROOT/bin/uv" run --locked --script app.py; }; then
    alert "Voice Studio couldn't start. Check your internet connection and that you have 10 GB free, then open it again. Details are in $LOG"
  fi
  rm -f "$PIDFILE"
}

if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" != "1" ]; then
  alert "Voice Studio needs a Mac with Apple Silicon (M1 or newer)."
  exit 1
fi

# Already open: go straight to it.
if curl -fs -m 2 "$SITE/api/state" 2>/dev/null | grep -q '"engine"'; then
  open "$SITE"
  exit 0
fi

mkdir -p "$ROOT/app" "$ROOT/bin" || { alert "Voice Studio couldn't create its folder."; exit 1; }
cat "$RES/opening.html" > "$ROOT/app/opening.html"

# Still setting up from an earlier double-click: just show the progress page again.
if ! { [ -f "$PIDFILE" ] && ps -p "$(cat "$PIDFILE")" -o command= 2>/dev/null | grep -q "VoiceStudio"; }; then
  for file in app.py app.py.lock index.html; do cat "$RES/$file" > "$ROOT/app/$file"; done
  set -m # own process group, so it keeps running after this launcher exits
  serve > "$LOG" 2>&1 < /dev/null &
  echo $! > "$PIDFILE"
  disown
fi
open "$ROOT/app/opening.html"
