-- Attendee profiles and the directory: opt-in, consent-based, eligible viewers only.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- The development database may hold real opted-in listings; directory checks
-- only consider listings that belong to this file's synthetic profiles.
create temp table test_listing_ids as
  select p.id from public.attendee_profiles p
  where p.user_id in (select pg_temp.k('test-user:' || u) from unnest(array['att', 'att2', 'none', 'rev', 'mrev', 'iso', 'admin', 'admin2']) as u);
grant select on test_listing_ids to public;

-- Defaults: a new profile is private and hides its public email.
select pg_temp.act_as('att');
select lives_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, public_email)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), 'Private', 'Person', 'private.person@example.test') $$,
  'an eligible attendee creates their own profile');
select results_eq(
  $$ select directory_opt_in, show_public_email, directory_consent_at is null
     from public.attendee_profiles where user_id = pg_temp.k('test-user:att') $$,
  $$ values (false, false, true) $$,
  'directory listing and email display are off by default');
select throws_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:none'), 'Someone', 'Else') $$,
  '42501', null, 'an attendee cannot create a profile for another user');
select throws_ok(
  $$ update public.attendee_profiles set directory_consent_at = now() $$,
  '42501', null, 'consent timestamps are maintained by the database only');
select throws_ok(
  $$ update public.attendee_profiles set user_id = pg_temp.k('test-user:att2') $$,
  '42501', null, 'profile ownership cannot be changed');

reset role;
select is_empty($$ select 1 from public.attendee_directory where first_name = 'Private' $$,
  'a profile that has not opted in is not projected into the directory');

-- Directory visibility for an eligible viewer.
select pg_temp.act_as('att');
select results_eq(
  $$ select first_name, last_name, public_email from public.attendee_directory
     where conference_id = pg_temp.k('conf:oes2027') and attendee_profile_id in (select id from test_listing_ids) order by last_name $$,
  $$ values ('Listed'::text, 'Attendee'::text, null::text) $$,
  'an eligible attendee sees only eligible, opted-in attendees; the email stays hidden without consent');
select is_empty($$ select 1 from public.attendee_directory where conference_id = pg_temp.k('conf:isolation-test-2027') $$,
  'directory entries from another conference are not visible');
select throws_ok($$ select user_id from public.attendee_directory $$, '42501', null,
  'the directory does not expose account ids');
select is_empty($$ select 1 from public.attendee_profiles where user_id <> pg_temp.k('test-user:att') $$,
  'other attendees'' full profiles are not readable');
select is_empty(
  $$ select 1 from public.attendee_profiles p where p.id = (select attendee_profile_id from public.attendee_directory limit 1) $$,
  'a full profile is not readable by id even when its directory entry is');

-- Email consent and withdrawal take effect immediately.
reset role;
select pg_temp.act_as('att2');
select lives_ok($$ update public.attendee_profiles set show_public_email = true where user_id = pg_temp.k('test-user:att2') $$,
  'the listed attendee chooses to show their public email');
reset role;
select pg_temp.act_as('att');
select is((select public_email from public.attendee_directory where last_name = 'Attendee'), 'listed.public@example.test',
  'the public email appears only after consent');
reset role;
select pg_temp.act_as('att2');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = false where user_id = pg_temp.k('test-user:att2') $$,
  'the listed attendee withdraws from the directory');
reset role;
select pg_temp.act_as('att');
select is_empty($$ select 1 from public.attendee_directory where attendee_profile_id in (select id from test_listing_ids) $$, 'withdrawal removes the listing');
reset role;
select is_empty($$ select 1 from public.attendee_directory where last_name = 'Attendee' $$,
  'withdrawal deletes the projection row');
select ok((select directory_consent_at is null from public.attendee_profiles where user_id = pg_temp.k('test-user:att2')),
  'withdrawal clears the consent timestamp');

-- Viewers without eligibility see nothing.
select pg_temp.act_as('none');
select is_empty($$ select 1 from public.attendee_directory $$, 'a signed-in non-attendee sees no directory entries');
reset role;
select pg_temp.act_as('mrev');
select is_empty($$ select 1 from public.attendee_directory $$, 'a revoked member sees no directory entries');
reset role;
select pg_temp.act_as('admin', 'aal2');
select is_empty($$ select 1 from public.attendee_directory $$, 'admins have no special directory access');
select is_empty($$ select 1 from public.attendee_profiles $$, 'admins cannot read attendee profiles');

-- Revoked registrant whose listing still exists: hidden from eligible viewers.
-- Since Phase 012 revocation also withdraws directory participation; a stale
-- listing is recreated here directly to test the policy on its own.
reset role;
update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:att2');
update public.attendee_profiles set directory_opt_in = true
  where user_id in (pg_temp.k('test-user:rev'), pg_temp.k('test-user:mrev'));
select isnt_empty($$ select 1 from public.attendee_directory where last_name = 'Registrant' $$,
  'a stale projection row of the revoked registrant exists for this check');
select pg_temp.act_as('att2');
select results_eq($$ select last_name from public.attendee_directory where attendee_profile_id in (select id from test_listing_ids) order by last_name $$,
  array['Attendee'::text],
  'listings of revoked registrants and revoked memberships are hidden');

-- Revoked owners keep read and delete access to their own data.
reset role;
select pg_temp.act_as('rev');
select isnt_empty($$ select 1 from public.attendee_profiles where user_id = pg_temp.k('test-user:rev') $$,
  'a revoked owner can still read their profile');
select lives_ok(
  $$ update public.attendee_profiles set organization = 'Changed' where user_id = pg_temp.k('test-user:rev') $$,
  'a revoked owner''s update runs');
reset role;
select is((select organization from public.attendee_profiles where user_id = pg_temp.k('test-user:rev')), null,
  'but changes nothing, because updates require eligibility');
select pg_temp.act_as('rev');
select lives_ok($$ delete from public.attendee_profiles where user_id = pg_temp.k('test-user:rev') $$,
  'a revoked owner can delete their profile');
reset role;
select is_empty($$ select 1 from public.attendee_directory where last_name = 'Registrant' $$,
  'deleting the profile removes its directory row');

reset role;
select * from finish();
rollback;
