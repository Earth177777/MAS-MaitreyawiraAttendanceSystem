#!/bin/sh
# Development: adds made-up staff, accounts and one screen to an EMPTY database.
# New random sign-in details are written to .devdata/dev-credentials.txt.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
"$ROOT/scripts/dev-db.sh" start
. "$ROOT/.devdata/db.env"
ZONE=${MAS_TIMEZONE:-$(readlink /etc/localtime | sed 's#.*zoneinfo/##')}
cd "$ROOT/server"
go run . seed-demo -timezone "$ZONE" -out "$ROOT/.devdata/dev-credentials.txt"
