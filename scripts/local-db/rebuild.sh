#!/usr/bin/env bash
# Recreates a local PostgreSQL 16 database from the repository's migration history
# (plus Supabase stand-ins and, optionally, the fictional development seed) and
# runs the pgTAP suites. Local only: never point this at a Supabase project.
# Usage: scripts/local-db/rebuild.sh [dbname] [--no-seed] [--no-tests]
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${1:-oes_local}
PSQL="psql -X -q -v ON_ERROR_STOP=1 -h ${PGHOST:-/var/run/postgresql} ${PGUSER:+-U $PGUSER}"
$PSQL -d postgres -c "drop database if exists $DB" -c "create database $DB"
$PSQL -d "$DB" -f scripts/local-db/supabase-stubs.sql
for f in supabase/migrations/*.sql; do
  v=$(basename "$f" | cut -d_ -f1); n=$(basename "$f" .sql | cut -d_ -f2-)
  $PSQL -d "$DB" -1 -f "$f"
  $PSQL -d "$DB" -c "insert into supabase_migrations.schema_migrations (version, name) values ('$v', '$n')"
done
echo "migrations: $(ls supabase/migrations/*.sql | wc -l)"
[[ " $* " == *" --no-seed "* ]] || $PSQL -d "$DB" -1 -f supabase/seeds/development.sql
if [[ " $* " != *" --no-tests "* ]]; then
  total=0; failed=0
  for t in supabase/tests/[0-9][0-9]_*.sql; do
    out=$($PSQL -d "$DB" -t -A -f "$t" 2>&1 || true)
    p=$(grep -c '^ok ' <<<"$out" || true); f=$(grep -c '^not ok' <<<"$out" || true)
    err=$(grep -c 'ERROR' <<<"$out" || true)
    printf '%s passed=%s failed=%s errors=%s\n' "$(basename "$t" | cut -c1-2)" "$p" "$f" "$err"
    [[ $f -gt 0 || $err -gt 0 ]] && grep -E '^not ok|ERROR|#' <<<"$out" | head -20
    total=$((total + p)); failed=$((failed + f + err))
  done
  echo "total passed=$total failed=$failed"
  [[ $failed -eq 0 ]]
fi
