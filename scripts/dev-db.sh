#!/bin/sh
# Development database only. Uses its own PostgreSQL cluster in .devdata/,
# so databases already on this computer are not touched.
# Usage: scripts/dev-db.sh start|stop
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
PGBIN=${PGBIN:-/opt/homebrew/opt/postgresql@18/bin}
DEV="$ROOT/.devdata"
DATA="$DEV/pg"
PORT=${MAS_DB_PORT:-54329}

[ -x "$PGBIN/pg_ctl" ] || { echo "PostgreSQL 18 not found at $PGBIN. Set PGBIN to its bin folder." >&2; exit 1; }
# Some macOS shells have no valid locale, which stops PostgreSQL from starting.
export LC_ALL=C

case "${1:-start}" in
start)
  umask 077
  mkdir -p "$DEV"
  if [ ! -f "$DATA/PG_VERSION" ]; then
    openssl rand -hex 24 > "$DEV/db-password"
    "$PGBIN/initdb" -D "$DATA" -U mas --auth=scram-sha-256 --pwfile="$DEV/db-password" -E UTF8 >/dev/null
  fi
  if ! "$PGBIN/pg_ctl" -D "$DATA" status >/dev/null 2>&1; then
    "$PGBIN/pg_ctl" -D "$DATA" -l "$DEV/postgres.log" -w \
      -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start >/dev/null
  fi
  PASSWORD=$(cat "$DEV/db-password")
  for name in mas mas_test; do
    found=$(PGPASSWORD="$PASSWORD" "$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U mas -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$name'")
    [ "$found" = "1" ] || PGPASSWORD="$PASSWORD" "$PGBIN/createdb" -h 127.0.0.1 -p "$PORT" -U mas "$name"
  done
  {
    echo "export MAS_DATABASE_URL='postgres://mas:$PASSWORD@127.0.0.1:$PORT/mas?sslmode=disable'"
    echo "export MAS_TEST_DATABASE_URL='postgres://mas:$PASSWORD@127.0.0.1:$PORT/mas_test?sslmode=disable'"
  } > "$DEV/db.env"
  echo "Development database is running on 127.0.0.1:$PORT (settings in .devdata/db.env)."
  ;;
stop)
  "$PGBIN/pg_ctl" -D "$DATA" -m fast stop >/dev/null && echo "Development database stopped."
  ;;
*)
  echo "usage: $0 start|stop" >&2
  exit 2
  ;;
esac
