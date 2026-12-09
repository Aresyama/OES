-- Phase 010: conference administration of content. Atomic session saves,
-- stable identifiers, agenda preservation, dependency and publication guards,
-- announcements, registration links, draft and archived administration, audit.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

-- Test data: the attendee saves a published session before the admin edits it.
select pg_temp.act_as('att');
select lives_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-resilient')) $$,
  'an attendee saves a published session');
select throws_ok(
  $$ select public.admin_save_session(pg_temp.k('conf:oes2027'), null, null, '{"title":"x"}'::jsonb, '[]'::jsonb) $$,
  '42501', null, 'an attendee cannot save sessions');

-- Administrator without MFA.
reset role;
select pg_temp.act_as('admin', 'aal1');
select throws_ok(
  $$ select public.admin_save_session(pg_temp.k('conf:oes2027'), null, null, '{"title":"x"}'::jsonb, '[]'::jsonb) $$,
  '42501', null, 'an administrator without MFA cannot save sessions');

-- Administrator with MFA.
reset role;
select pg_temp.act_as('admin', 'aal2');
create temp table saved (id uuid, updated_at timestamptz) on commit drop;
grant all on saved to public;

select lives_ok($$
  insert into saved
  select id, updated_at from public.admin_save_session(
    pg_temp.k('conf:oes2027'), null, null,
    jsonb_build_object(
      'title', 'Admin Draft Session', 'day_id', pg_temp.k('oes2027:day:d1'), 'type_id', pg_temp.k('oes2027:type:keynote'),
      'room_id', pg_temp.k('oes2027:room:rm-main'),
      'start_at', '2027-10-05T13:00:00-07:00', 'end_at', '2027-10-05T14:00:00-07:00'),
    jsonb_build_array(jsonb_build_object('speaker_id', pg_temp.k('oes2027:speaker:spk-alex-rivera'), 'optional_role', 'Moderator')))
$$, 'an administrator creates a draft session with a speaker in one operation');
select is((select status from public.sessions where id = (select id from saved)), 'draft', 'new sessions default to draft');
select is((select count(*)::int from public.session_speakers where session_id = (select id from saved)), 1, 'the speaker assignment was saved with the session');

select throws_ok($$
  select public.admin_save_session(pg_temp.k('conf:oes2027'), (select id from saved), (select updated_at from saved) - interval '1 second',
    jsonb_build_object('title', 'Stale', 'day_id', pg_temp.k('oes2027:day:d1'), 'type_id', pg_temp.k('oes2027:type:keynote'),
      'start_at', '2027-10-05T13:00:00-07:00', 'end_at', '2027-10-05T14:00:00-07:00'), '[]'::jsonb)
$$, '40001', null, 'a stale edit is rejected (concurrent editing protection)');

select throws_ok($$
  select public.admin_save_session(pg_temp.k('conf:oes2027'), (select id from saved), (select updated_at from saved),
    jsonb_build_object('title', 'Changed title', 'day_id', pg_temp.k('oes2027:day:d1'), 'type_id', pg_temp.k('oes2027:type:keynote'),
      'start_at', '2027-10-05T13:00:00-07:00', 'end_at', '2027-10-05T14:00:00-07:00'),
    jsonb_build_array(jsonb_build_object('speaker_id', gen_random_uuid())))
$$, '23503', null, 'an invalid speaker assignment fails the whole save');
select is((select title from public.sessions where id = (select id from saved)), 'Admin Draft Session',
  'the session is unchanged when its speaker assignments fail (atomic)');
select is((select count(*)::int from public.session_speakers where session_id = (select id from saved)), 1,
  'speaker assignments are unchanged after the failed save');

select throws_ok($$
  select public.admin_save_session(pg_temp.k('conf:oes2027'), (select id from saved), (select updated_at from saved),
    jsonb_build_object('title', 'Wrong day', 'day_id', pg_temp.k('oes2027:day:d2'), 'type_id', pg_temp.k('oes2027:type:keynote'),
      'start_at', '2027-10-05T13:00:00-07:00', 'end_at', '2027-10-05T14:00:00-07:00'), '[]'::jsonb)
$$, '23514', null, 'a session must start on its conference day in the conference time zone');

select throws_ok($$
  select public.admin_save_session(pg_temp.k('conf:isolation-test-2027'), null, null,
    jsonb_build_object('title', 'Cross', 'day_id', pg_temp.k('oes2027:day:d1'), 'type_id', pg_temp.k('oes2027:type:keynote'),
      'start_at', '2027-10-05T13:00:00-07:00', 'end_at', '2027-10-05T14:00:00-07:00'), '[]'::jsonb)
$$, '42501', null, 'an administrator cannot save sessions of another conference');

-- Draft sessions that were never published and are in no agenda can be deleted.
select lives_ok($$ delete from public.sessions where id = (select id from saved) $$, 'an unpublished, unsaved draft session can be deleted');

-- Rescheduling a published session keeps its identifier and every agenda entry.
select lives_ok($$
  select public.admin_save_session(pg_temp.k('conf:oes2027'), s.id, s.updated_at,
    to_jsonb(s) || jsonb_build_object('start_at', '2027-10-05T15:00:00-07:00', 'end_at', '2027-10-05T16:00:00-07:00'),
    coalesce((select jsonb_agg(jsonb_build_object('speaker_id', ss.speaker_id) order by ss.display_order)
              from public.session_speakers ss where ss.session_id = s.id), '[]'::jsonb))
  from public.sessions s where s.id = pg_temp.k('oes2027:session:s-d1-resilient')
$$, 'an administrator moves a published session to a new time');
select is((select schedule_status from public.sessions where id = pg_temp.k('oes2027:session:s-d1-resilient')), 'rescheduled',
  'a time change to a published session marks it Rescheduled');
select lives_ok(
  $$ update public.sessions set room_id = pg_temp.k('oes2027:room:rm-redwood') where id = pg_temp.k('oes2027:session:s-d1-keynote') $$,
  'an administrator moves a published session to another room');
select is((select schedule_status from public.sessions where id = pg_temp.k('oes2027:session:s-d1-keynote')), 'rescheduled',
  'a room change to a published session marks it Rescheduled');
select lives_ok(
  $$ update public.sessions set schedule_status = 'canceled' where id = pg_temp.k('oes2027:session:s-d1-resilient') $$,
  'an administrator cancels a published session');
select throws_ok($$ delete from public.sessions where id = pg_temp.k('oes2027:session:s-d1-resilient') $$,
  '23503', null, 'a previously published session cannot be deleted');
select throws_ok($$ update public.sessions set id = gen_random_uuid() where id = pg_temp.k('oes2027:session:s-d1-keynote') $$,
  '42501', null, 'session identifiers cannot be changed');
select lives_ok(
  $$ update public.sessions set schedule_status = 'scheduled' where id = pg_temp.k('oes2027:session:s-d1-resilient') $$,
  'restoring a canceled session is an explicit action');

reset role;
select is((select count(*)::int from public.agenda_entries
           where session_id = pg_temp.k('oes2027:session:s-d1-resilient') and user_id = pg_temp.k('test-user:att')), 1,
  'the attendee''s saved agenda entry survives rescheduling and cancellation');
select pg_temp.act_as('admin', 'aal2');
select is_empty($$ select 1 from public.agenda_entries $$, 'administrators cannot read personal agendas');
select is_empty($$ select 1 from public.attendee_profiles $$, 'administrators cannot read private attendee profiles');

-- Dependency and publication guards.
select throws_ok($$ delete from public.tracks where id = pg_temp.k('oes2027:track:trk-econ') $$,
  '23503', null, 'a track used by sessions cannot be deleted');
select throws_ok($$ delete from public.rooms where id = pg_temp.k('oes2027:room:rm-main') $$,
  '23503', null, 'a room used by sessions cannot be deleted');
select throws_ok($$ delete from public.speakers where id = pg_temp.k('oes2027:speaker:spk-alex-rivera') $$,
  '23503', null, 'an assigned speaker cannot be deleted');
select throws_ok($$ delete from public.conference_days where id = pg_temp.k('oes2027:day:d1') $$,
  '23503', null, 'a day with sessions cannot be deleted');
select throws_ok($$ update public.tracks set status = 'draft' where id = pg_temp.k('oes2027:track:trk-econ') $$,
  '23514', null, 'a track used by published sessions cannot be unpublished');
select throws_ok($$ update public.venues set status = 'draft' where id = (select venue_id from public.rooms where id = pg_temp.k('oes2027:room:rm-main')) $$,
  '23514', null, 'a venue used by published sessions cannot be unpublished');
select lives_ok($$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:oes2027'), 'Unused Admin Track') $$,
  'an administrator adds a track (draft by default)');
select throws_ok($$ update public.tracks set conference_id = pg_temp.k('conf:isolation-test-2027') where name = 'Unused Admin Track' $$,
  '23514', null, 'content cannot be moved to another conference');
select lives_ok($$ delete from public.tracks where name = 'Unused Admin Track' $$, 'an unused track can be deleted');
select throws_ok($$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:oes2027'), '  economic development ') $$,
  '23505', null, 'duplicate track names are rejected');

-- Announcements.
select lives_ok($$
  insert into public.announcements (id, conference_id, title, message, priority, status)
  values (pg_temp.k('test:ann:now'), pg_temp.k('conf:oes2027'), 'Publish now', 'Body', 'information', 'published') $$,
  'publishing an announcement without a time uses the database clock');
select ok((select published_at between now() - interval '1 minute' and now() + interval '1 minute'
           from public.announcements where id = pg_temp.k('test:ann:now')), 'the publication time was set by the database');
select throws_ok($$
  insert into public.announcements (conference_id, title, message, priority, status)
  values (pg_temp.k('conf:oes2027'), 'Urgent', 'Body', 'urgent', 'published') $$,
  '23514', null, 'a published urgent announcement requires an expiration');
select lives_ok($$
  insert into public.announcements (conference_id, title, message, priority, status, expires_at)
  values (pg_temp.k('conf:oes2027'), 'Urgent', 'Body', 'urgent', 'published', now() + interval '2 hours') $$,
  'an urgent announcement with an expiration can be published');
select lives_ok($$ update public.announcements set expires_at = now() + interval '1 second' where id = pg_temp.k('test:ann:now') $$,
  'an administrator expires an announcement');

-- Conference settings.
select lives_ok($$ update public.conferences set registration_links =
  '[{"label":"Main registration","url":"https://example.test/register"}]'::jsonb where slug = 'oes2027' $$,
  'an administrator saves labeled registration links');
select throws_ok($$ update public.conferences set registration_links = '[{"label":"Bad","url":"javascript:alert(1)"}]'::jsonb where slug = 'oes2027' $$,
  '23514', null, 'registration links must be http(s) URLs');
select throws_ok($$ update public.conferences set primary_color = 'red' where slug = 'oes2027' $$,
  '23514', null, 'brand colors must be hex colors');
select throws_ok($$ update public.conferences set time_zone = 'Mars/Olympus' where slug = 'oes2027' $$,
  '22023', null, 'time zones must be valid IANA names');
select throws_ok($$ update public.conferences set time_zone = 'Asia/Tokyo' where slug = 'oes2027' $$,
  '23514', null, 'a time zone change that would move sessions off their days is rejected (no silent shifting)');
select throws_ok($$ update public.conferences set start_date = '2027-10-06' where slug = 'oes2027' $$,
  '23514', null, 'conference dates cannot exclude existing days');

-- Draft and archived conferences can be administered by their own administrators.
reset role;
insert into public.conference_admins (conference_id, user_id) values
  (pg_temp.k('conf:draft-sample-2028'), pg_temp.k('test-user:admin2')),
  (pg_temp.k('conf:archived-sample-2025'), pg_temp.k('test-user:admin2'));
select pg_temp.act_as('admin2', 'aal2');
select isnt_empty($$ select 1 from public.conferences where slug = 'draft-sample-2028' $$, 'an administrator reads their draft conference');
select isnt_empty($$ select 1 from public.conferences where slug = 'archived-sample-2025' $$, 'an administrator reads their archived conference');
select lives_ok($$ update public.conferences set welcome_message = 'Draft welcome' where slug = 'draft-sample-2028' $$,
  'an administrator edits their draft conference');
select lives_ok($$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:archived-sample-2025'), 'Archive Track') $$,
  'an administrator edits their archived conference');
select is_empty($$ select 1 from public.sessions where conference_id = pg_temp.k('conf:oes2027') and status = 'draft' $$,
  'an administrator of other conferences cannot read OES drafts');

-- Audit: content changes are recorded without names or emails.
reset role;
select isnt_empty($$ select 1 from public.audit_log where action = 'session.speaker_assigned' $$, 'speaker assignments are audited');
select isnt_empty($$ select 1 from public.audit_log where action = 'track.created' $$, 'content changes are audited');
select isnt_empty($$ select 1 from public.audit_log where action = 'conference.settings_changed' $$, 'conference settings changes are audited');
select is_empty($$ select 1 from public.audit_log where safe_metadata::text ~* '(Admin Draft Session|example\.test|Moderator)' $$,
  'audit metadata contains no titles, roles or email addresses');

select * from finish();
rollback;
