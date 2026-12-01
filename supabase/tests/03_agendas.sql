-- Personal agendas: private to their owner, limited to published sessions.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

select pg_temp.act_as('att');
select lives_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-keynote')) $$,
  'an eligible attendee saves a published session');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-keynote')) $$,
  '23505', null, 'saving the same session twice is rejected');
select lives_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id) values
     (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-resilient')),
     (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-access')) $$,
  'overlapping sessions may both be saved');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:draft-fixture')) $$,
  '42501', null, 'an unpublished session cannot be saved');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('iso:session:1')) $$,
  '42501', null, 'a session from another conference cannot be saved under this conference');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:isolation-test-2027'), pg_temp.k('test-user:att'), pg_temp.k('iso:session:1')) $$,
  '42501', null, 'an attendee cannot save sessions of a conference they are not eligible for');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att2'), pg_temp.k('oes2027:session:s-d1-welcome')) $$,
  '42501', null, 'an attendee cannot write to another user''s agenda');
select is((select count(*)::int from public.agenda_entries), 3, 'the owner reads their own agenda');
select throws_ok(
  $$ update public.agenda_entries set session_id = pg_temp.k('oes2027:session:s-d1-welcome') $$,
  '42501', null, 'agenda entries cannot be updated in place');

-- Other users and admins cannot read it.
reset role;
select pg_temp.act_as('att2');
select is_empty($$ select 1 from public.agenda_entries where user_id = pg_temp.k('test-user:att') $$,
  'another attendee cannot read the agenda');
select lives_ok($$ delete from public.agenda_entries where user_id = pg_temp.k('test-user:att') $$,
  'another attendee''s delete runs but matches nothing');
reset role;
select pg_temp.act_as('admin', 'aal2');
select is_empty($$ select 1 from public.agenda_entries $$, 'conference admins cannot read personal agendas');

-- After revocation the owner can still read and remove, but not add.
reset role;
select is((select count(*)::int from public.agenda_entries where user_id = pg_temp.k('test-user:att')), 3,
  'the other users'' deletes removed nothing');
update public.conference_registrants set registration_status = 'revoked' where id = pg_temp.k('test-registrant:att');
select pg_temp.act_as('att');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-welcome')) $$,
  '42501', null, 'a revoked attendee cannot add entries');
select lives_ok($$ delete from public.agenda_entries where session_id = pg_temp.k('oes2027:session:s-d1-access') $$,
  'the owner can still remove entries');
select is((select count(*)::int from public.agenda_entries), 2, 'the owner''s delete took effect');

reset role;
select * from finish();
rollback;
