-- Phase 008: live profiles and directory. Consent integrity, approved columns,
-- direct identifier queries, revocation cleanup and profile deletion.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Email sharing needs directory participation and a contact email.
select pg_temp.act_as('att');
select lives_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, public_email, show_public_email)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), 'Avery', 'Example', 'avery.contact@example.test', true) $$,
  'a private profile may be created with an email-sharing request');
select is((select show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), false,
  'email sharing is not enabled without directory participation');
select lives_ok(
  $$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:att') $$,
  'the attendee publishes their profile');
reset role;
select is((select public_email from public.attendee_directory where last_name = 'Example'), null,
  'publishing does not share the contact email');
select pg_temp.act_as('att');
select lives_ok(
  $$ update public.attendee_profiles set show_public_email = true where user_id = pg_temp.k('test-user:att') $$,
  'the attendee explicitly shares the contact email');
reset role;
select is((select public_email from public.attendee_directory where last_name = 'Example'), 'avery.contact@example.test',
  'the projection shows the email after explicit consent');

-- Ordinary edits leave consent untouched.
select pg_temp.act_as('att');
select lives_ok(
  $$ update public.attendee_profiles set organization = 'Example Trails', interests = array['Trails and infrastructure']
     where user_id = pg_temp.k('test-user:att') $$,
  'an ordinary profile edit succeeds');
select results_eq(
  $$ select directory_opt_in, show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att') $$,
  $$ values (true, true) $$, 'an ordinary edit does not change either consent');
reset role;
select is((select organization from public.attendee_directory where last_name = 'Example'), 'Example Trails',
  'the projection is updated in the same transaction');

-- Clearing the contact email ends email sharing.
select pg_temp.act_as('att');
select lives_ok($$ update public.attendee_profiles set public_email = null where user_id = pg_temp.k('test-user:att') $$,
  'the attendee clears the contact email');
select is((select show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), false,
  'clearing the email turns email sharing off');
-- (Phase 009: a changed email needs a separate consent write.)
update public.attendee_profiles set public_email = 'avery.contact@example.test' where user_id = pg_temp.k('test-user:att');
update public.attendee_profiles set show_public_email = true where user_id = pg_temp.k('test-user:att');
select is((select show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), true,
  'email sharing is on again before leaving the directory');

-- Withdrawing the directory through an ordinary update also ends email sharing.
select lives_ok($$ update public.attendee_profiles set directory_opt_in = false where user_id = pg_temp.k('test-user:att') $$,
  'the attendee leaves the directory');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:att') $$,
  'and rejoins it');
select is((select show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), false,
  'rejoining the directory does not restore email sharing');
reset role;
select is((select public_email from public.attendee_directory where last_name = 'Example'), null,
  'the rejoined listing has no email');

-- Approved columns and identifiers.
select pg_temp.act_as('att2');
select isnt_empty(
  $$ select attendee_profile_id, first_name, last_name, organization, professional_title, biography, interests,
            website_url, linkedin_url, public_email
     from public.attendee_directory where conference_id = pg_temp.k('conf:oes2027') $$,
  'an eligible viewer reads the approved directory columns');
select throws_ok($$ select user_id from public.attendee_directory $$, '42501', null, 'account ids are not selectable');
select throws_ok($$ select 1 from public.attendee_directory where user_id is not null $$, '42501', null,
  'account ids cannot be used as a filter');
select throws_ok($$ insert into public.attendee_directory (attendee_profile_id, conference_id, user_id, first_name, last_name)
  values (gen_random_uuid(), pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att2'), 'Fake', 'Row') $$, '42501', null,
  'clients cannot write the projection');
select throws_ok($$ update public.attendee_directory set first_name = 'Changed' $$, '42501', null,
  'clients cannot edit the projection');
select is_empty($$ select 1 from public.conference_registrants $$,
  'registration records are not readable by attendees');
reset role;

-- Direct identifier queries respect eligibility and consent.
create temp table probe as select id from public.attendee_profiles where user_id = pg_temp.k('test-user:att');
grant select on probe to authenticated;
select pg_temp.act_as('none');
select is_empty(
  $$ select 1 from public.attendee_directory where attendee_profile_id = (select id from probe) or first_name = 'Avery' $$,
  'a signed-in non-attendee cannot read a listing by id or name');
reset role;
select pg_temp.act_as('iso');
select is_empty($$ select 1 from public.attendee_directory where first_name = 'Avery' $$,
  'an attendee of another conference cannot read the listing');
reset role;
select pg_temp.act_as('admin', 'aal2');
select is_empty($$ select 1 from public.attendee_directory where first_name = 'Avery' $$,
  'an MFA-verified administrator without eligibility cannot read the listing');
reset role;

-- Withdrawal via the RPC hides the listing from a direct id query.
select pg_temp.act_as('att');
select lives_ok($$ select public.withdraw_directory_consent(pg_temp.k('conf:oes2027')) $$, 'the attendee withdraws consent');
reset role;
select pg_temp.act_as('att2');
select is_empty($$ select 1 from public.attendee_directory where attendee_profile_id = (select id from probe) $$,
  'a withdrawn profile is not readable by its id');
reset role;

-- Deleting a profile keeps the membership and the personal agenda.
select pg_temp.act_as('att');
select lives_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-keynote')) $$,
  'the attendee has an agenda entry');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:att') $$,
  'the attendee publishes again');
select lives_ok($$ delete from public.attendee_profiles where user_id = pg_temp.k('test-user:att') $$,
  'the attendee removes their profile');
reset role;
select is_empty($$ select 1 from public.attendee_directory where attendee_profile_id = (select id from probe) $$,
  'deleting the profile removes the listing');
select isnt_empty($$ select 1 from public.conference_memberships where user_id = pg_temp.k('test-user:att') and status = 'active' $$,
  'the membership is preserved');
select isnt_empty($$ select 1 from public.agenda_entries where user_id = pg_temp.k('test-user:att') $$,
  'the personal agenda is preserved');

-- Revoked owners: cleanup only.
select pg_temp.act_as('rev');
select lives_ok($$ select public.withdraw_directory_consent(pg_temp.k('conf:oes2027')) $$,
  'a revoked owner can withdraw consent');
reset role;
select ok((select not directory_opt_in and not show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:rev')),
  'the revoked owner''s consent is withdrawn');
select pg_temp.act_as('rev');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:rev') $$,
  'a revoked owner''s attempt to republish runs');
reset role;
select is((select directory_opt_in from public.attendee_profiles where user_id = pg_temp.k('test-user:rev')), false,
  'but cannot republish');
select pg_temp.act_as('rev');
select throws_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name)
     values (pg_temp.k('conf:isolation-test-2027'), pg_temp.k('test-user:rev'), 'New', 'Profile') $$,
  '42501', null, 'a revoked owner cannot create a profile elsewhere without eligibility');
reset role;

select * from finish();
rollback;
