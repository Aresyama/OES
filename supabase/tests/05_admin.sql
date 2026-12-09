-- Conference administration: assigned conference only, MFA (aal2) required.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Without MFA an assigned admin has public access only.
select pg_temp.act_as('admin', 'aal1');
select ok(not private.is_conference_admin(pg_temp.k('conf:oes2027')), 'an admin without MFA is not treated as an admin');
select throws_ok(
  $$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:oes2027'), 'No MFA Track') $$,
  '42501', null, 'an admin without MFA cannot write content');
select is_empty($$ select 1 from public.sessions where id = pg_temp.k('oes2027:session:draft-fixture') $$,
  'an admin without MFA cannot read drafts');
select is_empty($$ select 1 from public.conference_registrants $$, 'an admin without MFA cannot read registrants');
select is_empty($$ select 1 from public.audit_log $$, 'an admin without MFA cannot read the audit log');
select results_eq($$ select user_id from public.conference_admins $$, $$ values (pg_temp.k('test-user:admin')) $$,
  'a user sees their own admin assignment and no others');

-- With MFA: full management of the assigned conference.
reset role;
select pg_temp.act_as('admin', 'aal2');
select ok(private.is_conference_admin(pg_temp.k('conf:oes2027')), 'an assigned admin with MFA is an admin');
select ok(not private.is_conference_admin(pg_temp.k('conf:isolation-test-2027')), 'admin rights do not extend to other conferences');
select isnt_empty($$ select 1 from public.sessions where id = pg_temp.k('oes2027:session:draft-fixture') $$,
  'an admin reads draft sessions of their conference');
select lives_ok(
  $$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:oes2027'), 'Admin Track') $$,
  'an admin adds content to their conference');
select lives_ok(
  $$ update public.sessions set notice = 'Room change' where id = pg_temp.k('oes2027:session:s-d1-keynote') $$,
  'an admin edits a session');
select throws_ok(
  $$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:isolation-test-2027'), 'Cross Track') $$,
  '42501', null, 'an admin cannot add content to another conference');
select lives_ok(
  $$ update public.sessions set title = 'Hijacked' where id = pg_temp.k('iso:session:1') $$,
  'an update aimed at another conference runs');
select throws_ok(
  $$ update public.sessions set conference_id = pg_temp.k('conf:isolation-test-2027') where id = pg_temp.k('oes2027:session:s-d1-keynote') $$,
  '42501', null, 'content cannot be moved to another conference (session scope is not writable since Phase 010)');
select throws_ok($$ update public.conferences set organization_id = gen_random_uuid() where slug = 'oes2027' $$,
  '42501', null, 'admins cannot move a conference to another organization');
select throws_ok($$ update public.conferences set slug = 'renamed' where slug = 'oes2027' $$,
  '42501', null, 'admins cannot change the conference slug');
select lives_ok($$ update public.conferences set welcome_message = 'Updated welcome' where slug = 'oes2027' $$,
  'admins edit presentation fields of their conference');
select is_empty($$ select 1 from public.conferences where slug = 'draft-sample-2028' $$,
  'admins cannot see unpublished conferences they do not manage');

-- Registrants: admin-managed, per conference.
select isnt_empty($$ select 1 from public.conference_registrants where id = pg_temp.k('test-registrant:att') $$, 'an admin reads registrants of their conference');
select is_empty($$ select 1 from public.conference_registrants where conference_id <> pg_temp.k('conf:oes2027') $$, 'an admin reads registrants of their conference only');
select lives_ok(
  $$ select public.admin_add_registrant(pg_temp.k('conf:oes2027'), 'new.registrant@example.test', 'New Registrant') $$,
  'an admin adds a registrant (through the trusted operation)');
select throws_ok(
  $$ select public.admin_add_registrant(pg_temp.k('conf:isolation-test-2027'), 'cross.registrant@example.test', null) $$,
  '42501', null, 'an admin cannot add registrants to another conference');
select throws_ok(
  $$ insert into public.conference_registrants (conference_id, registration_email)
     values (pg_temp.k('conf:oes2027'), 'direct.registrant@example.test') $$,
  '42501', null, 'registrations cannot be written directly (Phase 010: trusted operations only)');
select isnt_empty($$ select 1 from public.conference_memberships where user_id = pg_temp.k('test-user:att') $$, 'an admin reads memberships of their conference');
select is_empty($$ select 1 from public.conference_memberships where conference_id <> pg_temp.k('conf:oes2027') $$, 'an admin reads memberships of their conference only');

-- Administrator assignments are not client-writable.
select throws_ok(
  $$ insert into public.conference_admins (conference_id, user_id)
     values (pg_temp.k('conf:isolation-test-2027'), pg_temp.k('test-user:admin')) $$,
  '42501', null, 'an admin cannot assign themselves to another conference');
select throws_ok(
  $$ insert into public.conference_admins (conference_id, user_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att')) $$,
  '42501', null, 'an admin cannot assign other admins from the client');
select throws_ok($$ delete from public.conference_admins $$, '42501', null, 'admin assignments cannot be deleted from the client');

-- Audit log: readable by the conference's admins, never writable.
select isnt_empty($$ select 1 from public.audit_log where action = 'session.schedule_changed' or action = 'registrant.added' $$,
  'admin actions are audited and readable by the conference admin');
select is_empty($$ select 1 from public.audit_log where conference_id <> pg_temp.k('conf:oes2027') $$,
  'audit entries of other conferences are not readable');
select throws_ok(
  $$ insert into public.audit_log (conference_id, action, entity_type) values (pg_temp.k('conf:oes2027'), 'forged', 'x') $$,
  '42501', null, 'audit entries cannot be inserted by clients');
select throws_ok($$ update public.audit_log set action = 'tampered' $$, '42501', null, 'audit entries cannot be modified');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'audit entries cannot be deleted');

reset role;
select is((select title from public.sessions where id = pg_temp.k('iso:session:1')), 'Isolation Test Session',
  'the cross-conference update changed nothing');
select isnt_empty($$ select 1 from public.audit_log where conference_id = pg_temp.k('conf:oes2027')
    and actor_user_id = pg_temp.k('test-user:admin') $$,
  'audit entries record the acting admin');
select is_empty($$ select 1 from public.audit_log where safe_metadata::text ilike '%@example.test%' $$,
  'audit metadata contains no email addresses');

-- Removing the assignment removes access immediately.
delete from public.conference_admins where user_id = pg_temp.k('test-user:admin');
select pg_temp.act_as('admin', 'aal2');
select is_empty($$ select 1 from public.conference_registrants $$, 'a removed admin loses registrant access immediately');

-- Other signed-in users: no audit access.
reset role;
select pg_temp.act_as('att');
select is_empty($$ select 1 from public.audit_log $$, 'attendees cannot read the audit log');

reset role;
select * from finish();
rollback;
