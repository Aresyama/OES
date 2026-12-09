-- Data integrity: conference isolation, dates, times and uniqueness.
-- Runs as the database owner (RLS bypassed) to prove the constraints themselves hold.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

select throws_ok(
  $$ insert into public.rooms (conference_id, venue_id, name)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('iso:venue:1'), 'Cross Room') $$,
  '23503', null, 'a room cannot reference a venue of another conference');
select throws_ok(
  $$ insert into public.sessions (conference_id, day_id, type_id, title, start_at, end_at)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('iso:day:1'), pg_temp.k('oes2027:type:panel'), 'X',
             '2027-06-01T10:00:00-04:00', '2027-06-01T11:00:00-04:00') $$,
  '23503', null, 'a session cannot reference a day of another conference');
select throws_ok(
  $$ insert into public.sessions (conference_id, day_id, type_id, track_id, title, start_at, end_at)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:panel'),
             pg_temp.k('iso:type:presentation'), 'X', '2027-10-05T10:00:00-07:00', '2027-10-05T11:00:00-07:00') $$,
  '23503', null, 'a session cannot reference a track of another conference');
select throws_ok(
  $$ insert into public.session_speakers (conference_id, session_id, speaker_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:session:s-d1-welcome'), pg_temp.k('iso:speaker:1')) $$,
  '23503', null, 'a session cannot link a speaker of another conference');
select throws_ok(
  $$ insert into public.agenda_entries (conference_id, user_id, session_id)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('iso:session:1')) $$,
  '23503', null, 'an agenda entry cannot reference a session of another conference');
insert into public.conference_registrants (id, conference_id, registration_email)
values (pg_temp.k('test-registrant:unclaimed'), pg_temp.k('conf:oes2027'), 'unclaimed@example.test');
select throws_ok(
  $$ insert into public.conference_memberships (conference_id, user_id, registrant_id, status, verified_at)
     values (pg_temp.k('conf:isolation-test-2027'), pg_temp.k('test-user:none'), pg_temp.k('test-registrant:unclaimed'), 'revoked', null) $$,
  '23503', null, 'a membership cannot claim a registrant of another conference');

select throws_ok(
  $$ insert into public.sessions (conference_id, day_id, type_id, title, start_at, end_at)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:panel'), 'Backwards',
             '2027-10-05T11:00:00-07:00', '2027-10-05T10:00:00-07:00') $$,
  '23514', null, 'a session must end after it starts');
select throws_ok(
  $$ insert into public.sessions (conference_id, day_id, type_id, title, start_at, end_at)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:panel'), 'Wrong day',
             '2027-10-06T10:00:00-07:00', '2027-10-06T11:00:00-07:00') $$,
  '23514', null, 'a session must start on its assigned day');
select lives_ok(
  $$ insert into public.sessions (conference_id, day_id, type_id, title, start_at, end_at)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:panel'), 'Late evening',
             '2027-10-06T05:30:00Z', '2027-10-06T06:30:00Z') $$,
  'day matching uses the conference time zone: 05:30 UTC on Oct 6 is Oct 5 in Arcata');
select throws_ok(
  $$ insert into public.sessions (conference_id, day_id, type_id, title, start_at, end_at)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('oes2027:day:d1'), pg_temp.k('oes2027:type:panel'), 'UTC trap',
             '2027-10-05T03:00:00Z', '2027-10-05T04:00:00Z') $$,
  '23514', null, 'day matching uses the conference time zone: 03:00 UTC on Oct 5 is Oct 4 in Arcata');
select throws_ok(
  $$ insert into public.conference_days (conference_id, date, day_number)
     values (pg_temp.k('conf:oes2027'), '2027-10-09', 4) $$,
  '23514', null, 'a day must fall within the conference dates');
select throws_ok(
  $$ insert into public.conference_days (conference_id, date, day_number)
     values (pg_temp.k('conf:oes2027'), '2027-10-05', 9) $$,
  '23505', null, 'a conference cannot have two entries for the same date');
select throws_ok(
  $$ update public.conferences set end_date = '2027-10-06' where id = pg_temp.k('conf:oes2027') $$,
  '23514', null, 'conference dates cannot shrink past existing days');
select throws_ok(
  $$ update public.conferences set start_date = '2027-10-08' where id = pg_temp.k('conf:oes2027') $$,
  '23514', null, 'a conference cannot end before it starts');
select throws_ok(
  $$ update public.conferences set time_zone = 'Mars/Olympus_Mons' where id = pg_temp.k('conf:oes2027') $$,
  '22023', null, 'the conference time zone must be a valid IANA zone');
select throws_ok(
  $$ update public.conferences set time_zone = 'Asia/Tokyo' where id = pg_temp.k('conf:oes2027') $$,
  '23514', null, 'a time zone change that moves sessions off their days is rejected');

select throws_ok(
  $$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:oes2027'), '  economic development ') $$,
  '23505', null, 'track names are unique per conference, ignoring case and spacing');
select lives_ok(
  $$ insert into public.tracks (conference_id, name) values (pg_temp.k('conf:isolation-test-2027'), 'Economic Development') $$,
  'the same track name is allowed in another conference');
select throws_ok(
  $$ insert into public.conference_registrants (conference_id, registration_email)
     values (pg_temp.k('conf:oes2027'), '  TEST-ATT@example.TEST ') $$,
  '23505', null, 'registrant emails are unique per conference after trimming and lower-casing');
select throws_ok(
  $$ insert into public.conference_registrants (conference_id, registration_email)
     values (pg_temp.k('conf:oes2027'), 'not-an-email') $$,
  '23514', null, 'registrant emails must be well formed');
select throws_ok(
  $$ insert into public.conference_memberships (conference_id, user_id, registrant_id, status, verified_at)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:none'), pg_temp.k('test-registrant:att'), 'active', now()) $$,
  '23505', null, 'a registration record can be claimed by only one account');
select throws_ok(
  $$ update public.conference_memberships set verified_at = null where user_id = pg_temp.k('test-user:att') $$,
  '23514', null, 'an active membership requires verification');
select throws_ok(
  $$ update public.conference_memberships set status = 'active' where user_id = pg_temp.k('test-user:rev') $$,
  '23514', null, 'a membership cannot be active while its registrant is revoked');
select throws_ok(
  $$ insert into public.attendee_profiles (conference_id, user_id, first_name, last_name)
     values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att2'), 'Second', 'Profile') $$,
  '23505', null, 'one attendee profile per user per conference');
insert into public.tracks (id, conference_id, name, status)
  values (pg_temp.k('test:track:draft'), pg_temp.k('conf:oes2027'), 'Draft Test Track', 'draft');
update public.sessions set track_id = pg_temp.k('test:track:draft') where id = pg_temp.k('oes2027:session:draft-fixture');
select throws_ok(
  $$ update public.sessions set status = 'published' where id = pg_temp.k('oes2027:session:draft-fixture') $$,
  '23514', null, 'a session cannot be published while it references unpublished records');
select throws_ok(
  $$ update public.announcements set published_at = null where id = pg_temp.k('oes2027:announcement:ann-welcome') $$,
  '23514', null, 'a published announcement needs a publication time');

select * from finish();
rollback;
