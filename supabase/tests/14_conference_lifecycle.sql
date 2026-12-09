-- Phase 012: conference creation authority, create next conference (copy
-- rules, isolation, idempotency, atomicity), directory availability,
-- revocation consent reset, owner cleanup after archival. Synthetic data only.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

create temp table t (key text primary key, value jsonb) on commit drop;
grant all on t to public;
create function pg_temp.v(p_key text) returns jsonb language sql as $$ select value from t where key = p_key $$;
create function pg_temp.slug_conf(p_slug text) returns uuid language sql security definer as
  $$ select id from public.conferences where slug = p_slug $$;
create function pg_temp.n(p_table text, p_conference uuid) returns integer language plpgsql security definer as $$
declare v integer;
begin
  execute format('select count(*)::int from public.%I where conference_id = $1', p_table) into v using p_conference;
  return v;
end $$;
create function pg_temp.create_next(p_key uuid, p_slug text, p_start date, p_end date, p_options jsonb,
  p_source uuid default null, p_tz text default 'America/Los_Angeles') returns jsonb language sql as $$
  select public.create_next_conference(coalesce(p_source, pg_temp.k('conf:oes2027')), p_key, 'Fictional Summit 2028', 'Fictional 2028',
    p_slug, p_start, p_end, p_tz, p_options) $$;

-- Synthetic accounts: creator administers OES and holds creation authority for
-- its organization; outsider holds creation authority only for the isolation
-- organization; rein is an attendee whose access is revoked and reinstated.
insert into auth.users (id, aud, role, email, email_confirmed_at)
select pg_temp.k('test-user:' || u), 'authenticated', 'authenticated', 'test-' || u || '@example.test', now()
from unnest(array['creator', 'outsider', 'rein']) as u;
insert into public.conference_admins (conference_id, user_id) values
  (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:creator')),
  (pg_temp.k('conf:isolation-test-2027'), pg_temp.k('test-user:outsider'));
insert into public.conference_creators (organization_id, user_id) values
  (pg_temp.k('org:conferenceapp-dev'), pg_temp.k('test-user:creator')),
  (pg_temp.k('org:isolation-test'), pg_temp.k('test-user:outsider'));
insert into public.conference_registrants (id, conference_id, registration_email, full_name)
values (pg_temp.k('test-registrant:rein'), pg_temp.k('conf:oes2027'), 'test-rein@example.test', 'Test Rein');
insert into public.conference_memberships (conference_id, user_id, registrant_id, status, verified_at)
values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:rein'), pg_temp.k('test-registrant:rein'), 'active', now());
insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, organization, public_email, show_public_email, directory_opt_in)
values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:rein'), 'Rein', 'Stated', 'Example Org', 'rein.public@example.test', true, true);

-- Source snapshot (everything an organizer or attendee could see changing).
insert into t select 'source', jsonb_build_object(
  'conference', to_jsonb(c) - 'updated_at',
  'updated_at', c.updated_at,
  'types', pg_temp.n('session_types', c.id), 'tracks', pg_temp.n('tracks', c.id),
  'venues', pg_temp.n('venues', c.id), 'rooms', pg_temp.n('rooms', c.id),
  'info', pg_temp.n('information_items', c.id), 'days', pg_temp.n('conference_days', c.id),
  'sessions', pg_temp.n('sessions', c.id), 'admins', pg_temp.n('conference_admins', c.id),
  'registrants', pg_temp.n('conference_registrants', c.id))
from public.conferences c where c.id = pg_temp.k('conf:oes2027');

-- -----------------------------------------------------------------------------
-- Creation authority
-- -----------------------------------------------------------------------------
select pg_temp.act_as_anon();
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'anon-2028', '2028-10-03', '2028-10-05', '{}') $$,
  '42501', null, 'guests cannot create conferences');
reset role;
select pg_temp.act_as('att', 'aal2');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'att-2028', '2028-10-03', '2028-10-05', '{}') $$,
  '42501', null, 'ordinary attendees cannot create conferences');
select throws_ok($$ insert into public.conference_creators (organization_id, user_id)
  values (pg_temp.k('org:conferenceapp-dev'), pg_temp.k('test-user:att')) $$,
  '42501', null, 'accounts cannot grant themselves creation authority');
reset role;
select pg_temp.act_as('admin', 'aal2');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'admin-2028', '2028-10-03', '2028-10-05', '{}') $$,
  '42501', null, 'a conference administrator assignment alone does not grant creation authority');
reset role;
select pg_temp.act_as('creator', 'aal1');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'aal1-2028', '2028-10-03', '2028-10-05', '{}') $$,
  '42501', null, 'creation requires MFA (aal2)');
reset role;
select pg_temp.act_as('creator', 'aal2');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'iso-2028', '2028-10-03', '2028-10-05', '{}', pg_temp.k('conf:isolation-test-2027')) $$,
  '42501', null, 'a conference outside the creator''s assignments cannot be used as the source');
select is((select count(*)::int from public.conference_creators), 1, 'accounts read only their own creation authority');
select throws_ok($$ select 1 from public.conference_creation_requests $$, '42501', null, 'creation request records are not readable');
reset role;
select pg_temp.act_as('outsider', 'aal2');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'outsider-2028', '2028-10-03', '2028-10-05', '{}') $$,
  '42501', null, 'creation authority in another organization does not apply');

-- -----------------------------------------------------------------------------
-- Validation
-- -----------------------------------------------------------------------------
reset role;
select pg_temp.act_as('creator', 'aal2');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'Bad Slug', '2028-10-03', '2028-10-05', '{}') $$,
  '22023', null, 'the web address is validated');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'oes2027', '2028-10-03', '2028-10-05', '{}') $$,
  '23505', null, 'an existing web address is rejected');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'dates-2028', '2028-10-05', '2028-10-03', '{}') $$,
  '22023', null, 'the end date cannot precede the start date');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'dates-2028', null, null, '{}') $$,
  '22023', null, 'dates are required (never inferred)');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'dates-2028', '2028-10-01', '2028-10-20', '{}') $$,
  '22023', null, 'conference length is limited');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'tz-2028', '2028-10-03', '2028-10-05', '{}', null, 'Mars/Base') $$,
  '22023', null, 'the time zone is validated');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'rooms-2028', '2028-10-03', '2028-10-05', '{"rooms": true}') $$,
  '22023', null, 'rooms cannot be copied without venues');

-- -----------------------------------------------------------------------------
-- Successful creation with all optional configuration
-- -----------------------------------------------------------------------------
insert into t values ('key1', to_jsonb(gen_random_uuid()));
insert into t select 'result1', pg_temp.create_next((pg_temp.v('key1') #>> '{}')::uuid, 'fictional-2028', '2028-10-03', '2028-10-05',
  '{"venues": true, "rooms": true, "information": true}');
select is(pg_temp.v('result1') ->> 'slug', 'fictional-2028', 'the new conference is created');
select is((pg_temp.v('result1') ->> 'replayed')::boolean, false, 'a first request is not a replay');
reset role;
insert into t values ('new', to_jsonb(pg_temp.slug_conf('fictional-2028')));
create function pg_temp.new_id() returns uuid language sql as $$ select (pg_temp.v('new') #>> '{}')::uuid $$;

select is((select status from public.conferences where id = pg_temp.new_id()), 'draft', 'new conferences start in draft');
select is((select organization_id from public.conferences where id = pg_temp.new_id()), pg_temp.k('org:conferenceapp-dev'),
  'the organization comes from the source conference');
select ok((select directory_open and registration_url is null and evaluation_url is null and logo_asset_id is null
             and logo_url is null and registration_links = '[]'::jsonb and welcome_message is null and contact_email is null
           from public.conferences where id = pg_temp.new_id()),
  'registration links, evaluation links, logo and general settings are not copied');
select is((select primary_color || secondary_color || accent_color from public.conferences where id = pg_temp.new_id()),
  (select primary_color || secondary_color || accent_color from public.conferences where id = pg_temp.k('conf:oes2027')),
  'brand colors are copied by default');
select results_eq($$ select date::text, day_number, status from public.conference_days where conference_id = pg_temp.new_id() order by day_number $$,
  $$ values ('2028-10-03', 1, 'draft'), ('2028-10-04', 2, 'draft'), ('2028-10-05', 3, 'draft') $$,
  'days are generated from the new dates only, as drafts');
select is(pg_temp.v('result1') -> 'counts', jsonb_build_object(
    'days', 3, 'session_types', (pg_temp.v('source') -> 'types')::int, 'tracks', (pg_temp.v('source') -> 'tracks')::int,
    'venues', (pg_temp.v('source') -> 'venues')::int, 'rooms', (pg_temp.v('source') -> 'rooms')::int,
    'information_items', (pg_temp.v('source') -> 'info')::int),
  'the result reports copied record counts');
select results_eq($$ select name, status from public.session_types where conference_id = pg_temp.new_id() order by display_order, name $$,
  $$ select name, status from public.session_types where conference_id = pg_temp.k('conf:oes2027') order by display_order, name $$,
  'session types are copied');
select results_eq($$ select name from public.tracks where conference_id = pg_temp.new_id() order by display_order, name $$,
  $$ select name from public.tracks where conference_id = pg_temp.k('conf:oes2027') order by display_order, name $$,
  'tracks are copied');
select is_empty($$
  select id from public.session_types where conference_id = pg_temp.new_id()
  intersect select id from public.session_types where conference_id = pg_temp.k('conf:oes2027')
  union all
  select id from public.venues where conference_id = pg_temp.new_id()
  intersect select id from public.venues where conference_id = pg_temp.k('conf:oes2027') $$,
  'copied records receive new identifiers');
select results_eq($$
  select v.name, r.name from public.rooms r join public.venues v on v.id = r.venue_id
  where r.conference_id = pg_temp.new_id() order by 1, 2 $$,
  $$ select v.name, r.name from public.rooms r join public.venues v on v.id = r.venue_id
  where r.conference_id = pg_temp.k('conf:oes2027') order by 1, 2 $$,
  'rooms are remapped to the copied venues');
select is_empty($$ select 1 from public.rooms r join public.venues v on v.id = r.venue_id
  where r.conference_id = pg_temp.new_id() and v.conference_id <> pg_temp.new_id() $$,
  'no copied room points at the source conference');
select is((select count(*)::int from public.information_items where conference_id = pg_temp.new_id() and status <> 'draft'), 0,
  'general information is copied as drafts');
select is(pg_temp.n('sessions', pg_temp.new_id()) + pg_temp.n('speakers', pg_temp.new_id()) + pg_temp.n('session_speakers', pg_temp.new_id())
  + pg_temp.n('announcements', pg_temp.new_id()) + pg_temp.n('resources', pg_temp.new_id()) + pg_temp.n('sponsors', pg_temp.new_id())
  + pg_temp.n('conference_assets', pg_temp.new_id()), 0,
  'no sessions, speakers, assignments, announcements, resources, sponsors or files are copied');
select is(pg_temp.n('conference_registrants', pg_temp.new_id()) + pg_temp.n('conference_memberships', pg_temp.new_id())
  + pg_temp.n('registration_sources', pg_temp.new_id()) + pg_temp.n('registration_import_batches', pg_temp.new_id())
  + pg_temp.n('registration_source_observations', pg_temp.new_id()), 0,
  'no registrations, memberships, sources, import history or observations are copied');
select is(pg_temp.n('attendee_profiles', pg_temp.new_id()) + pg_temp.n('attendee_directory', pg_temp.new_id())
  + pg_temp.n('agenda_entries', pg_temp.new_id()), 0,
  'no attendee profiles, directory records or agendas are copied');
select results_eq($$ select user_id from public.conference_admins where conference_id = pg_temp.new_id() $$,
  array[pg_temp.k('test-user:creator')],
  'only the creator is assigned as administrator; other assignments are not copied');
select is((select count(*)::int from public.audit_log where conference_id = pg_temp.new_id() and action not in (
    'conference.created', 'conference.created_from_source', 'admin.assigned')
    and action not like '%.created'), 0,
  'the new conference has no copied audit history');
select isnt_empty($$ select 1 from public.audit_log where conference_id = pg_temp.new_id() and action = 'conference.created_from_source'
  and actor_user_id = pg_temp.k('test-user:creator') $$, 'creation is audited with the creator');
select is((select jsonb_build_object(
    'conference', to_jsonb(c) - 'updated_at', 'updated_at', c.updated_at,
    'types', pg_temp.n('session_types', c.id), 'tracks', pg_temp.n('tracks', c.id),
    'venues', pg_temp.n('venues', c.id), 'rooms', pg_temp.n('rooms', c.id),
    'info', pg_temp.n('information_items', c.id), 'days', pg_temp.n('conference_days', c.id),
    'sessions', pg_temp.n('sessions', c.id), 'admins', pg_temp.n('conference_admins', c.id),
    'registrants', pg_temp.n('conference_registrants', c.id))
  from public.conferences c where c.id = pg_temp.k('conf:oes2027')), pg_temp.v('source'),
  'the source conference is unchanged');
select is((select count(*)::int from public.conference_creators where user_id = pg_temp.k('test-user:creator')), 1,
  'creation does not expand creation authority');

-- Visibility of the new draft.
select pg_temp.act_as('creator', 'aal2');
select isnt_empty($$ select 1 from public.conferences where slug = 'fictional-2028' $$, 'the creator can open the new draft');
reset role;
select pg_temp.act_as('admin', 'aal2');
select is_empty($$ select 1 from public.conferences where slug = 'fictional-2028' $$,
  'other administrators of the source conference do not gain access');
reset role;
select pg_temp.act_as_anon();
select is_empty($$ select 1 from public.conferences where slug = 'fictional-2028' $$, 'visitors cannot see the draft');
select is_empty($$ select 1 from public.session_types where conference_id = pg_temp.new_id()
  union all select 1 from public.conference_days where conference_id = pg_temp.new_id() $$,
  'visitors cannot read the draft configuration');

-- Existing accounts need a separate registration.
reset role;
select pg_temp.act_as('att');
select is(public.verify_conference_membership(pg_temp.new_id()), 'unavailable', 'an existing attendee has no access to the draft');
reset role;
update public.conferences set status = 'published' where id = pg_temp.new_id();
select pg_temp.act_as('att');
select is(public.verify_conference_membership(pg_temp.new_id()), 'not_matched',
  'an existing account gains no eligibility in the new conference without registration');
reset role;
update public.conferences set status = 'draft' where id = pg_temp.new_id();

-- Retries and concurrency.
select pg_temp.act_as('creator', 'aal2');
select is((pg_temp.create_next((pg_temp.v('key1') #>> '{}')::uuid, 'fictional-2028', '2028-10-03', '2028-10-05',
  '{"venues": true, "rooms": true, "information": true}') ->> 'conference_id')::uuid, pg_temp.new_id(),
  'retrying the same request returns the original conference');
select is((pg_temp.create_next((pg_temp.v('key1') #>> '{}')::uuid, 'fictional-2028', '2028-10-03', '2028-10-05',
  '{"venues": true, "rooms": true, "information": true}') ->> 'replayed')::boolean, true, 'a retry is reported as a replay');
select throws_ok($$ select pg_temp.create_next((pg_temp.v('key1') #>> '{}')::uuid, 'fictional-2029', '2029-10-03', '2029-10-05', '{}') $$,
  '22023', null, 'a reused request key with different details is rejected');
select throws_ok($$ select pg_temp.create_next(gen_random_uuid(), 'fictional-2028', '2028-10-03', '2028-10-05', '{}') $$,
  '23505', null, 'a second request for the same web address is rejected (no duplicate conference)');
reset role;
select is((select count(*)::int from public.conferences where slug = 'fictional-2028'), 1, 'exactly one conference was created');
select pg_temp.act_as('outsider', 'aal2');
select throws_ok($$ select pg_temp.create_next((pg_temp.v('key1') #>> '{}')::uuid, 'fictional-2028', '2028-10-03', '2028-10-05',
  '{"venues": true, "rooms": true, "information": true}') $$, '42501', null, 'another account cannot replay a request');

-- Minimal configuration.
reset role;
select pg_temp.act_as('creator', 'aal2');
insert into t select 'result2', pg_temp.create_next(gen_random_uuid(), 'blank-2029', '2029-09-30', '2029-09-30',
  '{"brand_colors": false, "session_types": false, "tracks": false}');
reset role;
select ok((select primary_color is null and accent_color is null from public.conferences where slug = 'blank-2029')
  and pg_temp.n('session_types', pg_temp.slug_conf('blank-2029')) = 0 and pg_temp.n('tracks', pg_temp.slug_conf('blank-2029')) = 0
  and pg_temp.n('venues', pg_temp.slug_conf('blank-2029')) = 0 and pg_temp.n('conference_days', pg_temp.slug_conf('blank-2029')) = 1,
  'organizers can start without copied configuration');
select is((select time_zone from public.conferences where slug = 'blank-2029'), 'America/Los_Angeles', 'the selected time zone is stored');

-- Atomicity: a failure while copying leaves nothing behind.
create function pg_temp.fail_copy() returns trigger language plpgsql as
  $$ begin raise exception 'simulated failure'; end $$;
create trigger zz_fail_copy before insert on public.information_items
  for each row when (new.conference_id <> pg_temp.k('conf:oes2027')) execute function pg_temp.fail_copy();
select pg_temp.act_as('creator', 'aal2');
insert into t values ('key3', to_jsonb(gen_random_uuid()));
select throws_ok($$ select pg_temp.create_next((pg_temp.v('key3') #>> '{}')::uuid, 'atomic-2030', '2030-10-01', '2030-10-02',
  '{"venues": true, "rooms": true, "information": true}') $$, 'P0001', 'simulated failure', 'a failure during copying aborts the operation');
reset role;
drop trigger zz_fail_copy on public.information_items;
select is((select count(*)::int from public.conferences where slug = 'atomic-2030')
  + (select count(*)::int from public.conference_creation_requests where idempotency_key = (pg_temp.v('key3') #>> '{}')::uuid), 0,
  'no partial conference or request record remains');
select pg_temp.act_as('creator', 'aal2');
select is(pg_temp.create_next((pg_temp.v('key3') #>> '{}')::uuid, 'atomic-2030', '2030-10-01', '2030-10-02',
  '{"venues": true, "rooms": true, "information": true}') ->> 'slug', 'atomic-2030', 'the same request succeeds when retried');

-- -----------------------------------------------------------------------------
-- Directory availability
-- -----------------------------------------------------------------------------
reset role;
insert into t select 'listing', to_jsonb(attendee_profile_id) from public.attendee_directory where user_id = pg_temp.k('test-user:att2');
select pg_temp.act_as('att');
select isnt_empty($$ select 1 from public.attendee_directory where conference_id = pg_temp.k('conf:oes2027') and last_name = 'Attendee' $$,
  'the directory is open by default');
select is((select count(*)::int from public.conferences where id = pg_temp.k('conf:oes2027') and directory_open), 1,
  'attendees can see whether the directory is open');
update public.conferences set directory_open = false where id = pg_temp.k('conf:oes2027');
reset role;
select ok((select directory_open from public.conferences where id = pg_temp.k('conf:oes2027')), 'attendees cannot close the directory');
select pg_temp.act_as('admin', 'aal1');
update public.conferences set directory_open = false where id = pg_temp.k('conf:oes2027');
reset role;
select ok((select directory_open from public.conferences where id = pg_temp.k('conf:oes2027')), 'administrators without MFA cannot close the directory');
select pg_temp.act_as('admin2', 'aal2');
update public.conferences set directory_open = false where id = pg_temp.k('conf:oes2027');
reset role;
select ok((select directory_open from public.conferences where id = pg_temp.k('conf:oes2027')),
  'administrators of another conference cannot close the directory');
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$ update public.conferences set directory_open = false where id = pg_temp.k('conf:oes2027') $$,
  'an administrator closes the directory');
reset role;
select ok((select status = 'published' and not directory_open from public.conferences where id = pg_temp.k('conf:oes2027')),
  'closing the directory does not unpublish the conference');
select pg_temp.act_as('att');
select is_empty($$ select 1 from public.attendee_directory where conference_id = pg_temp.k('conf:oes2027') $$,
  'directory listings are unavailable while closed');
select is_empty($$ select 1 from public.attendee_directory where attendee_profile_id = (pg_temp.v('listing') #>> '{}')::uuid $$,
  'direct attendee details are unavailable while closed');
select isnt_empty($$ select 1 from public.sessions where conference_id = pg_temp.k('conf:oes2027') $$,
  'published content remains available while the directory is closed');
select lives_ok($$ insert into public.agenda_entries (conference_id, user_id, session_id)
  values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-resilient')) $$,
  'personal agendas keep working while the directory is closed');
reset role;
select pg_temp.act_as('iso');
select isnt_empty($$ select 1 from public.attendee_directory where conference_id = pg_temp.k('conf:isolation-test-2027') $$,
  'closing one conference''s directory does not affect another conference');
reset role;
select pg_temp.act_as('att2');
select ok((select directory_opt_in from public.attendee_profiles where user_id = pg_temp.k('test-user:att2')),
  'closing the directory keeps individual consent');
reset role;
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$ update public.conferences set directory_open = true where id = pg_temp.k('conf:oes2027') $$,
  'an administrator explicitly reopens the directory');
reset role;
select pg_temp.act_as('att');
select results_eq($$ select last_name from public.attendee_directory where conference_id = pg_temp.k('conf:oes2027')
    and attendee_profile_id = (pg_temp.v('listing') #>> '{}')::uuid $$,
  array['Attendee'::text], 'reopening shows attendees who still consent');
reset role;
select ok((select show_public_email = false from public.attendee_profiles where user_id = pg_temp.k('test-user:att2')),
  'reopening does not turn on email sharing');
select isnt_empty($$ select 1 from public.audit_log where conference_id = pg_temp.k('conf:oes2027') and action = 'conference.directory_closed' $$,
  'closing is audited');
select isnt_empty($$ select 1 from public.audit_log where conference_id = pg_temp.k('conf:oes2027') and action = 'conference.directory_opened' $$,
  'reopening is audited');

-- Owner cleanup while the directory is closed.
update public.conferences set directory_open = false where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as('att2');
select lives_ok($$ select public.withdraw_directory_consent(pg_temp.k('conf:oes2027')) $$,
  'owners can withdraw directory consent while the directory is closed');
select ok((select not directory_opt_in from public.attendee_profiles where user_id = pg_temp.k('test-user:att2')), 'consent was withdrawn');
reset role;
update public.conferences set directory_open = true where id = pg_temp.k('conf:oes2027');

-- -----------------------------------------------------------------------------
-- Revocation resets directory participation
-- -----------------------------------------------------------------------------
select ok((select directory_opt_in and show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:rein')),
  'the attendee is listed with a shared email before revocation');
insert into t select 'rein', to_jsonb(updated_at) from public.conference_registrants where id = pg_temp.k('test-registrant:rein');
select pg_temp.act_as('admin', 'aal2');
insert into t select 'rein-revoked', public.admin_set_registrant_access(pg_temp.k('test-registrant:rein'),
  (pg_temp.v('rein') #>> '{}')::timestamptz, 'revoke', 'other');
reset role;
select ok((select not directory_opt_in and not show_public_email and directory_consent_at is null
  from public.attendee_profiles where user_id = pg_temp.k('test-user:rein')),
  'revocation turns off directory participation and email sharing');
select is((select first_name || ' ' || organization from public.attendee_profiles where user_id = pg_temp.k('test-user:rein')),
  'Rein Example Org', 'the private profile details are kept for the owner');
select is_empty($$ select 1 from public.attendee_directory where user_id = pg_temp.k('test-user:rein') $$,
  'the directory record is removed on revocation');
select pg_temp.act_as('admin', 'aal2');
select is(public.admin_set_registrant_access(pg_temp.k('test-registrant:rein'),
  (pg_temp.v('rein-revoked') ->> 'updated_at')::timestamptz, 'reinstate', null) ->> 'registration_status', 'eligible',
  'the registration is reinstated');
reset role;
select ok((select not directory_opt_in and not show_public_email from public.attendee_profiles where user_id = pg_temp.k('test-user:rein')),
  'reinstatement does not restore directory participation');
select pg_temp.act_as('att');
select is_empty($$ select 1 from public.attendee_directory where last_name = 'Stated' $$,
  'the reinstated attendee is not listed without a renewed choice');
reset role;
select pg_temp.act_as('rein');
select lives_ok($$ update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:rein') $$,
  'the reinstated attendee can opt in again explicitly');
reset role;
select pg_temp.act_as('att');
select isnt_empty($$ select 1 from public.attendee_directory where last_name = 'Stated' $$, 'a renewed choice lists the attendee again');
reset role;
update public.conference_memberships set status = 'revoked' where user_id = pg_temp.k('test-user:rein');
select ok((select not directory_opt_in from public.attendee_profiles where user_id = pg_temp.k('test-user:rein')),
  'revoking the membership also resets directory participation');

-- -----------------------------------------------------------------------------
-- Archival: records kept, isolation, owner cleanup remains available
-- -----------------------------------------------------------------------------
update public.attendee_profiles set directory_opt_in = true where user_id = pg_temp.k('test-user:att2');
insert into public.agenda_entries (conference_id, user_id, session_id)
values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att2'), pg_temp.k('oes2027:session:s-d1-resilient'));
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$ update public.conferences set status = 'archived' where id = pg_temp.k('conf:oes2027') $$,
  'an administrator archives the conference');
select isnt_empty($$ select 1 from public.conferences where id = pg_temp.k('conf:oes2027') $$,
  'administrators keep access to the archived conference');
reset role;
select is(pg_temp.n('sessions', pg_temp.k('conf:oes2027')), (pg_temp.v('source') -> 'sessions')::int, 'archiving deletes no records');
select pg_temp.act_as('iso');
select isnt_empty($$ select 1 from public.attendee_directory where conference_id = pg_temp.k('conf:isolation-test-2027') $$,
  'archiving one conference does not affect another');
reset role;
select pg_temp.act_as('att2');
select is_empty($$ select 1 from public.attendee_directory $$, 'the archived conference''s directory is closed to its attendees');
select results_eq($$ select conference_status, has_profile, directory_listed, agenda_count from public.my_conference_data()
    where conference_id = pg_temp.k('conf:oes2027') $$,
  $$ values ('archived'::text, true, true, 1) $$, 'owners still see their own data for an archived conference');
select lives_ok($$ select public.withdraw_directory_consent(pg_temp.k('conf:oes2027')) $$, 'owners withdraw consent after archival');
select lives_ok($$ delete from public.agenda_entries where conference_id = pg_temp.k('conf:oes2027') $$, 'owners clear their agenda after archival');
select lives_ok($$ delete from public.attendee_profiles where conference_id = pg_temp.k('conf:oes2027') $$, 'owners delete their profile after archival');
reset role;
select ok(not exists (select 1 from public.attendee_profiles where user_id = pg_temp.k('test-user:att2') and conference_id = pg_temp.k('conf:oes2027'))
  and not exists (select 1 from public.agenda_entries where user_id = pg_temp.k('test-user:att2') and conference_id = pg_temp.k('conf:oes2027')),
  'owner cleanup removed only the owner''s data');
select ok(exists (select 1 from public.attendee_profiles where user_id = pg_temp.k('test-user:rein')), 'other owners'' data is untouched');
select pg_temp.act_as('att');
select is_empty($$ select 1 from public.my_conference_data() where has_profile and conference_id = pg_temp.k('conf:isolation-test-2027') $$,
  'my_conference_data lists only the caller''s own data');
reset role;
select pg_temp.act_as_anon();
select throws_ok($$ select * from public.my_conference_data() $$, '42501', null, 'guests cannot list owner data');

select * from finish();
rollback;
