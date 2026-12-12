-- Phase 015A.1: Saved People and private networking notes. Owner-only access
-- through functions, eligibility and directory rules, note versions, lifecycle
-- removal, temporary closure, owner cleanup, rollover exclusion, no auditing.
-- Synthetic accounts only (example.test).
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Listing id of an account's profile in OES 2027 (read as the test owner).
create function pg_temp.pid(p_user text) returns uuid language sql security definer as
  $$ select id from public.attendee_profiles where conference_id = pg_temp.k('conf:oes2027') and user_id = pg_temp.k('test-user:' || p_user) $$;
create function pg_temp.stored(p_owner text) returns integer language sql security definer as
  $$ select count(*)::int from public.saved_contacts where owner_user_id = pg_temp.k('test-user:' || p_owner) $$;
create function pg_temp.has_saved(p_owner text, p_target text) returns boolean language sql security definer as
  $$ select exists (select 1 from public.saved_contacts where owner_user_id = pg_temp.k('test-user:' || p_owner)
       and target_profile_id = pg_temp.pid(p_target)) $$;

-- Listed targets sca..scg, private profile scp, all eligible in OES 2027; att is listed too.
insert into auth.users (id, aud, role, email, email_confirmed_at)
select pg_temp.k('test-user:' || u), 'authenticated', 'authenticated', 'test-' || u || '@example.test', now()
from unnest(array['sca', 'scb', 'scc', 'scd', 'sce', 'scf', 'scg', 'scp']) as u;
insert into public.conference_registrants (id, conference_id, registration_email, first_name, last_name)
select pg_temp.k('test-registrant:' || u), pg_temp.k('conf:oes2027'), 'test-' || u || '@example.test', 'Test', initcap(u)
from unnest(array['sca', 'scb', 'scc', 'scd', 'sce', 'scf', 'scg', 'scp']) as u;
insert into public.conference_memberships (conference_id, user_id, registrant_id, status, verified_at)
select pg_temp.k('conf:oes2027'), pg_temp.k('test-user:' || u), pg_temp.k('test-registrant:' || u), 'active', now()
from unnest(array['sca', 'scb', 'scc', 'scd', 'sce', 'scf', 'scg', 'scp']) as u;
insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, organization, public_email, show_public_email, directory_opt_in)
select pg_temp.k('conf:oes2027'), pg_temp.k('test-user:' || u), 'Saved', initcap(u), 'Fictional Org',
  case when u = 'scb' then 'scb.public@example.test' end, u = 'scb', u <> 'scp'
from unnest(array['sca', 'scb', 'scc', 'scd', 'sce', 'scf', 'scg', 'scp', 'att']) as u;

-- ---------------------------------------------------------------- structure
select ok((select relrowsecurity from pg_class where oid = 'public.saved_contacts'::regclass), 'RLS is enabled on saved_contacts');
select ok(not has_table_privilege('anon', 'public.saved_contacts', 'select')
  and not has_table_privilege('authenticated', 'public.saved_contacts', 'select'), 'nobody can read saved_contacts directly');
select ok(not has_table_privilege('authenticated', 'public.saved_contacts', 'insert')
  and not has_table_privilege('authenticated', 'public.saved_contacts', 'update')
  and not has_table_privilege('authenticated', 'public.saved_contacts', 'delete'), 'nobody can write saved_contacts directly');
select ok(not has_function_privilege('anon', 'public.save_contact(uuid, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.list_saved_contacts(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.set_saved_contact_note(uuid, uuid, text, integer)', 'execute')
  and not has_function_privilege('anon', 'public.remove_saved_contact(uuid, uuid, integer)', 'execute')
  and not has_function_privilege('anon', 'public.clear_saved_contacts(uuid)', 'execute'), 'anonymous visitors cannot call Saved People functions');
select ok(has_function_privilege('authenticated', 'public.save_contact(uuid, uuid)', 'execute')
  and has_function_privilege('authenticated', 'public.clear_saved_contacts(uuid)', 'execute'), 'signed-in users can call the owner functions');
select is_empty($$ select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'private' and p.proname in ('list_saved_contacts', 'save_contact', 'remove_saved_contact', 'set_saved_contact_note',
    'clear_saved_contacts', 'require_saved_contacts_access', 'visible_listing_user', 'guard_saved_contact')
    and (not p.prosecdef or not coalesce(p.proconfig @> array['search_path=""'], false)) $$,
  'trusted functions are security definer with an empty search_path');
select is_empty($$ select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname in ('list_saved_contacts', 'save_contact', 'remove_saved_contact', 'set_saved_contact_note', 'clear_saved_contacts')
    and p.prosecdef $$, 'public wrappers run as the caller');
select ok(not has_function_privilege('authenticated', 'private.visible_listing_user(uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'private.require_saved_contacts_access(uuid)', 'execute'), 'internal helpers are not callable by clients');
select is_empty($$ select 1 from information_schema.columns where table_schema = 'public' and table_name = 'saved_contacts'
  and column_name in ('first_name', 'last_name', 'organization', 'biography', 'public_email', 'email', 'photo_url', 'professional_title') $$,
  'saved entries copy no profile information');
select is_empty($$ select 1 from pg_trigger where tgrelid = 'public.saved_contacts'::regclass and tgname like '%audit%' $$,
  'saved entries are not audited');
select throws_ok($$ insert into public.saved_contacts (conference_id, owner_user_id, target_profile_id, note)
    values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.pid('sca'), '   ') $$,
  '23514', null, 'the database refuses a blank note');
select throws_ok($$ insert into public.saved_contacts (conference_id, owner_user_id, target_profile_id, note)
    values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.pid('sca'), repeat('x', 1001)) $$,
  '23514', null, 'the database refuses a note over 1,000 characters');
select throws_ok($$ insert into public.saved_contacts (conference_id, owner_user_id, target_profile_id)
    values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.pid('att')) $$,
  '22023', null, 'the database refuses a self-save even from a trusted writer');
select throws_ok($$ insert into public.saved_contacts (conference_id, owner_user_id, target_profile_id)
    values (pg_temp.k('conf:isolation-test-2027'), pg_temp.k('test-user:att'), pg_temp.pid('sca')) $$,
  '23503', null, 'a saved entry cannot point at a listing of another conference');

-- ---------------------------------------------------------------- denials
select pg_temp.act_as_anon();
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sca')) $$, '42501', null, 'guests cannot save');
reset role;
select pg_temp.act_as('none');
select throws_ok($$ select * from public.list_saved_contacts(pg_temp.k('conf:oes2027')) $$, '42501', null, 'unmatched accounts cannot list');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sca')) $$, '42501', null, 'unmatched accounts cannot save');
reset role;
select pg_temp.act_as('rev');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sca')) $$, '42501', null, 'revoked attendees cannot save');
reset role;
select pg_temp.act_as('att');
select throws_ok($$ select * from public.saved_contacts $$, '42501', null, 'eligible attendees cannot read the table directly');
select throws_ok($$ insert into public.saved_contacts (conference_id, owner_user_id, target_profile_id)
    values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.pid('sca')) $$, '42501', null, 'or write it directly');

-- ---------------------------------------------------------------- save
select is((select note_version from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'))), 0, 'an eligible attendee saves a listed attendee');
select is((select count(*)::int from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'))), 1, 'saving again returns the existing entry');
select is((select count(*)::int from public.list_saved_contacts(pg_temp.k('conf:oes2027'))), 1, 'duplicate saves create one entry');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('att')) $$, '22023', null, 'an attendee cannot save their own profile');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), gen_random_uuid()) $$, 'P0002', null, 'a fabricated listing id cannot be saved');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scp')) $$, 'P0002', null, 'a private profile cannot be saved');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('rev')) $$, 'P0002', null, 'a revoked attendee cannot be saved');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'),
    (select attendee_profile_id from public.attendee_directory where first_name = 'Revoked' and last_name = 'Membership')) $$,
  'P0002', null, 'an attendee whose membership was revoked cannot be saved');
reset role;
select pg_temp.act_as('att');
select throws_ok(format($q$ select * from public.save_contact(%L, %L) $q$, pg_temp.k('conf:oes2027'),
    (select id from public.attendee_profiles where user_id = pg_temp.k('test-user:iso'))),
  'P0002', null, 'an attendee of another conference cannot be saved');
select throws_ok(format($q$ select * from public.save_contact(%L, %L) $q$, pg_temp.k('conf:isolation-test-2027'),
    (select id from public.attendee_profiles where user_id = pg_temp.k('test-user:iso'))),
  '42501', null, 'saving in a conference the caller is not eligible for is refused');
select lives_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scb')) $$, 'a second listed attendee is saved');
select lives_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scc')) $$, 'a third listed attendee is saved');
select lives_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scd')) $$, 'a fourth listed attendee is saved');
select lives_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sce')) $$, 'a fifth listed attendee is saved');
select lives_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scf')) $$, 'a sixth listed attendee is saved');
select lives_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scg')) $$, 'a seventh listed attendee is saved');
select is((select count(*)::int from public.list_saved_contacts(pg_temp.k('conf:oes2027'))), 7, 'the owner lists seven saved people');
select is((select saved_contact_count from public.my_conference_data() where conference_id = pg_temp.k('conf:oes2027')), 7,
  'Your conference data counts saved people');

-- ---------------------------------------------------------------- notes
select is((select note from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), E'  Fictional note: talked trails.\n', 0)),
  'Fictional note: talked trails.', 'the owner adds a note (trimmed)');
select is((select note_version from public.list_saved_contacts(pg_temp.k('conf:oes2027')) where attendee_profile_id = pg_temp.pid('sca')), 1,
  'saving a note increments its version');
select throws_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), 'Stale edit', 0) $$,
  '40001', null, 'a stale edit (older version) is refused, never silently overwriting');
select throws_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), 'No version', null) $$,
  '40001', null, 'a note edit must name the version it replaces');
select is((select note from public.list_saved_contacts(pg_temp.k('conf:oes2027')) where attendee_profile_id = pg_temp.pid('sca')),
  'Fictional note: talked trails.', 'the newer note is kept after a refused stale edit');
select throws_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), repeat('y', 1001), 1) $$,
  '22001', null, 'notes over 1,000 characters are refused');
select is((select char_length(note) from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), repeat('y', 1000), 1)), 1000,
  'a 1,000-character note is accepted');
select throws_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), E'bad\u0007bell', 2) $$,
  '22023', null, 'control characters are refused (plain text only)');
select is((select note from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), '<b>Fictional</b> & plain', 2)),
  '<b>Fictional</b> & plain', 'markup is stored as inert plain text');
select is((select note from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), '   ', 3)), null,
  'an empty note deletes the note');
select ok((select exists (select 1 from public.list_saved_contacts(pg_temp.k('conf:oes2027')) where attendee_profile_id = pg_temp.pid('sca'))),
  'deleting a note keeps the saved person');
select throws_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('att2'), 'Not saved', 0) $$,
  'P0002', null, 'a note needs a saved person');
select lives_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('scb'), 'Fictional note about scb', 0) $$,
  'a note is added for another saved person');
select lives_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('scc'), 'Fictional note about scc', 0) $$,
  'and for a third');
reset role;
select is((select first_name || ' ' || last_name from public.attendee_profiles where user_id = pg_temp.k('test-user:scb')), 'Saved Scb',
  'editing a note does not modify the saved attendee''s profile');

-- ---------------------------------------------------------------- other users and administrators
select pg_temp.act_as('att2');
select is_empty($$ select 1 from public.list_saved_contacts(pg_temp.k('conf:oes2027')) $$, 'another attendee cannot see the owner''s saved list');
select throws_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('scb'), 'Hijack', 1) $$,
  'P0002', null, 'another attendee cannot edit the owner''s note');
select is(public.remove_saved_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scb')), false, 'another attendee cannot remove the owner''s entry');
select is(public.clear_saved_contacts(pg_temp.k('conf:oes2027')), 0, 'clearing affects only the caller''s own entries');
reset role;
select ok(pg_temp.has_saved('att', 'scb'), 'the owner''s entry is unaffected by other users');
select pg_temp.act_as('scb');
select is_empty($$ select 1 from public.list_saved_contacts(pg_temp.k('conf:oes2027')) $$, 'a saved attendee cannot see who saved them');
select is_empty($$ select 1 from public.my_conference_data() where saved_contact_count > 0 $$, 'or how many people saved them');
select is_empty($$ select 1 from information_schema.columns where table_schema = 'public' and table_name = 'attendee_directory'
  and column_name ~ 'saved|note' $$, 'the directory reveals nothing about saves');
reset role;
select pg_temp.act_as('admin', 'aal2');
select throws_ok($$ select * from public.saved_contacts $$, '42501', null, 'an aal2 administrator cannot read saved entries or notes');
select throws_ok($$ select * from public.list_saved_contacts(pg_temp.k('conf:oes2027')) $$, '42501', null,
  'an aal2 administrator has no Saved People access without attendee eligibility');
select throws_ok($$ update public.saved_contacts set note = 'x' $$, '42501', null, 'an aal2 administrator cannot change notes');
reset role;
select is_empty($$ select action, entity_type, safe_metadata from public.audit_log where safe_metadata::text ilike '%fictional note%' or entity_type ilike '%contact%' or action ilike '%contact%' $$,
  'no audit record mentions saved entries or note contents');
select pg_temp.act_as('iso');
select is_empty($$ select 1 from public.list_saved_contacts(pg_temp.k('conf:isolation-test-2027')) $$, 'saved entries never cross conferences');
reset role;

-- ---------------------------------------------------------------- directory lifecycle
-- Contact-email withdrawal: the entry stays, the email disappears from the directory.
select pg_temp.act_as('scb');
update public.attendee_profiles set show_public_email = false where user_id = pg_temp.k('test-user:scb');
reset role;
select is((select public_email from public.attendee_directory where attendee_profile_id = pg_temp.pid('scb')), null,
  'after email withdrawal the saved attendee''s email is no longer in the directory');
select ok(pg_temp.has_saved('att', 'scb'), 'email withdrawal keeps the saved entry');

-- Speaker disclosure withdrawal: the badge source disappears, the entry stays.
insert into public.speakers (id, conference_id, first_name, last_name, status)
values (pg_temp.k('test-speaker:sc'), pg_temp.k('conf:oes2027'), 'Test', 'Saved Speaker', 'published');
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$ select public.admin_link_speaker(pg_temp.k('conf:oes2027'), pg_temp.k('test-speaker:sc'), pg_temp.k('test-registrant:scb')) $$,
  'a saved attendee is linked to a speaker');
reset role;
select pg_temp.act_as('scb');
select is(public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), true), true, 'the saved attendee shows the speaker badge');
reset role;
select is((select speaker_id from public.attendee_directory where attendee_profile_id = pg_temp.pid('scb')), pg_temp.k('test-speaker:sc'),
  'the directory carries the speaker id while disclosed');
select pg_temp.act_as('scb');
select is(public.set_speaker_directory_disclosure(pg_temp.k('conf:oes2027'), false), false, 'the saved attendee withdraws speaker identification');
reset role;
select is((select speaker_id from public.attendee_directory where attendee_profile_id = pg_temp.pid('scb')), null,
  'the speaker badge source disappears');
select ok(pg_temp.has_saved('att', 'scb'), 'speaker withdrawal keeps the saved entry');

-- Directory withdrawal removes the entry and its note permanently.
select pg_temp.act_as('scb');
select lives_ok($$ select public.withdraw_directory_consent(pg_temp.k('conf:oes2027')) $$, 'the saved attendee leaves the directory');
reset role;
select ok(not pg_temp.has_saved('att', 'scb'), 'directory withdrawal deletes the saved entry and note');
select pg_temp.act_as('scb');
update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:scb');
reset role;
select ok((select exists (select 1 from public.attendee_directory where attendee_profile_id = pg_temp.pid('scb'))), 'the attendee rejoins the directory');
select ok(not pg_temp.has_saved('att', 'scb'), 'rejoining does not restore the old entry');
select pg_temp.act_as('att');
select is((select note from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scb'))), null,
  'saving again starts a new entry without the old note');
reset role;

-- Profile deletion, registration revocation, membership revocation, account deletion.
select pg_temp.act_as('scc');
delete from public.attendee_profiles where user_id = pg_temp.k('test-user:scc');
reset role;
select is((select count(*)::int from public.saved_contacts where owner_user_id = pg_temp.k('test-user:att')
  and note = 'Fictional note about scc'), 0, 'target profile deletion removes the entry and note');
create temp table ids (name text primary key, id uuid) on commit drop;
insert into ids values ('scd', pg_temp.pid('scd')), ('scf', pg_temp.pid('scf')), ('scg', pg_temp.pid('scg'));
update public.conference_registrants set registration_status = 'revoked' where id = pg_temp.k('test-registrant:scd');
select is_empty($$ select 1 from public.saved_contacts where target_profile_id = (select id from ids where name = 'scd') $$,
  'target registration revocation removes the entry');
update public.conference_registrants set registration_status = 'eligible' where id = pg_temp.k('test-registrant:scd');
select is_empty($$ select 1 from public.saved_contacts where target_profile_id = (select id from ids where name = 'scd') $$,
  'reinstatement does not restore it');
update public.conference_memberships set status = 'revoked' where user_id = pg_temp.k('test-user:scf');
select is_empty($$ select 1 from public.saved_contacts where target_profile_id = (select id from ids where name = 'scf') $$,
  'target membership revocation removes the entry');
delete from auth.users where id = pg_temp.k('test-user:scg');
select is_empty($$ select 1 from public.saved_contacts where target_profile_id = (select id from ids where name = 'scg') $$,
  'target account deletion removes the entry');

-- Eligibility lost outside the registration (unconfirmed email): hidden at once.
update auth.users set email_confirmed_at = null where id = pg_temp.k('test-user:sce');
select pg_temp.act_as('att');
select is_empty($$ select 1 from public.list_saved_contacts(pg_temp.k('conf:oes2027')) where attendee_profile_id = pg_temp.pid('sce') $$,
  'a saved attendee who is no longer eligible is hidden immediately');
select throws_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sce'), 'Hidden', 0) $$,
  'P0002', null, 'and their note cannot be edited');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sce')) $$,
  'P0002', null, 'and they cannot be saved');
reset role;
update auth.users set email_confirmed_at = now() where id = pg_temp.k('test-user:sce');

-- Temporary directory closure hides entries but keeps them.
update public.conferences set directory_open = false where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as('att');
select throws_ok($$ select * from public.list_saved_contacts(pg_temp.k('conf:oes2027')) $$, '42501', null, 'a closed directory conceals Saved People');
select throws_ok($$ select * from public.save_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('att2')) $$, '42501', null, 'and saving is refused');
select throws_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), 'Closed', 4) $$, '42501', null,
  'and notes cannot be edited');
reset role;
select is(pg_temp.stored('att'), 3, 'closure keeps the saved entries');
update public.conferences set directory_open = true where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as('att');
select is((select count(*)::int from public.list_saved_contacts(pg_temp.k('conf:oes2027'))), 3, 'reopening restores access for the eligible owner');
select ok(public.remove_saved_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sce'), null), 'removing a person without a note needs no version');
select is(public.remove_saved_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sce'), null), false, 'removing twice reports nothing removed');
select lives_ok($$ select * from public.set_saved_contact_note(pg_temp.k('conf:oes2027'), pg_temp.pid('scb'), 'Fictional note again', 0) $$,
  'a new note is added');
select throws_ok($$ select public.remove_saved_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('scb'), 0) $$, '40001', null,
  'removal with an outdated note version is refused (note changed elsewhere)');
reset role;

-- ---------------------------------------------------------------- owner eligibility loss and cleanup
update public.conference_registrants set registration_status = 'revoked' where id = pg_temp.k('test-registrant:att');
select pg_temp.act_as('att');
select throws_ok($$ select * from public.list_saved_contacts(pg_temp.k('conf:oes2027')) $$, '42501', null, 'a revoked owner loses ordinary access');
select throws_ok($$ select public.remove_saved_contact(pg_temp.k('conf:oes2027'), pg_temp.pid('sca'), null) $$, '42501', null,
  'a revoked owner cannot use ordinary removal');
select is((select saved_contact_count from public.my_conference_data() where conference_id = pg_temp.k('conf:oes2027')), 2,
  'a revoked owner still sees the count in Your conference data');
reset role;
update public.conference_registrants set registration_status = 'eligible' where id = pg_temp.k('test-registrant:att');
select pg_temp.act_as('att');
select is((select count(*)::int from public.list_saved_contacts(pg_temp.k('conf:oes2027'))), 2,
  'reinstatement restores the owner''s retained entries but not removed ones');
reset role;

-- Annual rollover never copies saved entries.
insert into public.conference_creators (organization_id, user_id) values (pg_temp.k('org:conferenceapp-dev'), pg_temp.k('test-user:admin'));
select pg_temp.act_as('admin', 'aal2');
create temp table rolled (result jsonb) on commit drop;
grant all on rolled to public;
insert into rolled select public.create_next_conference(pg_temp.k('conf:oes2027'), gen_random_uuid(), 'Fictional Summit 2028', 'Fictional 2028',
  'fictional-saved-2028', '2028-06-06', '2028-06-08', 'America/Los_Angeles',
  '{"venues": true, "rooms": true, "session_types": true, "tracks": true, "speakers": true, "information": true, "sponsors": true}');
reset role;
select is((select count(*)::int from public.saved_contacts s join rolled r on s.conference_id = (r.result ->> 'conference_id')::uuid), 0,
  'the next conference starts with no saved entries');
select is((select count(*)::int from public.attendee_directory d join rolled r on d.conference_id = (r.result ->> 'conference_id')::uuid), 0,
  'and no directory listings to resolve old entries');
select ok((select prosrc !~ 'saved_contacts' from pg_proc where oid = 'private.create_next_conference'::regproc), 'conference creation never reads saved entries');
select is(pg_temp.stored('att'), 2, 'the source conference keeps its entries');

-- Archived conference: ordinary access ends; owner cleanup still works.
update public.conferences set status = 'archived' where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as('att');
select throws_ok($$ select * from public.list_saved_contacts(pg_temp.k('conf:oes2027')) $$, '42501', null, 'archived conferences end ordinary access');
select is(public.clear_saved_contacts(pg_temp.k('conf:oes2027')), 2, 'the owner clears saved people and notes of an archived conference');
reset role;
select is(pg_temp.stored('att'), 0, 'cleanup removed only the owner''s entries');
select ok((select count(*) from public.attendee_profiles where user_id in (pg_temp.k('test-user:sca'), pg_temp.k('test-user:att'))) = 2
  and (select count(*) from public.conference_registrants where id = pg_temp.k('test-registrant:sca')) = 1,
  'cleanup keeps profiles and registrations');
select pg_temp.act_as_anon();
select throws_ok($$ select public.clear_saved_contacts(pg_temp.k('conf:oes2027')) $$, '42501', null, 'guests cannot use cleanup');
reset role;

select * from finish();
rollback;
