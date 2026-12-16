#!/usr/bin/env bash
# Uruchamia polecenie ze zmiennymi projektu Supabase z apps/web/.env.local (bez wypisywania kluczy).
# W chmurowej sesji Claude token Management API wstrzykuje proxy: SUPABASE_ACCESS_TOKEN=proxy-injected.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
set -a
# shellcheck disable=SC1091
source "$ROOT/apps/web/.env.local"
set +a
export SUPABASE_TEST_URL="${SUPABASE_TEST_URL:-$NEXT_PUBLIC_SUPABASE_URL}"
export SUPABASE_TEST_ANON_KEY="${SUPABASE_TEST_ANON_KEY:-$NEXT_PUBLIC_SUPABASE_ANON_KEY}"
export SUPABASE_PROJECT_REF="${SUPABASE_PROJECT_REF:-$(echo "$NEXT_PUBLIC_SUPABASE_URL" | sed -E 's#https://([^.]+)\..*#\1#')}"
export NODE_USE_ENV_PROXY="${NODE_USE_ENV_PROXY:-1}"
exec "$@"
