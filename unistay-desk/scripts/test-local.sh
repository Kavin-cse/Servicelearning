#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Intentionally local-only: never aim fixtures at a production database.
for suite in supabase/tests/*.sql; do
  psql 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' \
    -X --set=ON_ERROR_STOP=1 --file="$suite"
done
