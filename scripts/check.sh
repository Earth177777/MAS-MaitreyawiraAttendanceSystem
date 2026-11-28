#!/bin/sh
# All automated checks. The desktop smoke test needs a graphical session; skip it with --no-desktop-window.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
"$ROOT/scripts/dev-db.sh" start >/dev/null
. "$ROOT/.devdata/db.env"
echo "== server: format, vet, tests"
cd "$ROOT/server"
[ -z "$(gofmt -l .)" ] || { echo "not gofmt formatted:"; gofmt -l .; exit 1; }
go vet ./...
go test -count=1 ./...
echo "== web: tests and build"
cd "$ROOT/web"
npm test --silent
npm run build --silent >/dev/null
echo "== desktop: routing tests"
cd "$ROOT/desktop"
node --test
if [ "${1:-}" != "--no-desktop-window" ]; then
  echo "== desktop: smoke test with a server outage"
  "$ROOT/scripts/smoke-desktop.sh"
else
  echo "== desktop smoke test NOT RUN"
fi
echo "All checks that ran have passed."
