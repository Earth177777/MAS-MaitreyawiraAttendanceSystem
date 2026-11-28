#!/bin/sh
# Runs the desktop smoke test with throwaway data in its own schema of the TEST database.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PGBIN=${PGBIN:-/opt/homebrew/opt/postgresql@18/bin}
"$ROOT/scripts/dev-db.sh" start >/dev/null
. "$ROOT/.devdata/db.env"
SCHEMA="smoke_$$"
WORK=$(mktemp -d)
"$PGBIN/psql" "$MAS_TEST_DATABASE_URL" -qc "CREATE SCHEMA $SCHEMA"
trap 'PGOPTIONS="-c client_min_messages=warning" "$PGBIN/psql" "$MAS_TEST_DATABASE_URL" -qc "DROP SCHEMA $SCHEMA CASCADE" >/dev/null; rm -rf "$WORK"' EXIT

(cd "$ROOT/server" && go build -o "$WORK/mas-server" .)
(cd "$ROOT/web" && npm run build >/dev/null)
export MAS_DATABASE_URL="$MAS_TEST_DATABASE_URL&search_path=$SCHEMA"
"$WORK/mas-server" seed-demo -timezone "${MAS_TIMEZONE:-Asia/Singapore}" -out "$WORK/credentials.txt" >/dev/null

cd "$ROOT/desktop"
MAS_SERVER_BINARY="$WORK/mas-server" MAS_SMOKE_CREDENTIALS="$WORK/credentials.txt" \
  MAS_SMOKE_EVIDENCE="$ROOT/WebtinousQA/evidence" ./node_modules/.bin/electron smoke/smoke.mjs
