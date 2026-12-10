-- Phase 013: speaker-attendee identity linking and optional directory speaker identification.
-- Uses its own synthetic speakers, so results do not depend on existing development links.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

insert into public.speakers (id, conference_id, first_name, last_name, biography, status) values
  (pg_temp.k('test-speaker:a'), pg_temp.k('conf:oes2027'), 'Test', 'Speaker A', 'Published test biography', 'published'),
  (pg_temp.k('test-speaker:b'), pg_temp.k('conf:oes2027'), 'Test', 'Speaker B', null, 'published'),
  (pg_temp.k('test-speaker:draft'), pg_temp.k('conf:oes2027'), 'Test', 'Draft Speaker', 'Unpublished biography', 'draft');

-- ---------------------------------------------------------------- structure
select ok((select relrowsecurity from pg_class where oid = 'public.speaker_accounts'::regclass), 'RLS is enabled on speaker_accounts');
select ok(not has_table_privilege('anon', 'public.speaker_accounts', 'select'), 'anonymous visitors cannot read associations');
select ok(not has_table_privilege('authenticated', 'public.speaker_accounts', 'select'), 'signed-in users cannot read the association table');
select ok(not has_table_privilege('authenticated', 'public.speaker_accounts', 'insert')
  and not has_table_privilege('authenticated', 'public.speaker_accounts', 'update')
  and not has_table_privilege('authenticated', 'public.speaker_accounts', 'delete'), 'signed-in users cannot write the association table directly');
select ok(not has_function_privilege('anon', 'public.admin_link_speaker(uuid, uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.my_speaker_link(uuid)', 'execute'), 'anonymous visitors cannot call the linking functions');
select ok(not has_column_privilege('authenticated', 'public.attendee_directory', 'user_id', 'select'), 'directory account ids stay unreadable');
select ok(has_column_privilege('authenticated', 'public.attendee_directory', 'speaker_id', 'select'), 'the directory exposes only the public speaker id');

-- ---------------------------------------------------------------- denials
select pg_temp.act_as_anon();
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:att')) $$,
  '42501', null, 'guests cannot link');
reset role;
select pg_temp.act_as('att');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:att')) $$,
  '42501', null, 'an ordinary attendee cannot link themselves');
select throws_ok($$ select public.admin_list_speaker_links(pg_temp.k('conf:oes2027')) $$, '42501', null, 'an ordinary attendee cannot list links');
reset role;
select pg_temp.act_as('admin', 'aal1');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:att')) $$,
  '42501', null, 'an administrator without MFA (aal1) cannot link');
select throws_ok($$ select public.admin_find_speaker_link_candidates(pg_temp.k('conf:oes2027'), 'test') $$,
  '42501', null, 'an aal1 administrator cannot search link candidates');
reset role;
select pg_temp.act_as('admin2', 'aal2');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:att')) $$,
  '42501', null, 'an administrator of another conference cannot link');

-- ---------------------------------------------------------------- candidates
reset role;
select pg_temp.act_as('admin', 'aal2');
select ok(public.admin_find_speaker_link_candidates(pg_temp.k('conf:oes2027'), 'test-att@example') @> '[{"email": "Test-att@Example.test"}]'::jsonb,
  'an aal2 administrator finds a verified eligible attendee by email');
select ok(not (public.admin_find_speaker_link_candidates(pg_temp.k('conf:oes2027'), 'test-rev') @> '[{"email": "Test-rev@Example.test"}]'::jsonb),
  'revoked registrations are not candidates');
select ok(not (public.admin_find_speaker_link_candidates(pg_temp.k('conf:oes2027'), 'test-mrev') @> '[{"email": "Test-mrev@Example.test"}]'::jsonb),
  'revoked memberships are not candidates');
select ok(not (public.admin_find_speaker_link_candidates(pg_temp.k('conf:oes2027'), 'test-iso') @> '[{"email": "Test-iso@Example.test"}]'::jsonb),
  'attendees of another conference are not candidates');
select is(public.admin_find_speaker_link_candidates(pg_temp.k('conf:oes2027'), 'a'), '[]'::jsonb, 'searches need at least two characters');
select ok(public.admin_find_speaker_link_candidates(pg_temp.k('conf:oes2027'), 'test-att@example')::text !~ 'user_id|biography|directory|interests|public_email',
  'candidates carry no account ids or profile information');

-- ---------------------------------------------------------------- linking rules
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('iso:speaker:1'), pg_temp.k('test-registrant:att')) $$,
  'P0002', null, 'a speaker of another conference cannot be linked');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:iso')) $$,
  '22023', null, 'an attendee of another conference cannot be linked');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:rev')) $$,
  '22023', null, 'a revoked registration cannot be linked');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:mrev')) $$,
  '22023', null, 'a revoked membership cannot be linked');

-- An unverified registration (no membership) cannot be linked.
reset role;
insert into public.conference_registrants (id, conference_id, registration_email, first_name, last_name)
values (pg_temp.k('test-registrant:unclaimed'), pg_temp.k('conf:oes2027'), 'test-unclaimed@example.test', 'Test', 'Unclaimed');
select pg_temp.act_as('admin', 'aal2');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:unclaimed')) $$,
  '22023', null, 'a registration without a verified account cannot be linked');

select lives_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:att')) $$,
  'an aal2 administrator links a speaker to a verified eligible attendee');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:att2')) $$,
  '23505', null, 'a linked speaker cannot be linked to a second account');
select throws_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:b'), pg_temp.k('test-registrant:att')) $$,
  '23505', null, 'a linked account cannot be linked to a second speaker');
select ok(public.admin_list_speaker_links(pg_temp.k('conf:oes2027')) @> pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
  'speaker_id', pg_temp.k('test-speaker:a'), 'registrant_id', pg_temp.k('test-registrant:att'), 'eligible', true)),
  'the administrator sees the current link with its registration');
select ok(public.admin_list_speaker_links(pg_temp.k('conf:oes2027'))::text !~ 'user_id|directory_disclosure|biography',
  'link listings carry no account ids, consent or profile information');
select isnt_empty($$ select 1 from public.audit_log where action = 'speaker.account_linked' and entity_id = pg_temp.k('test-speaker:a') $$,
  'linking is audited');
select is_empty($$ select 1 from public.audit_log where action like 'speaker.account_%' and safe_metadata <> '{}'::jsonb $$,
  'link audit events contain no personal metadata');

-- No privilege escalation or consent from linking.
reset role;
select is((select count(*)::int from public.conference_admins where user_id = pg_temp.k('test-user:att')), 0, 'linking grants no admin assignment');
select is((select count(*)::int from public.conference_memberships where user_id = pg_temp.k('test-user:att')), 1, 'linking creates no membership');
select is_empty($$ select 1 from public.attendee_profiles where user_id = pg_temp.k('test-user:att') $$,
  'linking creates no attendee profile or consent');
select is((select directory_disclosure from public.speaker_accounts where speaker_id = pg_temp.k('test-speaker:a')), false,
  'speaker identification is off by default');

-- Another administrator session cannot read agendas or profiles through linking.
select pg_temp.act_as('admin', 'aal2');
select is_empty($$ select 1 from public.attendee_profiles where user_id = pg_temp.k('test-user:att2') $$, 'administrators still cannot read attendee profiles');
select is_empty($$ select 1 from public.agenda_entries $$, 'administrators still cannot read agendas');

-- ---------------------------------------------------------------- linked attendee
reset role;
select pg_temp.act_as('att');
select is(public.my_speaker_link(pg_temp.k('conf:oes2027')) ->> 'speaker_id', pg_temp.k('test-speaker:a')::text,
  'the linked attendee reads their own published speaker id');
select is(public.my_speaker_link(pg_temp.k('conf:oes2027')) ->> 'directory_disclosure', 'false', 'and sees speaker identification off');
select is(public.my_speaker_link(pg_temp.k('conf:isolation-test-2027')), null, 'the link does not apply to another conference');
select throws_ok($$ select public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true) $$,
  '22023', null, 'speaker identification requires directory participation');
-- Copying published speaker information is a client draft; nothing is published automatically.
select lives_ok($$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, biography)
  values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), 'Test', 'Speaker A', 'Published test biography') $$,
  'the attendee saves a profile using copied speaker details');
select is((select directory_opt_in from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), false,
  'a saved profile is not listed automatically');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:att') $$,
  'the attendee joins the directory');
select is((select public_email from public.attendee_directory where attendee_profile_id = (select id from public.attendee_profiles where user_id = pg_temp.k('test-user:att'))), null,
  'no contact email is shared');
select is((select speaker_id from public.attendee_directory where attendee_profile_id = (select id from public.attendee_profiles where user_id = pg_temp.k('test-user:att'))), null,
  'joining the directory does not show the speaker badge');
select is(public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true), true, 'the attendee chooses to show that they are a speaker');

reset role;
select pg_temp.act_as('att2');
select is((select speaker_id from public.attendee_directory where first_name = 'Test' and last_name = 'Speaker A'), pg_temp.k('test-speaker:a'),
  'another verified attendee sees the published speaker id');
select is((select public_email from public.attendee_directory where first_name = 'Test' and last_name = 'Speaker A'), null,
  'speaker identification does not share a contact email');
select is(public.my_speaker_link(pg_temp.k('conf:oes2027')), null, 'an unlinked attendee has no speaker link');
select throws_ok($$ select public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true) $$,
  '42501', null, 'an unlinked attendee cannot enable speaker identification');
reset role;
select pg_temp.act_as_anon();
select throws_ok($$ select speaker_id from public.attendee_directory $$, '42501', null, 'anonymous visitors cannot read the directory');
reset role;
select pg_temp.act_as('none');
select is_empty($$ select 1 from public.attendee_directory $$, 'signed-in users without eligibility see no listings');

-- Unpublishing the speaker hides the badge; republishing restores the chosen setting.
reset role;
update public.speakers set status = 'draft' where id = pg_temp.k('test-speaker:a');
select is((select speaker_id from public.attendee_directory where user_id = pg_temp.k('test-user:att')), null, 'an unpublished speaker is not identified');
select pg_temp.act_as('att');
select is(public.my_speaker_link(pg_temp.k('conf:oes2027')) ->> 'speaker_id', null, 'the linked attendee gets no id for an unpublished speaker');
select is(public.my_speaker_link(pg_temp.k('conf:oes2027')) ->> 'published', 'false', 'and is told it is not published');
reset role;
update public.speakers set status = 'published' where id = pg_temp.k('test-speaker:a');
select is((select speaker_id from public.attendee_directory where user_id = pg_temp.k('test-user:att')), pg_temp.k('test-speaker:a'), 'republishing shows it again');

-- Directory closure hides everything; reopening does not override consent.
update public.conferences set directory_open = false where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as('att2');
select is_empty($$ select 1 from public.attendee_directory $$, 'a closed directory hides speaker listings');
reset role;
update public.conferences set directory_open = true where id = pg_temp.k('conf:oes2027');

-- Withdrawal.
select pg_temp.act_as('att');
select is(public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), false), false, 'the attendee withdraws speaker identification');
reset role;
select is((select speaker_id from public.attendee_directory where user_id = pg_temp.k('test-user:att')), null, 'withdrawal removes the badge');
select ok(exists (select 1 from public.attendee_directory where user_id = pg_temp.k('test-user:att')), 'the directory listing itself stays');
select is((select count(*)::int from public.audit_log where action like 'speaker.%disclos%'), 0, 'consent choices are not written to the administrator audit log');

-- Withdrawing directory participation withdraws speaker identification; rejoining does not restore it.
select pg_temp.act_as('att');
select lives_ok($$ select public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true) $$, 'speaker identification on again');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = false where user_id = pg_temp.k('test-user:att') $$, 'the attendee leaves the directory');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true, biography = 'Stale save' where user_id = pg_temp.k('test-user:att') $$,
  'an ordinary later profile save rejoins the directory');
reset role;
select is((select directory_disclosure from public.speaker_accounts where speaker_id = pg_temp.k('test-speaker:a')), false,
  'rejoining or a stale save never restores speaker identification');
select is((select speaker_id from public.attendee_directory where user_id = pg_temp.k('test-user:att')), null, 'and the badge stays hidden');
select is((select biography from public.speakers where id = pg_temp.k('test-speaker:a')), 'Published test biography',
  'attendee profile changes never change the speaker record');

-- Profile deletion keeps the speaker and resets consent.
select pg_temp.act_as('att');
select lives_ok($$ select public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true) $$, 'speaker identification on before deletion');
select lives_ok($$ delete from public.attendee_profiles where user_id = pg_temp.k('test-user:att') $$, 'the attendee deletes their profile');
reset role;
select ok(exists (select 1 from public.speakers where id = pg_temp.k('test-speaker:a') and status = 'published'), 'deleting the attendee profile keeps the speaker profile');
select is((select directory_disclosure from public.speaker_accounts where speaker_id = pg_temp.k('test-speaker:a')), false, 'profile deletion resets speaker identification');

-- Revocation and reinstatement.
select pg_temp.act_as('att');
select lives_ok($$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, directory_opt_in)
  values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), 'Test', 'Speaker A', true) $$, 'the attendee rejoins');
select lives_ok($$ select public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true) $$, 'and shows the speaker badge');
reset role;
update public.conference_registrants set registration_status = 'revoked' where id = pg_temp.k('test-registrant:att');
select is((select directory_disclosure from public.speaker_accounts where speaker_id = pg_temp.k('test-speaker:a')), false, 'revocation resets speaker identification');
select pg_temp.act_as('att');
select is(public.my_speaker_link(pg_temp.k('conf:oes2027')), null, 'a revoked attendee loses linked-account access');
select throws_ok($$ select public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true) $$, '42501', null,
  'a revoked attendee cannot enable speaker identification');
select lives_ok($$ select public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), false) $$, 'withdrawal stays possible after revocation');
reset role;
select ok(exists (select 1 from public.speakers where id = pg_temp.k('test-speaker:a') and status = 'published'), 'revocation keeps the published speaker profile');
update public.conference_registrants set registration_status = 'eligible' where id = pg_temp.k('test-registrant:att');
select is((select directory_disclosure from public.speaker_accounts where speaker_id = pg_temp.k('test-speaker:a')), false, 'reinstatement does not restore speaker identification');
select pg_temp.act_as('att');
select is(public.my_speaker_link(pg_temp.k('conf:oes2027')) ->> 'speaker_id', pg_temp.k('test-speaker:a')::text, 'reinstatement restores linked-account access');

-- Membership revocation also resets it.
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:att') $$, 'rejoin after reinstatement');
select lives_ok($$ select public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true) $$, 'speaker identification on');
reset role;
update public.conference_memberships set status = 'revoked' where user_id = pg_temp.k('test-user:att');
select is((select directory_disclosure from public.speaker_accounts where speaker_id = pg_temp.k('test-speaker:a')), false, 'membership revocation resets speaker identification');
update public.conference_memberships set status = 'active' where user_id = pg_temp.k('test-user:att');

-- ---------------------------------------------------------------- unlinking
select pg_temp.act_as('admin', 'aal2');
select throws_ok($$ select public.admin_unlink_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), now() - interval '1 day') $$,
  '40001', null, 'unlinking requires the reviewed link');
select lives_ok($$ select public.admin_unlink_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'),
  (select (l ->> 'linked_at')::timestamptz from pg_catalog.jsonb_array_elements(public.admin_list_speaker_links(pg_temp.k('conf:oes2027'))) l
   where l ->> 'speaker_id' = pg_temp.k('test-speaker:a')::text)) $$, 'an aal2 administrator unlinks');
reset role;
select is_empty($$ select 1 from public.speaker_accounts where speaker_id = pg_temp.k('test-speaker:a') $$, 'the association is removed');
select ok(exists (select 1 from public.speakers where id = pg_temp.k('test-speaker:a')), 'unlinking keeps the speaker');
select ok(exists (select 1 from public.attendee_profiles where user_id = pg_temp.k('test-user:att')), 'unlinking keeps the attendee profile');
select isnt_empty($$ select 1 from public.audit_log where action = 'speaker.account_unlinked' and entity_id = pg_temp.k('test-speaker:a') $$, 'unlinking is audited');
select pg_temp.act_as('att');
select is(public.my_speaker_link(pg_temp.k('conf:oes2027')), null, 'unlinked accounts lose linked-account access');

-- Relinking starts with speaker identification off.
reset role;
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:b'), pg_temp.k('test-registrant:att')) $$,
  'the attendee is linked to a different speaker after unlinking');
reset role;
select is((select directory_disclosure from public.speaker_accounts where user_id = pg_temp.k('test-user:att')), false,
  'a new or changed link never enables speaker identification');

-- Deleting a speaker removes its association.
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$ delete from public.speakers where id = pg_temp.k('test-speaker:b') $$, 'an administrator deletes an unused speaker');
reset role;
select is_empty($$ select 1 from public.speaker_accounts where speaker_id = pg_temp.k('test-speaker:b') $$, 'the association is removed with the speaker');

-- ---------------------------------------------------------------- annual isolation
insert into public.conference_creators (organization_id, user_id)
select organization_id, pg_temp.k('test-user:admin') from public.conferences where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:a'), pg_temp.k('test-registrant:att')) $$, 'relinked for rollover check');
select lives_ok($$ select public.create_next_conference(pg_temp.k('conf:oes2027'), gen_random_uuid(), 'Speaker Link Test 2099', 'Speaker Link Test',
  'speaker-link-test-2099', '2099-05-04', '2099-05-06', 'America/Los_Angeles', '{"venues": true, "rooms": true, "information": true}'::jsonb) $$,
  'creating the next conference succeeds');
reset role;
select is_empty($$ select 1 from public.speaker_accounts sa join public.conferences c on c.id = sa.conference_id where c.slug = 'speaker-link-test-2099' $$,
  'speaker associations are not copied to the next conference');
select is_empty($$ select 1 from public.speakers s join public.conferences c on c.id = s.conference_id where c.slug = 'speaker-link-test-2099' $$,
  'speakers are not copied to the next conference');

select * from finish();
rollback;
