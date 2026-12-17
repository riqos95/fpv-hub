#!/usr/bin/env bash
# Testy SQL/RLS (pgTAP) na tymczasowym PostgreSQL z warstwą zgodności Supabase.
# Wymaga: PostgreSQL (initdb, pg_ctl, psql) + pgTAP + pg_prove.
# Użycie: pnpm test:db   (zmienna PG_BIN wskazuje katalog binariów, domyślnie wykrywany)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PORT="${PGTEST_PORT:-54329}"
WORK="$(mktemp -d)"
RUN_AS=()
# initdb nie działa jako root: wtedy uruchamiamy serwer jako użytkownik postgres.
if [ "$(id -u)" = "0" ]; then RUN_AS=(runuser -u postgres --); chown postgres "$WORK"; fi

cleanup() { "${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

"${RUN_AS[@]}" "$PG_BIN/initdb" -D "$WORK/data" -U postgres --auth=trust -E UTF8 >/dev/null
"${RUN_AS[@]}" "$PG_BIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

PSQL=(psql -h "$WORK" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -d postgres -c "create database fpv_test" >/dev/null
"${PSQL[@]}" -d fpv_test -f "$ROOT/supabase/tests/shim/supabase_shim.sql" >/dev/null

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migrate: $(basename "$f")"
  "${PSQL[@]}" -d fpv_test -f "$f" >/dev/null
done

# Dane przykładowe: sprawdzamy, że seed wgrywa się bez błędów (i drugi raz: idempotentność).
for f in "$ROOT"/supabase/seed/*.sql "$ROOT"/supabase/seed/*.sql; do
  "${PSQL[@]}" -d fpv_test -f "$f" >/dev/null
done
echo "seed: ok"

pg_prove -h "$WORK" -p "$PORT" -U postgres -d fpv_test "$ROOT"/supabase/tests/database/*.test.sql
