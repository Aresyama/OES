-- Attendee eligibility: signed in is not the same as eligible.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Signed in without a membership.
select pg_temp.act_as('none');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'a signed-in user without a membership is not eligible');
select is_empty($$ select 1 from public.conference_registrants $$, 'a non-admin cannot enumerate registrants');
select is_empty($$ select 1 from public.conference_memberships $$, 'a user without a membership sees no memberships');
select throws_ok(
  $$ insert into public.conference_memberships (conference_id, user_id, registrant_id, status, verified_at)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:none'), pg_temp.k('test-registrant:att'), 'active', now()) $$,
  '42501', null, 'users cannot create their own membership');
select throws_ok(
  $$ insert into public.conference_registrants (conference_id, registration_email)
     values (pg_temp.k('conf:oes2027'), 'self-added@example.test') $$,
  '42501', null, 'users cannot add themselves to the registrant list');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:none'), pg_temp.k('oes2027:session:s-d1-keynote')) $$,
  '42501', null, 'a non-eligible user cannot save agenda entries');
select throws_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:none'), 'No', 'Membership') $$,
  '42501', null, 'a non-eligible user cannot create an attendee profile');

-- Eligible attendee.
reset role;
select pg_temp.act_as('att');
select ok(private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'an active, verified, eligible member is eligible');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:isolation-test-2027')), 'eligibility does not carry across conferences');
select is((select count(*)::int from public.conference_memberships), 1, 'an attendee sees only their own membership');
select is_empty($$ select 1 from public.conference_registrants $$, 'an attendee cannot read registrant records');
select throws_ok(
  $$ update public.conference_memberships set status = 'active' where user_id = pg_temp.k('test-user:att') $$,
  '42501', null, 'an attendee cannot modify their membership');

-- Revoked registrant / revoked membership.
reset role;
select pg_temp.act_as('rev');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'revoking the registrant removes eligibility');
reset role;
select pg_temp.act_as('mrev');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'revoking the membership removes eligibility');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:mrev'), pg_temp.k('oes2027:session:s-d1-keynote')) $$,
  '42501', null, 'a revoked member cannot save agenda entries');

-- Revocation takes effect immediately for an existing session.
reset role;
update public.conference_registrants set registration_status = 'revoked' where id = pg_temp.k('test-registrant:att');
select pg_temp.act_as('att');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'revocation applies on the next query');

-- A conference that is no longer published grants no eligibility.
reset role;
select pg_temp.act_as('att2');
select ok(private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'att2 is eligible while the conference is published');
reset role;
update public.conferences set status = 'archived' where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as('att2');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'archiving the conference ends eligibility');

-- Verification flags in user metadata grant nothing.
reset role;
select set_config('request.jwt.claims', json_build_object(
  'sub', pg_temp.k('test-user:none'), 'role', 'authenticated', 'aal', 'aal2',
  'user_metadata', json_build_object('eligible', true, 'admin', true))::text, true);
set local role authenticated;
select ok(not private.is_eligible_attendee(pg_temp.k('conf:isolation-test-2027')), 'user_metadata claims do not grant eligibility');
select ok(not private.is_conference_admin(pg_temp.k('conf:isolation-test-2027')), 'user_metadata claims do not grant admin access');

reset role;
select * from finish();
rollback;
