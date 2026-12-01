-- =============================================================================
-- Migration 6: Integrity constraints, supporting triggers and indexes
--
-- Trigger functions that must see rows regardless of the caller's RLS
-- (validation, directory projection, audit) are SECURITY DEFINER with an empty
-- search_path and schema-qualified references. Trigger functions are not
-- callable through the Data API (private schema, EXECUTE revoked).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Conference scope is immutable after creation (prevents moving rows between
-- conferences).
-- -----------------------------------------------------------------------------
create function private.prevent_conference_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.conference_id is distinct from old.conference_id then
    raise exception 'conference_id cannot be changed on %', tg_table_name
      using errcode = '23514';
  end if;
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'conference_days', 'session_types', 'tracks', 'venues', 'rooms', 'speakers', 'sessions',
    'session_speakers', 'announcements', 'resources', 'sponsors', 'information_items',
    'conference_registrants', 'conference_memberships', 'attendee_profiles'
  ] loop
    execute format(
      'create trigger %I before update of conference_id on public.%I for each row execute function private.prevent_conference_change()',
      t || '_prevent_conference_change', t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Conference validation: IANA time zone, publication timestamp, and
-- consistency of existing days and sessions when dates or time zone change.
-- -----------------------------------------------------------------------------
create function private.validate_conference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.time_zone) then
    raise exception 'Invalid IANA time zone: %', new.time_zone using errcode = '22023';
  end if;

  if new.status = 'published' and new.published_at is null then
    new.published_at := pg_catalog.now();
  end if;

  if tg_op = 'UPDATE' then
    if new.start_date is not null and exists (
      select 1 from public.conference_days d
      where d.conference_id = new.id and (d.date < new.start_date or d.date > new.end_date)
    ) then
      raise exception 'Conference days fall outside the new conference dates' using errcode = '23514';
    end if;

    if new.time_zone is distinct from old.time_zone and exists (
      select 1 from public.sessions s
      join public.conference_days d on d.id = s.day_id
      where s.conference_id = new.id
        and (s.start_at at time zone new.time_zone)::date <> d.date
    ) then
      raise exception 'Existing sessions would no longer start on their assigned days in time zone %', new.time_zone
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger conferences_validate
  before insert or update on public.conferences
  for each row execute function private.validate_conference();

-- -----------------------------------------------------------------------------
-- Conference days must fall within confirmed conference dates.
-- -----------------------------------------------------------------------------
create function private.validate_conference_day()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start date;
  v_end date;
  v_time_zone text;
begin
  select c.start_date, c.end_date, c.time_zone into v_start, v_end, v_time_zone
  from public.conferences c where c.id = new.conference_id;

  if v_start is not null and (new.date < v_start or new.date > v_end) then
    raise exception 'Day % is outside the conference dates (% to %)', new.date, v_start, v_end
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' and new.date is distinct from old.date and exists (
    select 1 from public.sessions s
    where s.day_id = new.id and (s.start_at at time zone v_time_zone)::date <> new.date
  ) then
    raise exception 'Sessions assigned to this day would no longer start on it' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger conference_days_validate
  before insert or update on public.conference_days
  for each row execute function private.validate_conference_day();

-- -----------------------------------------------------------------------------
-- Sessions: start date must match the assigned day in the conference time
-- zone; a published session may only reference published day, type, track,
-- room and venue (prevents publishing references to draft records).
-- -----------------------------------------------------------------------------
create function private.validate_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day_date date;
  v_day_status text;
  v_time_zone text;
begin
  select d.date, d.status, c.time_zone into v_day_date, v_day_status, v_time_zone
  from public.conference_days d
  join public.conferences c on c.id = d.conference_id
  where d.id = new.day_id and d.conference_id = new.conference_id;

  if (new.start_at at time zone v_time_zone)::date <> v_day_date then
    raise exception 'Session start (%) is not on its conference day (%) in time zone %',
      new.start_at, v_day_date, v_time_zone using errcode = '23514';
  end if;

  if new.status = 'published' then
    if v_day_status <> 'published'
      or not exists (select 1 from public.session_types t where t.id = new.type_id and t.status = 'published')
      or (new.track_id is not null and not exists (
            select 1 from public.tracks t where t.id = new.track_id and t.status = 'published'))
      or (new.room_id is not null and not exists (
            select 1 from public.rooms r
            join public.venues v on v.id = r.venue_id
            where r.id = new.room_id and r.status = 'published' and v.status = 'published'))
    then
      raise exception 'A published session cannot reference unpublished days, types, tracks, rooms or venues'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger sessions_validate
  before insert or update on public.sessions
  for each row execute function private.validate_session();

-- -----------------------------------------------------------------------------
-- Memberships: activation requires an eligible registration record.
-- -----------------------------------------------------------------------------
create function private.validate_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'active' and not exists (
    select 1 from public.conference_registrants r
    where r.id = new.registrant_id
      and r.conference_id = new.conference_id
      and r.registration_status = 'eligible'
  ) then
    raise exception 'An active membership requires an eligible registration record' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger conference_memberships_validate
  before insert or update on public.conference_memberships
  for each row execute function private.validate_membership();

-- -----------------------------------------------------------------------------
-- Attendee profiles: consent timestamp and directory projection
-- -----------------------------------------------------------------------------
create function private.maintain_directory_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.directory_opt_in then
    if tg_op = 'INSERT' or not old.directory_opt_in then
      new.directory_consent_at := pg_catalog.now();
    else
      new.directory_consent_at := old.directory_consent_at;
    end if;
  else
    new.directory_consent_at := null;
  end if;
  return new;
end;
$$;

create trigger attendee_profiles_directory_consent
  before insert or update on public.attendee_profiles
  for each row execute function private.maintain_directory_consent();

-- Writes the consented projection in the same transaction as the profile
-- change. SECURITY DEFINER because clients have no write access to the
-- directory table.
create function private.sync_attendee_directory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.attendee_directory where attendee_profile_id = old.id;
    return old;
  end if;

  if new.directory_opt_in then
    insert into public.attendee_directory (
      attendee_profile_id, conference_id, user_id, first_name, last_name, organization,
      professional_title, biography, interests, photo_url, website_url, linkedin_url,
      public_email, updated_at
    ) values (
      new.id, new.conference_id, new.user_id, new.first_name, new.last_name, new.organization,
      new.professional_title, new.biography, new.interests, new.photo_url, new.website_url,
      new.linkedin_url,
      case when new.show_public_email then new.public_email else null end,
      pg_catalog.now()
    )
    on conflict (attendee_profile_id) do update set
      first_name = excluded.first_name,
      last_name = excluded.last_name,
      organization = excluded.organization,
      professional_title = excluded.professional_title,
      biography = excluded.biography,
      interests = excluded.interests,
      photo_url = excluded.photo_url,
      website_url = excluded.website_url,
      linkedin_url = excluded.linkedin_url,
      public_email = excluded.public_email,
      updated_at = excluded.updated_at;
  else
    delete from public.attendee_directory where attendee_profile_id = new.id;
  end if;
  return new;
end;
$$;

create trigger attendee_profiles_sync_directory
  after insert or update or delete on public.attendee_profiles
  for each row execute function private.sync_attendee_directory();

-- -----------------------------------------------------------------------------
-- Audit logging (trusted; no emails, tokens or profile contents recorded)
-- -----------------------------------------------------------------------------
create function private.write_audit(
  p_conference_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid,
  p_metadata jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (conference_id, actor_user_id, action, entity_type, entity_id, safe_metadata)
  values (p_conference_id, (select auth.uid()), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
$$;

create function private.audit_conference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.id, 'conference.created', 'conference', new.id,
      pg_catalog.jsonb_build_object('status', new.status));
  elsif new.status is distinct from old.status then
    perform private.write_audit(new.id, 'conference.status_changed', 'conference', new.id,
      pg_catalog.jsonb_build_object('from', old.status, 'to', new.status));
  elsif (new.start_date, new.end_date, new.time_zone) is distinct from (old.start_date, old.end_date, old.time_zone) then
    perform private.write_audit(new.id, 'conference.dates_changed', 'conference', new.id,
      pg_catalog.jsonb_build_object('start_date', new.start_date, 'end_date', new.end_date, 'time_zone', new.time_zone));
  end if;
  return null;
end;
$$;

create function private.audit_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.conference_id, 'session.created', 'session', new.id,
      pg_catalog.jsonb_build_object('status', new.status, 'schedule_status', new.schedule_status));
  elsif tg_op = 'DELETE' then
    perform private.write_audit(old.conference_id, 'session.deleted', 'session', old.id, '{}'::jsonb);
  elsif (new.start_at, new.end_at, new.day_id, new.room_id, new.status, new.schedule_status)
        is distinct from (old.start_at, old.end_at, old.day_id, old.room_id, old.status, old.schedule_status) then
    perform private.write_audit(new.conference_id, 'session.schedule_changed', 'session', new.id,
      pg_catalog.jsonb_build_object(
        'status', new.status, 'schedule_status', new.schedule_status,
        'start_at', new.start_at, 'end_at', new.end_at,
        'time_changed', (new.start_at, new.end_at) is distinct from (old.start_at, old.end_at),
        'location_changed', new.room_id is distinct from old.room_id));
  end if;
  return null;
end;
$$;

create function private.audit_announcement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.write_audit(old.conference_id, 'announcement.deleted', 'announcement', old.id, '{}'::jsonb);
  elsif tg_op = 'INSERT' or (new.status, new.published_at, new.expires_at, new.priority)
        is distinct from (old.status, old.published_at, old.expires_at, old.priority) then
    perform private.write_audit(new.conference_id,
      case when new.status = 'published' then 'announcement.published' else 'announcement.saved_draft' end,
      'announcement', new.id,
      pg_catalog.jsonb_build_object('status', new.status, 'priority', new.priority,
        'published_at', new.published_at, 'expires_at', new.expires_at));
  end if;
  return null;
end;
$$;

create function private.audit_registrant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.conference_id, 'registrant.added', 'conference_registrant', new.id,
      pg_catalog.jsonb_build_object('registration_status', new.registration_status));
  elsif tg_op = 'DELETE' then
    perform private.write_audit(old.conference_id, 'registrant.removed', 'conference_registrant', old.id, '{}'::jsonb);
  elsif new.registration_status is distinct from old.registration_status then
    perform private.write_audit(new.conference_id, 'registrant.eligibility_changed', 'conference_registrant', new.id,
      pg_catalog.jsonb_build_object('from', old.registration_status, 'to', new.registration_status));
  elsif new.normalized_email is distinct from old.normalized_email then
    perform private.write_audit(new.conference_id, 'registrant.email_changed', 'conference_registrant', new.id, '{}'::jsonb);
  end if;
  return null;
end;
$$;

create function private.audit_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.conference_id, 'membership.created', 'conference_membership', new.id,
      pg_catalog.jsonb_build_object('status', new.status));
  elsif tg_op = 'DELETE' then
    perform private.write_audit(old.conference_id, 'membership.deleted', 'conference_membership', old.id, '{}'::jsonb);
  elsif new.status is distinct from old.status then
    perform private.write_audit(new.conference_id, 'membership.status_changed', 'conference_membership', new.id,
      pg_catalog.jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
end;
$$;

create function private.audit_conference_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.conference_id, 'admin.assigned', 'conference_admin', new.user_id, '{}'::jsonb);
  else
    perform private.write_audit(old.conference_id, 'admin.removed', 'conference_admin', old.user_id, '{}'::jsonb);
  end if;
  return null;
end;
$$;

create trigger conferences_audit after insert or update on public.conferences
  for each row execute function private.audit_conference();
create trigger sessions_audit after insert or update or delete on public.sessions
  for each row execute function private.audit_session();
create trigger announcements_audit after insert or update or delete on public.announcements
  for each row execute function private.audit_announcement();
create trigger conference_registrants_audit after insert or update or delete on public.conference_registrants
  for each row execute function private.audit_registrant();
create trigger conference_memberships_audit after insert or update or delete on public.conference_memberships
  for each row execute function private.audit_membership();
create trigger conference_admins_audit after insert or delete on public.conference_admins
  for each row execute function private.audit_conference_admin();

-- No client role may execute trigger or audit functions directly.
revoke all on function private.prevent_conference_change() from public;
revoke all on function private.validate_conference() from public;
revoke all on function private.validate_conference_day() from public;
revoke all on function private.validate_session() from public;
revoke all on function private.validate_membership() from public;
revoke all on function private.maintain_directory_consent() from public;
revoke all on function private.sync_attendee_directory() from public;
revoke all on function private.write_audit(uuid, text, text, uuid, jsonb) from public;
revoke all on function private.audit_conference() from public;
revoke all on function private.audit_session() from public;
revoke all on function private.audit_announcement() from public;
revoke all on function private.audit_registrant() from public;
revoke all on function private.audit_membership() from public;
revoke all on function private.audit_conference_admin() from public;

-- -----------------------------------------------------------------------------
-- Indexes: schedule retrieval, filtering, authorization lookups, foreign keys
-- (unique constraints above already cover slugs, (conference_id, id) pairs,
-- day dates, normalized names, registrant emails and membership lookups)
-- -----------------------------------------------------------------------------
create index rooms_venue_idx on public.rooms (conference_id, venue_id);

create index sessions_schedule_idx on public.sessions (conference_id, start_at);
create index sessions_day_idx on public.sessions (conference_id, day_id, start_at);
create index sessions_type_idx on public.sessions (conference_id, type_id);
create index sessions_track_idx on public.sessions (conference_id, track_id);
create index sessions_room_idx on public.sessions (conference_id, room_id);
create index sessions_status_idx on public.sessions (conference_id, status);

create index session_speakers_session_idx on public.session_speakers (conference_id, session_id);
create index session_speakers_speaker_idx on public.session_speakers (conference_id, speaker_id);

create index announcements_visibility_idx on public.announcements (conference_id, status, published_at desc);
create index resources_conference_idx on public.resources (conference_id, display_order);
create index sponsors_conference_idx on public.sponsors (conference_id, display_order);
create index information_items_conference_idx on public.information_items (conference_id, display_order);

create index conference_memberships_user_idx on public.conference_memberships (user_id);
create index conference_memberships_registrant_idx on public.conference_memberships (conference_id, registrant_id);
create index conference_admins_user_idx on public.conference_admins (user_id);
create index conference_admins_created_by_idx on public.conference_admins (created_by);

create index attendee_profiles_user_idx on public.attendee_profiles (user_id);
create index attendee_directory_listing_idx on public.attendee_directory (conference_id, last_name, first_name);
create index attendee_directory_profile_idx on public.attendee_directory (conference_id, attendee_profile_id);
create index attendee_directory_user_idx on public.attendee_directory (user_id);

create index agenda_entries_session_idx on public.agenda_entries (conference_id, session_id);
create index agenda_entries_user_idx on public.agenda_entries (user_id);

create index audit_log_conference_idx on public.audit_log (conference_id, occurred_at desc);
create index audit_log_actor_idx on public.audit_log (actor_user_id);
