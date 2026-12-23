#!/bin/bash
# Builds dist/Voice-Studio-Mac.zip. Works on Mac or Linux.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist
APP="dist/Voice Studio.app/Contents"
mkdir -p "$APP/MacOS" "$APP/Resources"
cp mac/Info.plist "$APP/"
cp mac/launch.sh "$APP/MacOS/VoiceStudio"
chmod 755 "$APP/MacOS/VoiceStudio"
cp app.py app.py.lock index.html mac/opening.html mac/icon.icns "$APP/Resources/"
(cd dist && zip -qry Voice-Studio-Mac.zip "Voice Studio.app")
echo "Built dist/Voice-Studio-Mac.zip"
