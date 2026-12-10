#!/usr/bin/env bash
# Backup and restore rehearsal on LOCAL scratch databases with synthetic data only
# (Phase 014). Builds a source database from the migrations and the fictional seed,
# adds synthetic registrations and file metadata, takes a logical dump (pg_dump
# custom format), restores it into a new empty database, compares every table's
# row count and content checksum, and runs the pgTAP suites against the restore.
# Never point this at a Supabase project. The dump is written to /tmp and deleted.
# Usage: scripts/local-db/restore-rehearsal.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
SRC=oes_rehearsal_src; DST=oes_rehearsal_restored; DUMP=$(mktemp /tmp/oes-rehearsal-XXXXXX.dump)
PSQL="psql -X -q -v ON_ERROR_STOP=1 -h ${PGHOST:-/var/run/postgresql} ${PGUSER:+-U $PGUSER}"
trap 'rm -f "$DUMP"' EXIT

scripts/local-db/rebuild.sh "$SRC" --no-tests >/dev/null
$PSQL -d "$SRC" <<'SQL'
-- Synthetic registrations, memberships and file metadata (example.test only).
insert into auth.users (id, email, email_confirmed_at)
select gen_random_uuid(), format('rehearsal%s@example.test', i), now() from generate_series(1, 40) i;
insert into public.conference_registrants (conference_id, registration_email, first_name, last_name, registration_status)
select c.id, u.email, 'Rehearsal', 'Person', 'eligible'
from public.conferences c cross join auth.users u where c.slug = 'oes2027' and u.email like 'rehearsal%@example.test';
insert into storage.objects (bucket_id, name, metadata)
select 'conference-assets', c.id || '/rehearsal-' || i || '.pdf', jsonb_build_object('size', 1000 + i, 'mimetype', 'application/pdf')
from public.conferences c cross join generate_series(1, 3) i where c.slug = 'oes2027';
SQL

started=$(date +%s.%N)
pg_dump -h "${PGHOST:-/var/run/postgresql}" ${PGUSER:+-U $PGUSER} -Fc -f "$DUMP" "$SRC"
dumped=$(date +%s.%N)
$PSQL -d postgres -c "drop database if exists $DST" -c "create database $DST"
pg_restore -h "${PGHOST:-/var/run/postgresql}" ${PGUSER:+-U $PGUSER} --exit-on-error -d "$DST" "$DUMP"
restored=$(date +%s.%N)

fingerprint() {
  $PSQL -d "$1" -t -A <<'SQL'
select string_agg(format('%s.%s rows=%s md5=%s', schemaname, relname, n, h), E'\n' order by schemaname, relname)
from (
  select t.schemaname, t.relname,
    (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', t.schemaname, t.relname), false, true, '')))[1]::text as n,
    (xpath('/row/h/text()', query_to_xml(format('select md5(coalesce(string_agg(x::text, ''|'' order by x::text), '''')) as h from %I.%I x', t.schemaname, t.relname), false, true, '')))[1]::text as h
  from pg_stat_user_tables t
  where t.schemaname in ('public', 'private', 'auth', 'storage', 'supabase_migrations')
) s;
SQL
}
a=$(fingerprint "$SRC"); b=$(fingerprint "$DST")
tables=$(wc -l <<<"$a"); rows=$($PSQL -d "$SRC" -t -A -c "select sum(n_live_tup) from pg_stat_user_tables where schemaname in ('public','private','auth','storage','supabase_migrations')")
echo "PostgreSQL: $($PSQL -d postgres -t -A -c 'show server_version')"
echo "dump size: $(stat -c %s "$DUMP") bytes; dump $(printf '%.2f' "$(echo "$dumped - $started" | bc)") s; restore $(printf '%.2f' "$(echo "$restored - $dumped" | bc)") s"
echo "tables compared: $tables"
if [[ "$a" == "$b" ]]; then echo "PASS every table has identical row count and content checksum"; else echo "FAIL differences:"; diff <(echo "$a") <(echo "$b") || true; exit 1; fi
echo "migration history restored: $($PSQL -d "$DST" -t -A -c 'select count(*) from supabase_migrations.schema_migrations') versions"
total=0; failed=0
for t in supabase/tests/[0-9][0-9]_*.sql; do
  out=$($PSQL -d "$DST" -t -A -f "$t" 2>&1 || true)
  p=$(grep -c '^ok ' <<<"$out" || true); f=$(grep -c '^not ok' <<<"$out" || true); e=$(grep -c 'ERROR' <<<"$out" || true)
  total=$((total + p)); failed=$((failed + f + e))
done
echo "suites on the restored database: passed=$total failed=$failed"
$PSQL -d postgres -c "drop database $DST" -c "drop database $SRC"
[[ $failed -eq 0 ]]
