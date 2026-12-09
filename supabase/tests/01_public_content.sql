-- Public visitors (anon): published content only, no private tables.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Expected counts come from the data itself, so owner edits on the development
-- project (acceptance tests, demonstration upkeep) do not break the suite.
create temp table expected on commit drop as select
  (select count(*)::int from public.sessions where conference_id = pg_temp.k('conf:oes2027') and status = 'published') as sessions,
  (select count(*)::int from public.sessions where conference_id = pg_temp.k('conf:oes2027') and status = 'published'
     and track_id is distinct from pg_temp.k('oes2027:track:trk-work')) as sessions_without_work_track,
  (select count(*)::int from public.speakers where conference_id = pg_temp.k('conf:oes2027') and status = 'published') as speakers,
  (select count(*)::int from public.resources where conference_id = pg_temp.k('conf:oes2027') and status = 'published') as resources;
grant select on expected to public;

select pg_temp.act_as_anon();

select results_eq(
  $$ select slug from public.conferences order by slug $$,
  array['isolation-test-2027', 'oes2027'],
  'anon sees only published conferences (draft and archived hidden)');
select is((select count(*)::int from public.sessions where conference_id = pg_temp.k('conf:oes2027')), (select sessions from expected),
  'anon sees the published sessions only; the draft session is hidden');
select is_empty($$ select 1 from public.sessions where id = pg_temp.k('oes2027:session:draft-fixture') $$,
  'anon cannot read a draft session by id');
select is_empty($$ select 1 from public.sessions where conference_id = pg_temp.k('conf:archived-sample-2025') $$,
  'anon cannot read sessions of an archived conference');
select is_empty($$ select 1 from public.conference_days where conference_id = pg_temp.k('conf:archived-sample-2025') $$,
  'anon cannot read days of an archived conference');
select is_empty($$ select 1 from public.session_types where conference_id = pg_temp.k('conf:draft-sample-2028') $$,
  'anon cannot read a published type that belongs to a draft conference');
select is((select count(*)::int from public.speakers where conference_id = pg_temp.k('conf:oes2027')), (select speakers from expected),
  'anon sees published speakers only');
select is_empty($$ select 1 from public.session_speakers where speaker_id = pg_temp.k('oes2027:speaker:draft-fixture') $$,
  'anon cannot see speaker links to draft sessions or speakers');
select isnt_empty($$ select 1 from public.announcements where id = pg_temp.k('oes2027:announcement:ann-welcome') $$,
  'anon sees a current published announcement');
select is_empty($$ select 1 from public.announcements where id in (
    pg_temp.k('oes2027:announcement:draft-fixture'),
    pg_temp.k('oes2027:announcement:expired-fixture'),
    pg_temp.k('oes2027:announcement:ann-field')) $$,
  'anon cannot see draft, expired or not-yet-published announcements');
select is((select count(*)::int from public.resources where conference_id = pg_temp.k('conf:oes2027')), (select resources from expected),
  'anon reads published resources (allowed columns)');
select throws_ok($$ select storage_path from public.resources $$, '42501', null,
  'anon cannot read resources.storage_path');

-- Private tables are not readable or writable at all.
select throws_ok($$ select 1 from public.organizations $$, '42501', null, 'anon cannot read organizations');
select throws_ok($$ select 1 from public.conference_registrants $$, '42501', null, 'anon cannot read registrants');
select throws_ok($$ select 1 from public.conference_memberships $$, '42501', null, 'anon cannot read memberships');
select throws_ok($$ select 1 from public.conference_admins $$, '42501', null, 'anon cannot read admin assignments');
select throws_ok($$ select 1 from public.user_profiles $$, '42501', null, 'anon cannot read account profiles');
select throws_ok($$ select 1 from public.attendee_profiles $$, '42501', null, 'anon cannot read attendee profiles');
select throws_ok($$ select 1 from public.attendee_directory $$, '42501', null, 'anon cannot read the directory');
select throws_ok($$ select 1 from public.agenda_entries $$, '42501', null, 'anon cannot read agendas');
select throws_ok($$ select 1 from public.audit_log $$, '42501', null, 'anon cannot read the audit log');
select throws_ok(
  $$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:oes2027'), 'Anon Track') $$,
  '42501', null, 'anon cannot write conference content');
select throws_ok(
  $$ update public.conferences set name = 'Changed' where slug = 'oes2027' $$,
  '42501', null, 'anon cannot update conferences');

-- Relationship leakage: a draft track hides the published sessions that use it.
-- Since Phase 010 ordinary updates cannot reach this state (records used by
-- published sessions cannot be unpublished), so the guard is disabled here,
-- inside this rolled-back transaction, to keep testing Row Level Security.
reset role;
alter table public.tracks disable trigger tracks_guard_unpublish;
update public.tracks set status = 'draft' where id = pg_temp.k('oes2027:track:trk-work');
alter table public.tracks enable trigger tracks_guard_unpublish;
select pg_temp.act_as_anon();
select is((select count(*)::int from public.sessions where conference_id = pg_temp.k('conf:oes2027')), (select sessions_without_work_track from expected),
  'sessions referencing an unpublished track are hidden from the public');
select is_empty($$ select 1 from public.session_speakers where session_id = pg_temp.k('oes2027:session:s-d1-workforce') $$,
  'speaker links of a hidden session are hidden too');

reset role;
alter table public.venues disable trigger venues_guard_unpublish;
update public.venues set status = 'draft' where id = pg_temp.k('oes2027:venue:ven-reception');
alter table public.venues enable trigger venues_guard_unpublish;
select pg_temp.act_as_anon();
select is_empty($$ select 1 from public.rooms where id = pg_temp.k('oes2027:room:rm-reception') $$,
  'rooms in an unpublished venue are hidden');
select is_empty($$ select 1 from public.sessions where id = pg_temp.k('oes2027:session:s-d1-reception') $$,
  'sessions in a room of an unpublished venue are hidden');

-- Unpublishing the conference hides everything in it.
reset role;
update public.conferences set status = 'draft' where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as_anon();
select is_empty($$ select 1 from public.sessions where conference_id = pg_temp.k('conf:oes2027') $$,
  'no sessions of an unpublished conference are public');
select is_empty($$ select 1 from public.information_items where conference_id = pg_temp.k('conf:oes2027') $$,
  'no information items of an unpublished conference are public');

reset role;
select * from finish();
rollback;
