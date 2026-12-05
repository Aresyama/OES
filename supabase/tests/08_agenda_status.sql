-- Phase 007: agenda additions respect schedule status; administrators need
-- separate attendee eligibility; saved entries survive cancellation.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Saved before the session is canceled.
select pg_temp.act_as('att');
select lives_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-keynote')) $$,
  'an eligible attendee saves a scheduled session');
reset role;

update public.sessions set schedule_status = 'canceled' where id in
  (pg_temp.k('oes2027:session:s-d1-keynote'), pg_temp.k('oes2027:session:s-d1-access'));
update public.sessions set schedule_status = 'rescheduled' where id = pg_temp.k('oes2027:session:s-d1-resilient');

select pg_temp.act_as('att');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-access')) $$,
  '42501', null, 'a canceled session cannot be added through the Data API');
select lives_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-resilient')) $$,
  'a rescheduled session can be added');
select is(
  (select count(*)::int from public.agenda_entries where session_id = pg_temp.k('oes2027:session:s-d1-keynote')), 1,
  'an entry saved before cancellation stays in the agenda');
select lives_ok(
  $$ delete from public.agenda_entries where session_id = pg_temp.k('oes2027:session:s-d1-keynote') $$,
  'the owner can remove a canceled session');
select is(
  (select count(*)::int from public.agenda_entries where session_id = pg_temp.k('oes2027:session:s-d1-keynote')), 0,
  'the canceled entry was removed');
reset role;

-- Administrators without attendee eligibility cannot create personal agendas, even with MFA.
select pg_temp.act_as('admin', 'aal2');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:admin'), pg_temp.k('oes2027:session:s-d1-welcome')) $$,
  '42501', null, 'an MFA-verified administrator without eligibility cannot save sessions');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:admin'), pg_temp.k('oes2027:session:draft-fixture')) $$,
  '42501', null, 'an administrator cannot save an unpublished session either');
reset role;

-- Signed in without a membership.
select pg_temp.act_as('none');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:none'), pg_temp.k('oes2027:session:s-d1-welcome')) $$,
  '42501', null, 'a signed-in user without conference eligibility cannot save sessions');
reset role;

select * from finish();
rollback;
