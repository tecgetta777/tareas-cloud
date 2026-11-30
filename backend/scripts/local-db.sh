#!/usr/bin/env bash
# Levanta un PostgreSQL 17 local (binarios oficiales empaquetados en npm: @embedded-postgres)
# para desarrollo, pruebas de integración y de rendimiento. NO se usa en producción.
# Uso: bash scripts/local-db.sh start|stop
set -euo pipefail
BIN="$(cd "$(dirname "$0")/.." && pwd)/node_modules/@embedded-postgres/linux-x64/native/bin"
DATA="${LOCAL_PG_DIR:-/tmp/tareas-pg}"; PORT="${LOCAL_PG_PORT:-54329}"
RUN=(); if [ "$(id -u)" = 0 ]; then id pgrun >/dev/null 2>&1 || useradd -m pgrun; RUN=(su pgrun -s /bin/bash -c); fi
run() { if [ ${#RUN[@]} -gt 0 ]; then "${RUN[@]}" "$*"; else bash -c "$*"; fi; }
case "${1:-start}" in
  start)
    if [ ! -d "$DATA/data" ]; then
      mkdir -p "$DATA"; [ ${#RUN[@]} -gt 0 ] && chown pgrun "$DATA"
      PASS="$(openssl rand -hex 16)"; echo "$PASS" > "$DATA/.pw"; [ ${#RUN[@]} -gt 0 ] && chown pgrun "$DATA/.pw"
      run "$BIN/initdb -D $DATA/data -U postgres --auth=scram-sha-256 --pwfile=$DATA/.pw -E UTF8 >/dev/null"
    fi
    run "$BIN/pg_ctl -D $DATA/data -l $DATA/log -o '-p $PORT -k /tmp' -w start >/dev/null"
    PASS="$(cat "$DATA/.pw")"
    PGPASSWORD="$PASS" psql -h 127.0.0.1 -p "$PORT" -U postgres -tc "SELECT 1 FROM pg_database WHERE datname='tareas'" | grep -q 1 \
      || PGPASSWORD="$PASS" psql -h 127.0.0.1 -p "$PORT" -U postgres -qc "CREATE DATABASE tareas"
    echo "ADMIN_DATABASE_URL=postgres://postgres:$PASS@127.0.0.1:$PORT/tareas" > .local-db.env
    echo "PostgreSQL local en 127.0.0.1:$PORT (credenciales en .local-db.env, ignorado por git)";;
  stop) run "$BIN/pg_ctl -D $DATA/data -w stop >/dev/null"; echo detenido;;
esac
