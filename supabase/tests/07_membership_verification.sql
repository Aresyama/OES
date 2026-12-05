-- Phase 005: membership verification RPC, identity-bound eligibility, consent
-- withdrawal after revocation.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Extra synthetic accounts and registrations for this suite.
insert into auth.users (id, aud, role, email, email_confirmed_at) values
  (pg_temp.k('test-user:claimer'), 'authenticated', 'authenticated', 'claimer@example.test', now()),
  (pg_temp.k('test-user:unconfirmed'), 'authenticated', 'authenticated', 'unconfirmed@example.test', null),
  (pg_temp.k('test-user:mover'), 'authenticated', 'authenticated', 'mover@example.test', now()),
  (pg_temp.k('test-user:dual'), 'authenticated', 'authenticated', 'dual@example.test', now());
insert into public.conference_registrants (id, conference_id, registration_email) values
  (pg_temp.k('test-registrant:claimer'), pg_temp.k('conf:oes2027'), '  Claimer@Example.TEST '),
  (pg_temp.k('test-registrant:unconfirmed'), pg_temp.k('conf:oes2027'), 'unconfirmed@example.test'),
  (pg_temp.k('test-registrant:mover'), pg_temp.k('conf:oes2027'), 'mover@example.test'),
  (pg_temp.k('test-registrant:spoof-target'), pg_temp.k('conf:oes2027'), 'spoof-target@example.test'),
  (pg_temp.k('test-registrant:dual-iso'), pg_temp.k('conf:isolation-test-2027'), 'dual@example.test'),
  (pg_temp.k('test-registrant:revoked-before'), pg_temp.k('conf:oes2027'), 'revoked-before@example.test');
update public.conference_registrants set registration_status = 'revoked'
where id = pg_temp.k('test-registrant:revoked-before');

-- Access control on the RPCs.
select pg_temp.act_as_anon();
select throws_ok($$ select public.verify_conference_membership(pg_temp.k('conf:oes2027')) $$, '42501', null,
  'anonymous callers cannot verify membership');
select throws_ok($$ select public.withdraw_directory_consent(pg_temp.k('conf:oes2027')) $$, '42501', null,
  'anonymous callers cannot withdraw consent');
reset role;

-- Matching verified identity.
select pg_temp.act_as('claimer');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'a signed-in account is not eligible before verification');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'verified',
  'a confirmed email matching an eligible registration (after trim and lower-case) is verified');
select ok(private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'verification makes the account an eligible attendee');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'verified', 'repeating verification is idempotent');
select is((select count(*)::int from public.conference_memberships), 1, 'repeated verification creates exactly one membership');
select ok(not private.is_conference_admin(pg_temp.k('conf:oes2027')), 'verification grants no administrator rights');
select is_empty($$ select 1 from public.conference_admins $$, 'verification creates no administrator assignment');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:isolation-test-2027')), 'verification is scoped to one conference');
reset role;
select is((select actor_user_id from public.audit_log where action = 'membership.created'
           and entity_id = (select id from public.conference_memberships where user_id = pg_temp.k('test-user:claimer'))),
  pg_temp.k('test-user:claimer'), 'membership creation is audited with the verifying account as actor');

-- Non-matching and unverified identities.
select pg_temp.act_as('none');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'not_matched', 'an account without a registration is not matched');
reset role;
select pg_temp.act_as('unconfirmed');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'unverified_email',
  'an account whose email is not confirmed cannot verify, even with a matching registration');
reset role;
select is_empty($$ select 1 from public.conference_memberships where user_id = pg_temp.k('test-user:unconfirmed') $$,
  'no membership is created for an unconfirmed email');

-- Spoofing: client-controlled JWT claims are ignored; auth.users is authoritative.
select set_config('request.jwt.claims', json_build_object(
  'sub', pg_temp.k('test-user:none'), 'role', 'authenticated', 'aal', 'aal1',
  'email', 'spoof-target@example.test',
  'user_metadata', json_build_object('email', 'spoof-target@example.test', 'email_verified', true))::text, true);
set local role authenticated;
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'not_matched',
  'an email in the JWT or user metadata cannot claim someone else''s registration');
reset role;

-- Unknown, draft and archived conferences.
select pg_temp.act_as('claimer');
select is(public.verify_conference_membership(gen_random_uuid()), 'unavailable', 'an unknown conference is unavailable');
select is(public.verify_conference_membership(pg_temp.k('conf:draft-sample-2028')), 'unavailable', 'a draft conference is unavailable');
select is(public.verify_conference_membership(pg_temp.k('conf:archived-sample-2025')), 'unavailable', 'an archived conference is unavailable');
select is(public.verify_conference_membership(null), 'unavailable', 'a missing conference id is unavailable');
reset role;

-- Cross-conference: a registration in conference B does not verify conference A.
select pg_temp.act_as('dual');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'not_matched',
  'a registration for another conference does not match');
select is(public.verify_conference_membership(pg_temp.k('conf:isolation-test-2027')), 'verified',
  'the same account verifies in the conference it registered for');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'and gains nothing in the other conference');
reset role;

-- Revoked registration before claiming.
insert into auth.users (id, aud, role, email, email_confirmed_at)
values (pg_temp.k('test-user:revoked-before'), 'authenticated', 'authenticated', 'revoked-before@example.test', now());
select pg_temp.act_as('revoked-before');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'not_matched', 'a revoked registration cannot be claimed');
reset role;

-- Revoked membership is never reactivated.
select pg_temp.act_as('mrev');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'not_matched', 'a revoked membership is reported as not matched');
reset role;
select is((select status from public.conference_memberships where user_id = pg_temp.k('test-user:mrev')), 'revoked',
  'and is not reactivated');

-- Revoking the registration after a claim removes access immediately.
update public.conference_registrants set registration_status = 'revoked' where id = pg_temp.k('test-registrant:claimer');
select pg_temp.act_as('claimer');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'registration revocation removes eligibility for an existing session');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'not_matched', 'and verification does not restore it');
reset role;
update public.conference_registrants set registration_status = 'eligible' where id = pg_temp.k('test-registrant:claimer');

-- Changed authentication email: the claim no longer matches; no reassignment.
select pg_temp.act_as('mover');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'verified', 'mover verifies with the original email');
reset role;
update auth.users set email_change = 'mover-pending@example.test', email_change_sent_at = now()
where id = pg_temp.k('test-user:mover');
select pg_temp.act_as('mover');
select ok(private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'a pending, unconfirmed email change does not affect eligibility');
reset role;
update auth.users set email = 'mover-new@example.test', email_change = '' where id = pg_temp.k('test-user:mover');
-- Stale JWT still carrying the old email.
select set_config('request.jwt.claims', json_build_object(
  'sub', pg_temp.k('test-user:mover'), 'role', 'authenticated', 'aal', 'aal1', 'email', 'mover@example.test')::text, true);
set local role authenticated;
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')),
  'after the Auth email changes, eligibility ends even if the JWT still carries the old email');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'not_matched',
  'verification with the new email does not reassign the membership');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:mover'), pg_temp.k('oes2027:session:s-d1-keynote')) $$,
  '42501', null, 'restricted features are denied after the email change');
reset role;

-- A different account taking over the old email cannot claim the registration
-- that is still linked to the first account.
insert into auth.users (id, aud, role, email, email_confirmed_at)
values (pg_temp.k('test-user:taker'), 'authenticated', 'authenticated', 'mover@example.test', now());
select pg_temp.act_as('taker');
select is(public.verify_conference_membership(pg_temp.k('conf:oes2027')), 'not_matched',
  'a registration already claimed by another account cannot be claimed again');
reset role;
select is((select count(*)::int from public.conference_memberships where registrant_id = pg_temp.k('test-registrant:mover')), 1,
  'the registration still has exactly one membership');

-- Unconfirming an account (or deleting it) ends eligibility.
update auth.users set email_confirmed_at = null where id = pg_temp.k('test-user:att');
select pg_temp.act_as('att');
select ok(not private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'an unconfirmed identity is not eligible');
reset role;
update auth.users set email_confirmed_at = now() where id = pg_temp.k('test-user:att');

-- Directory: listed attendees whose identity no longer matches are hidden.
update auth.users set email = 'att2-changed@example.test' where id = pg_temp.k('test-user:att2');
select pg_temp.act_as('att');
select is_empty($$ select 1 from public.attendee_directory where last_name = 'Attendee' $$,
  'a listed attendee whose Auth email changed is hidden from the directory');
reset role;

-- Consent withdrawal after revocation (rev: registrant revoked, still listed).
select pg_temp.act_as('rev');
select lives_ok($$ select public.withdraw_directory_consent(pg_temp.k('conf:oes2027')) $$,
  'a revoked attendee can withdraw directory consent');
select lives_ok($$ select public.withdraw_directory_consent(pg_temp.k('conf:oes2027')) $$, 'withdrawal is idempotent');
reset role;
select results_eq(
  $$ select directory_opt_in, show_public_email, directory_consent_at is null
     from public.attendee_profiles where user_id = pg_temp.k('test-user:rev') $$,
  $$ values (false, false, true) $$,
  'withdrawal turns off listing and email sharing and clears consent');
select is_empty($$ select 1 from public.attendee_directory where last_name = 'Registrant' $$,
  'withdrawal removes the directory row');
select isnt_empty($$ select 1 from public.attendee_profiles where user_id = pg_temp.k('test-user:iso') and directory_opt_in $$,
  'withdrawal affects only the caller''s own profile');
select pg_temp.act_as('rev');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:rev') $$,
  'a revoked attendee''s attempt to opt back in runs');
reset role;
select ok((select not directory_opt_in from public.attendee_profiles where user_id = pg_temp.k('test-user:rev')),
  'but changes nothing: withdrawal does not restore general editing');

-- Administrator MFA is unchanged by verification.
insert into public.conference_admins (conference_id, user_id) values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:claimer'));
select pg_temp.act_as('claimer', 'aal1');
select ok(not private.is_conference_admin(pg_temp.k('conf:oes2027')), 'an assigned administrator at aal1 is not an administrator');
reset role;
select pg_temp.act_as('claimer', 'aal2');
select ok(private.is_conference_admin(pg_temp.k('conf:oes2027')), 'the same administrator at aal2 is');
reset role;

select * from finish();
rollback;
