#!/usr/bin/env bash
# Simultaneous-operation checks with two genuinely separate PostgreSQL
# connections against a LOCAL scratch database rebuilt from the migrations and
# the fictional seed. Session A holds its transaction open while session B runs
# the competing operation, so B's statement really overlaps A's.
# Never run against a Supabase project. Usage: scripts/local-db/concurrency/run.sh
set -uo pipefail
cd "$(dirname "$0")/../../.."
DB=oes_concurrency
scripts/local-db/rebuild.sh "$DB" --no-tests >/dev/null 2>&1 || { echo "rebuild failed"; exit 1; }
P="psql -X -q -t -A -v ON_ERROR_STOP=0 -d $DB"
$P -f scripts/local-db/concurrency/setup.sql >/dev/null
pass=0; fail=0
check() { if [[ "$2" == "$3" ]]; then echo "PASS $1"; pass=$((pass+1)); else echo "FAIL $1: expected [$3] got [$2]"; fail=$((fail+1)); fi; }
# pair "A sql" "B sql": A runs in a transaction held open 1.5 s; B starts 0.3 s later.
pair() {
  ( $P -c "begin" -c "$1" -c "select pg_sleep(1.5)" -c "commit" > /tmp/cc_a.out 2>&1 ) &
  local a=$!
  sleep 0.3
  $P -c "$2" > /tmp/cc_b.out 2>&1
  wait $a
}
q() { $P -c "$1" | tr -d '[:space:]'; }

# 1. Simultaneous membership claims by the same account.
claim="select public.cc_act('claimer', 'aal1'); select public.verify_conference_membership(public.ck('conf:oes2027'));"
pair "$claim" "$claim"
check "simultaneous membership claims: both succeed" "$(grep -c verified /tmp/cc_a.out /tmp/cc_b.out | awk -F: '{s+=$2} END {print s}')" "2"
check "simultaneous membership claims: one membership" "$(q "select count(*) from public.conference_memberships where user_id = public.ck('cc-user:claimer')")" "1"

# 2. Simultaneous import commits with the same idempotency key.
$P -c "select public.cc_act('admin');" -c "insert into public.cc_rows select r, public.admin_preview_registration_import(public.ck('conf:oes2027'), (select id from public.registration_sources where name = 'CC source'), r, '{}') ->> 'token' from (select '[{\"row\": 2, \"email\": \"cc-new1@example.test\", \"full_name\": \"New One\", \"status\": \"Registered\", \"registered_at\": null}, {\"row\": 3, \"email\": \"cc-revokee@example.test\", \"full_name\": \"Revokee Synthetic\", \"status\": \"Registered\", \"registered_at\": null}]'::jsonb r) x;" >/dev/null
commit_sql() { echo "select public.cc_act('admin'); select public.admin_commit_registration_import(public.ck('conf:oes2027'), (select id from public.registration_sources where name = 'CC source'), (select rows from public.cc_rows), '{}', (select token from public.cc_rows), public.ck('$1'), 'cc.csv', '{}', '{}', '{}') ->> 'replayed';"; }
pair "$(commit_sql idem-1)" "$(commit_sql idem-1)"
check "same idempotency key: first commit applies" "$(grep -E '^(true|false)$' /tmp/cc_a.out)" "false"
check "same idempotency key: concurrent retry waits and replays" "$(grep -E '^(true|false)$' /tmp/cc_b.out)" "true"
check "same idempotency key: one batch" "$(q "select count(*) from public.registration_import_batches where idempotency_key = public.ck('idem-1')")" "1"
check "same idempotency key: one new registration" "$(q "select count(*) from public.conference_registrants where normalized_email = 'cc-new1@example.test'")" "1"

# 3. Two different commits of the same (now stale) preview.
$P -c "select public.cc_act('admin');" -c "update public.cc_rows set rows = jsonb_set(rows, '{0,email}', '\"cc-new2@example.test\"'), token = null;" -c "update public.cc_rows set token = public.admin_preview_registration_import(public.ck('conf:oes2027'), (select id from public.registration_sources where name = 'CC source'), rows, '{}') ->> 'token';" >/dev/null
pair "$(commit_sql idem-2)" "$(commit_sql idem-3)"
check "different keys, same preview: first applies" "$(grep -E '^(true|false)$' /tmp/cc_a.out)" "false"
check "different keys, same preview: second is rejected as stale" "$(grep -c 'preview\|stale\|changed' /tmp/cc_b.out | tr -d ' ' | sed 's/^[1-9][0-9]*$/1/')" "1"
check "different keys, same preview: one batch" "$(q "select count(*) from public.registration_import_batches where idempotency_key in (public.ck('idem-2'), public.ck('idem-3'))")" "1"

# 4. Manual revocation competing with an import that lists the person as registered.
$P -c "select public.cc_act('admin');" -c "update public.cc_rows set rows = jsonb_set(rows, '{0,email}', '\"cc-new3@example.test\"'), token = null;" -c "update public.cc_rows set token = public.admin_preview_registration_import(public.ck('conf:oes2027'), (select id from public.registration_sources where name = 'CC source'), rows, '{}') ->> 'token';" >/dev/null
revoke="select public.cc_act('admin'); select public.admin_set_registrant_access(r.id, r.updated_at, 'revoke', 'entered_in_error') ->> 'registration_status' from public.conference_registrants r where r.normalized_email = 'cc-revokee@example.test';"
pair "$revoke" "$(commit_sql idem-4)"
check "revocation vs import: revocation stands" "$(q "select registration_status from public.conference_registrants where normalized_email = 'cc-revokee@example.test'")" "revoked"
check "revocation vs import: the overlapping import completes (it saw the person as eligible)" "$(grep -E '^(true|false)$' /tmp/cc_b.out)" "false"
$P -c "select public.cc_act('admin');" -c "update public.cc_rows set token = public.admin_preview_registration_import(public.ck('conf:oes2027'), (select id from public.registration_sources where name = 'CC source'), rows, '{}') ->> 'token';" >/dev/null
$P -c "$(commit_sql idem-5)" >/dev/null 2>&1
check "revocation vs import: a fresh import without approval does not reinstate" "$(q "select registration_status from public.conference_registrants where normalized_email = 'cc-revokee@example.test'")" "revoked"

# 5. Two administrators saving the same session at the same time.
sid=$(q "select id from public.sessions where conference_id = public.ck('conf:oes2027') and status = 'published' order by id limit 1")
save() { echo "select public.cc_act('admin'); select (public.admin_save_session(public.ck('conf:oes2027'), '$sid', s.updated_at, jsonb_build_object('title', '$1', 'day_id', s.day_id, 'type_id', s.type_id, 'room_id', s.room_id, 'start_at', s.start_at, 'end_at', s.end_at, 'status', s.status), coalesce((select jsonb_agg(jsonb_build_object('speaker_id', ss.speaker_id, 'optional_role', ss.optional_role)) from public.session_speakers ss where ss.session_id = s.id), '[]'::jsonb))).id from public.sessions s where s.id = '$sid';"; }
pair "$(save 'Edit A')" "$(save 'Edit B')"
check "concurrent session edits: second save is refused as a conflict" "$(grep -c 'changed\|conflict\|40001' /tmp/cc_b.out | sed 's/^[1-9][0-9]*$/1/')" "1"
check "concurrent session edits: first save kept" "$(q "select title from public.sessions where id = '$sid'")" "EditA"

# 6. Create next conference: same idempotency key from two connections.
create="select public.cc_act('admin'); select public.create_next_conference(public.ck('conf:oes2027'), public.ck('cc-create'), 'Fictional CC 2029', 'CC 2029', 'cc-2029', '2029-10-02', '2029-10-04', 'America/Los_Angeles', '{}') ->> 'conference_id';"
pair "$create" "$create"
check "create next conference: one conference" "$(q "select count(*) from public.conferences where slug = 'cc-2029'")" "1"
check "create next conference: both calls return it" "$(cat /tmp/cc_a.out /tmp/cc_b.out | grep -cE '^[0-9a-f-]{36}$')" "2"

# 7-9. Saved People (Phase 015A.1).
sc_save() { echo "select public.cc_act('saver', 'aal1'); select note_version from public.save_contact(public.ck('conf:oes2027'), public.cc_pid('$1'));"; }
sc_withdraw() { echo "select public.cc_act('$1', 'aal1'); select public.withdraw_directory_consent(public.ck('conf:oes2027'));"; }
sc_count() { q "select count(*) from public.saved_contacts where owner_user_id = public.ck('cc-user:saver') and target_profile_id = public.cc_pid('$1')"; }
pair "$(sc_withdraw target1)" "$(sc_save target1)"
check "withdrawal then overlapping save: the save waits and is refused" "$(grep -c 'not available' /tmp/cc_b.out | sed 's/^[1-9][0-9]*$/1/')" "1"
check "withdrawal then overlapping save: no entry" "$(sc_count target1)" "0"
pair "$(sc_save target2)" "$(sc_withdraw target2)"
check "save then overlapping withdrawal: the save completes first" "$(grep -cE '^0$' /tmp/cc_a.out)" "1"
check "save then overlapping withdrawal: the withdrawal removes the new entry" "$(sc_count target2)" "0"
$P -c "$(sc_save target3)" >/dev/null
note() { echo "select public.cc_act('saver', 'aal1'); select note from public.set_saved_contact_note(public.ck('conf:oes2027'), public.cc_pid('target3'), '$1', 0);"; }
pair "$(note 'Fictional A')" "$(note 'Fictional B')"
check "simultaneous note edits: the second is refused as a conflict" "$(grep -c 'another device' /tmp/cc_b.out | sed 's/^[1-9][0-9]*$/1/')" "1"
check "simultaneous note edits: the first note is kept" "$(q "select note from public.saved_contacts where target_profile_id = public.cc_pid('target3')")" "FictionalA"

echo "concurrency: passed=$pass failed=$fail (local PostgreSQL $(psql -X -t -A -d $DB -c 'show server_version' | cut -d' ' -f1), two connections)"
[[ $fail -eq 0 ]]
