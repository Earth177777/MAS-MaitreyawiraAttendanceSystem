#!/bin/sh
# Builds the desktop installers: .dmg for macOS (Apple silicon and Intel) and .exe for Windows (x64).
# Usage: scripts/build-desktop.sh VERSION [mac|win|all]     e.g. scripts/build-desktop.sh 1.0.0 all
# Output: desktop/dist/. The installers are NOT signed (decision P-11). See docs/desktop-builds.md.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
VERSION=${1:-}
TARGET=${2:-mac}
if ! printf '%s' "$VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$'; then
  echo "usage: scripts/build-desktop.sh VERSION [mac|win|all]   (VERSION like 1.0.0)" >&2
  exit 2
fi
case "$TARGET" in
  mac) FLAGS="--mac" ;;
  win) FLAGS="--win" ;;
  all) FLAGS="--mac --win" ;;
  *) echo "target must be mac, win or all" >&2; exit 2 ;;
esac

# The installers carry the built screens, including the face models.
if [ ! -s "$ROOT/web/public/models/face_recognition_sface_2021dec.onnx" ]; then
  "$ROOT/scripts/fetch-models.sh"
fi
(cd "$ROOT/web" && { [ -d node_modules ] || npm ci --no-fund; } && npm run build)

cd "$ROOT/desktop"
[ -d node_modules ] || npm ci --no-fund
# The version is given for this build only; package.json keeps no version until a release is decided.
./node_modules/.bin/electron-builder $FLAGS --publish never -c.extraMetadata.version="$VERSION"
ls -l dist/*.dmg dist/*.exe 2>/dev/null || true
