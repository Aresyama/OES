-- Phase 009: disabled profile photographs and renewed contact-email consent.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Photographs cannot be written by ordinary clients.
select pg_temp.act_as('att');
select throws_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, photo_url)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), 'Avery', 'Example', 'https://example.test/a.jpg') $$,
  '42501', null, 'a new profile cannot include a photograph URL');
select lives_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, public_email)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), 'Avery', 'Example', 'avery.one@example.test') $$,
  'a profile without a photograph is created');
select throws_ok(
  $$ update public.attendee_profiles set photo_url = 'https://example.test/a.jpg' where user_id = pg_temp.k('test-user:att') $$,
  '42501', null, 'a photograph URL cannot be added by update');
select throws_ok(
  $$ update public.attendee_profiles set photo_url = null where user_id = pg_temp.k('test-user:att') $$,
  '42501', null, 'the photograph column cannot be updated at all');
select throws_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, photo_url)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), 'Avery', 'Example', 'https://example.test/a.jpg')
     on conflict (conference_id, user_id) do update set photo_url = excluded.photo_url $$,
  '42501', null, 'an upsert cannot write a photograph URL');
select lives_ok(
  $$ update public.attendee_profiles set organization = 'Example Trails', biography = 'Trail builder.'
     where user_id = pg_temp.k('test-user:att') $$,
  'ordinary profile editing still works');
select is((select photo_url from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), null,
  'the owner can still read their own profile, and it has no photograph');
reset role;

-- The unused directory photograph column is not readable.
select pg_temp.act_as('att2');
select throws_ok($$ select photo_url from public.attendee_directory $$, '42501', null,
  'directory photograph URLs are not selectable');
select isnt_empty(
  $$ select attendee_profile_id, first_name, last_name, organization, public_email
     from public.attendee_directory where conference_id = pg_temp.k('conf:oes2027') $$,
  'the approved directory columns remain readable');
reset role;

-- Publish with email sharing, then change the contact email.
select pg_temp.act_as('att');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:att') $$,
  'the attendee publishes their profile');
select lives_ok($$ update public.attendee_profiles set show_public_email = true where user_id = pg_temp.k('test-user:att') $$,
  'and explicitly shares the contact email');
reset role;
select is((select public_email from public.attendee_directory where last_name = 'Example'), 'avery.one@example.test',
  'the consented email is visible');

select pg_temp.act_as('att');
select lives_ok($$ update public.attendee_profiles set public_email = 'avery.two@example.test' where user_id = pg_temp.k('test-user:att') $$,
  'the attendee changes the contact email');
select results_eq(
  $$ select directory_opt_in, show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att') $$,
  $$ values (true, false) $$, 'changing the email ends email sharing but keeps directory participation');
reset role;
select is((select public_email from public.attendee_directory where last_name = 'Example'), null,
  'neither the old nor the new email is visible');

select pg_temp.act_as('att');
select lives_ok(
  $$ update public.attendee_profiles set public_email = 'avery.three@example.test', show_public_email = true
     where user_id = pg_temp.k('test-user:att') $$,
  'a combined change-and-share update runs');
select is((select show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), false,
  'a changed email is never shared in the same write');
select lives_ok($$ update public.attendee_profiles set show_public_email = true where user_id = pg_temp.k('test-user:att') $$,
  'the attendee renews consent separately');
reset role;
select is((select public_email from public.attendee_directory where last_name = 'Example'), 'avery.three@example.test',
  'the new email is visible only after renewed consent');

select pg_temp.act_as('att');
select lives_ok($$ update public.attendee_profiles set biography = 'Updated.' where user_id = pg_temp.k('test-user:att') $$,
  'an unrelated edit runs');
select is((select show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), true,
  'an unrelated edit keeps email sharing');
select lives_ok($$ update public.attendee_profiles set public_email = 'avery.three@example.test' where user_id = pg_temp.k('test-user:att') $$,
  'writing the same email again runs');
select is((select show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), true,
  'an unchanged email keeps email sharing');
select lives_ok($$ update public.attendee_profiles set public_email = null where user_id = pg_temp.k('test-user:att') $$,
  'the attendee clears the contact email');
select lives_ok($$ update public.attendee_profiles set public_email = 'avery.four@example.test' where user_id = pg_temp.k('test-user:att') $$,
  'and adds a new one');
select is((select show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), false,
  'a cleared and re-added email stays unshared');
reset role;
select is((select public_email from public.attendee_directory where last_name = 'Example'), null,
  'the re-added email is not visible');

reset role;
select * from finish();
rollback;
