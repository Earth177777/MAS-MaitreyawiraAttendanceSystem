#!/bin/sh
# Development: starts the database, builds if needed, and runs the server on this computer only.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
"$ROOT/scripts/dev-db.sh" start
. "$ROOT/.devdata/db.env"
if [ ! -s "$ROOT/web/public/models/face_recognition_sface_2021dec.onnx" ]; then
  "$ROOT/scripts/fetch-models.sh"
fi
if [ ! -f "$ROOT/web/dist/index.html" ]; then
  (cd "$ROOT/web" && { [ -d node_modules ] || npm ci --no-fund; } && npm run build)
fi
(cd "$ROOT/server" && go build -o "$ROOT/.devdata/mas-server" .)
export MAS_WEB_DIR="$ROOT/web/dist"
exec "$ROOT/.devdata/mas-server" serve
