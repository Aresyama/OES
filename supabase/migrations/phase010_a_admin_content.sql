-- =============================================================================
-- Phase 010 (1 of 3): conference administration of content.
--
-- 1. Labeled external registration links (registration_url is kept).
-- 2. Agenda preservation: sessions remember when they were first published;
--    published sessions are never deleted (cancel instead), sessions saved in
--    any agenda are never deleted, and a time or room change to a previously
--    published session marks it Rescheduled. Session identifiers never change.
-- 3. Dependency guards: records used by sessions cannot be deleted, and
--    records used by published sessions cannot be unpublished.
-- 4. Announcements: "publish now" uses the database clock; published urgent
--    notices require an expiration.
-- 5. Atomic session save (session + speaker assignments) with optimistic
--    concurrency: admin_save_session (SECURITY INVOKER, so RLS still applies).
-- 6. Audit coverage for every content table and conference settings.
-- Machine-readable reasons are returned in the error HINT.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Registration links
-- -----------------------------------------------------------------------------
create function private.is_registration_links(value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(value) = 'array'
    and pg_catalog.jsonb_array_length(value) <= 10
    and not exists (
      select 1
      from pg_catalog.jsonb_array_elements(value) as e(item)
      where case
        when pg_catalog.jsonb_typeof(e.item) <> 'object' then true
        else (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(e.item)) <> 2
          or coalesce(pg_catalog.jsonb_typeof(e.item -> 'label'), '') <> 'string'
          or coalesce(pg_catalog.jsonb_typeof(e.item -> 'url'), '') <> 'string'
          or pg_catalog.char_length(pg_catalog.btrim(e.item ->> 'label')) not between 1 and 100
          or not coalesce(private.is_http_url(e.item ->> 'url'), false)
      end
    );
$$;
revoke all on function private.is_registration_links(jsonb) from public;
grant execute on function private.is_registration_links(jsonb) to authenticated, service_role;

alter table public.conferences
  add column registration_links jsonb not null default '[]'::jsonb
  constraint conferences_registration_links_valid check (private.is_registration_links(registration_links));
comment on column public.conferences.registration_links is
  'Additional labeled external registration links: [{"label": text, "url": http(s) URL}], at most 10.';
grant update (registration_links) on table public.conferences to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Sessions: publication history, automatic Rescheduled status
-- -----------------------------------------------------------------------------
-- Existing sessions receive the time of this migration (no data rewrite), so
-- every session that existed before Phase 010 is treated as previously
-- published. New rows are maintained by the trigger below; the default is unused.
alter table public.sessions add column first_published_at timestamptz default now();
comment on column public.sessions.first_published_at is
  'Set by trigger when the session is first published; never cleared. Previously published sessions cannot be deleted.';

-- Session identity, scope and publication history are not client-writable.
revoke update on table public.sessions from authenticated;
grant update (
  day_id, type_id, track_id, room_id, title, short_description, description, start_at, end_at,
  notice, status, schedule_status, featured, display_order
) on table public.sessions to authenticated;

create function private.maintain_session_schedule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.first_published_at := case when new.status = 'published' then pg_catalog.now() end;
    return new;
  end if;

  new.first_published_at := coalesce(
    old.first_published_at,
    case when new.status = 'published' then pg_catalog.now() end);

  -- A time or room change to a session attendees may have seen is a reschedule.
  if old.first_published_at is not null
     and new.schedule_status = 'scheduled'
     and (new.start_at, new.end_at, new.room_id) is distinct from (old.start_at, old.end_at, old.room_id) then
    new.schedule_status := 'rescheduled';
  end if;
  return new;
end;
$$;
revoke all on function private.maintain_session_schedule() from public;

create trigger sessions_maintain_schedule
  before insert or update on public.sessions
  for each row execute function private.maintain_session_schedule();

-- -----------------------------------------------------------------------------
-- 3. Dependency guards
-- -----------------------------------------------------------------------------
create function private.guard_content_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_in_use boolean := false;
begin
  -- Cascades from removing a whole conference (trusted operators only) proceed.
  if not exists (select 1 from public.conferences c where c.id = old.conference_id) then
    return old;
  end if;

  if tg_table_name = 'sessions' then
    if old.first_published_at is not null then
      raise exception 'This session has been published. Cancel it instead of deleting it.'
        using errcode = '23503', hint = 'session_was_published';
    end if;
    if exists (select 1 from public.agenda_entries a where a.session_id = old.id) then
      raise exception 'This session is saved in personal agendas and cannot be deleted.'
        using errcode = '23503', hint = 'session_in_agendas';
    end if;
    return old;
  elsif tg_table_name = 'conference_days' then
    v_in_use := exists (select 1 from public.sessions s where s.day_id = old.id);
  elsif tg_table_name = 'session_types' then
    v_in_use := exists (select 1 from public.sessions s where s.type_id = old.id);
  elsif tg_table_name = 'tracks' then
    v_in_use := exists (select 1 from public.sessions s where s.track_id = old.id);
  elsif tg_table_name = 'rooms' then
    v_in_use := exists (select 1 from public.sessions s where s.room_id = old.id);
  elsif tg_table_name = 'venues' then
    v_in_use := exists (select 1 from public.rooms r where r.venue_id = old.id);
  elsif tg_table_name = 'speakers' then
    v_in_use := exists (select 1 from public.session_speakers ss where ss.speaker_id = old.id);
  end if;

  if v_in_use then
    raise exception 'This item is still used by other records and cannot be deleted.'
      using errcode = '23503', hint = 'in_use';
  end if;
  return old;
end;
$$;
revoke all on function private.guard_content_delete() from public;

create function private.guard_unpublish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used boolean := false;
begin
  if old.status = 'published' and new.status <> 'published' then
    if tg_table_name = 'conference_days' then
      v_used := exists (select 1 from public.sessions s where s.day_id = old.id and s.status = 'published');
    elsif tg_table_name = 'session_types' then
      v_used := exists (select 1 from public.sessions s where s.type_id = old.id and s.status = 'published');
    elsif tg_table_name = 'tracks' then
      v_used := exists (select 1 from public.sessions s where s.track_id = old.id and s.status = 'published');
    elsif tg_table_name = 'rooms' then
      v_used := exists (select 1 from public.sessions s where s.room_id = old.id and s.status = 'published');
    elsif tg_table_name = 'venues' then
      v_used := exists (
        select 1 from public.sessions s join public.rooms r on r.id = s.room_id
        where r.venue_id = old.id and s.status = 'published');
    end if;
    if v_used then
      raise exception 'Published sessions use this item. Unpublish or change those sessions first.'
        using errcode = '23514', hint = 'published_dependents';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_unpublish() from public;

do $$
declare
  t text;
begin
  foreach t in array array['sessions', 'conference_days', 'session_types', 'tracks', 'rooms', 'venues', 'speakers'] loop
    execute format(
      'create trigger %I before delete on public.%I for each row execute function private.guard_content_delete()',
      t || '_guard_delete', t);
  end loop;
  foreach t in array array['conference_days', 'session_types', 'tracks', 'rooms', 'venues'] loop
    execute format(
      'create trigger %I before update of status on public.%I for each row execute function private.guard_unpublish()',
      t || '_guard_unpublish', t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Announcements
-- -----------------------------------------------------------------------------
create function private.maintain_announcement()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.published_at is null
     and (tg_op = 'INSERT' or old.status <> 'published') then
    new.published_at := pg_catalog.now();
  end if;
  return new;
end;
$$;
revoke all on function private.maintain_announcement() from public;

create trigger announcements_maintain
  before insert or update on public.announcements
  for each row execute function private.maintain_announcement();

alter table public.announcements
  add constraint announcements_urgent_requires_expiry
  check (priority <> 'urgent' or status <> 'published' or expires_at is not null);

-- -----------------------------------------------------------------------------
-- 5. Atomic session save
-- -----------------------------------------------------------------------------
create function public.admin_save_session(
  p_conference_id uuid,
  p_session_id uuid,
  p_expected_updated_at timestamptz,
  p_session jsonb,
  p_speakers jsonb
)
returns public.sessions
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_input public.sessions;
  v_current public.sessions;
  v_saved public.sessions;
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required'
      using errcode = '42501';
  end if;
  if pg_catalog.jsonb_typeof(p_session) is distinct from 'object' then
    raise exception 'Session details are required' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_typeof(p_speakers) is distinct from 'array' or pg_catalog.jsonb_array_length(p_speakers) > 50 then
    raise exception 'Speaker assignments must be a list of at most 50 speakers' using errcode = '22023';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_speakers) e(item)
    where pg_catalog.jsonb_typeof(e.item) <> 'object'
       or coalesce(e.item ->> 'speaker_id', '') !~ '^[0-9a-fA-F-]{36}$'
  ) or (
    select pg_catalog.count(*) <> pg_catalog.count(distinct e.item ->> 'speaker_id')
    from pg_catalog.jsonb_array_elements(p_speakers) e(item)
  ) then
    raise exception 'Each speaker can be assigned once' using errcode = '22023';
  end if;

  v_input := pg_catalog.jsonb_populate_record(null::public.sessions, p_session);

  if p_session_id is null then
    insert into public.sessions (
      conference_id, day_id, type_id, track_id, room_id, title, short_description, description,
      start_at, end_at, notice, status, schedule_status, featured, display_order)
    values (
      p_conference_id, v_input.day_id, v_input.type_id, v_input.track_id, v_input.room_id, v_input.title,
      v_input.short_description, v_input.description, v_input.start_at, v_input.end_at, v_input.notice,
      coalesce(v_input.status, 'draft'), coalesce(v_input.schedule_status, 'scheduled'),
      coalesce(v_input.featured, false), coalesce(v_input.display_order, 0))
    returning * into v_saved;
  else
    select * into v_current from public.sessions s
    where s.id = p_session_id and s.conference_id = p_conference_id
    for update;
    if not found then
      raise exception 'This session no longer exists' using errcode = 'P0002', hint = 'not_found';
    end if;
    if p_expected_updated_at is null or v_current.updated_at <> p_expected_updated_at then
      raise exception 'This item was updated by another organizer.' using errcode = '40001', hint = 'conflict';
    end if;
    update public.sessions s set
      day_id = v_input.day_id,
      type_id = v_input.type_id,
      track_id = v_input.track_id,
      room_id = v_input.room_id,
      title = v_input.title,
      short_description = v_input.short_description,
      description = v_input.description,
      start_at = v_input.start_at,
      end_at = v_input.end_at,
      notice = v_input.notice,
      status = coalesce(v_input.status, s.status),
      schedule_status = coalesce(v_input.schedule_status, s.schedule_status),
      featured = coalesce(v_input.featured, s.featured),
      display_order = coalesce(v_input.display_order, s.display_order)
    where s.id = p_session_id
    returning * into v_saved;
  end if;

  delete from public.session_speakers ss
  where ss.session_id = v_saved.id
    and ss.speaker_id not in (
      select (e.item ->> 'speaker_id')::uuid from pg_catalog.jsonb_array_elements(p_speakers) e(item));

  insert into public.session_speakers (conference_id, session_id, speaker_id, display_order, optional_role)
  select p_conference_id, v_saved.id, (e.item ->> 'speaker_id')::uuid, (e.ord - 1)::integer,
         nullif(pg_catalog.btrim(e.item ->> 'optional_role'), '')
  from pg_catalog.jsonb_array_elements(p_speakers) with ordinality as e(item, ord)
  on conflict (session_id, speaker_id) do update
    set display_order = excluded.display_order, optional_role = excluded.optional_role
    where (public.session_speakers.display_order, public.session_speakers.optional_role)
      is distinct from (excluded.display_order, excluded.optional_role);

  return v_saved;
end;
$$;
comment on function public.admin_save_session(uuid, uuid, timestamptz, jsonb, jsonb) is
  'Creates or updates a session and replaces its speaker assignments in one transaction. Rejects stale edits (expected updated_at). Runs with the caller''s privileges.';
revoke all on function public.admin_save_session(uuid, uuid, timestamptz, jsonb, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.admin_save_session(uuid, uuid, timestamptz, jsonb, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Audit coverage (no names, emails or free text are recorded)
-- -----------------------------------------------------------------------------
create function private.audit_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then pg_catalog.to_jsonb(old) else pg_catalog.to_jsonb(new) end;
  v_old jsonb := case when tg_op = 'UPDATE' then pg_catalog.to_jsonb(old) end;
  v_action text;
begin
  if tg_op = 'UPDATE' and (v_row - 'updated_at') = (v_old - 'updated_at') then
    return null;
  end if;
  v_action := case tg_op
    when 'INSERT' then 'created'
    when 'DELETE' then 'deleted'
    else case
      when (v_old ->> 'status') is distinct from (v_row ->> 'status') then
        case when v_row ->> 'status' = 'published' then 'published' else 'unpublished' end
      else 'updated'
    end
  end;
  perform private.write_audit(
    (v_row ->> 'conference_id')::uuid,
    tg_argv[0] || '.' || v_action,
    tg_argv[0],
    (v_row ->> 'id')::uuid,
    case when v_row ? 'status' then pg_catalog.jsonb_build_object('status', v_row ->> 'status') else '{}'::jsonb end);
  return null;
end;
$$;
revoke all on function private.audit_content() from public;

do $$
declare
  pair text[];
begin
  foreach pair slice 1 in array array[
    ['conference_days', 'conference_day'], ['session_types', 'session_type'], ['tracks', 'track'],
    ['venues', 'venue'], ['rooms', 'room'], ['speakers', 'speaker'], ['resources', 'resource'],
    ['sponsors', 'sponsor'], ['information_items', 'information_item']
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_content(%L)',
      pair[1] || '_audit', pair[1], pair[2]);
  end loop;
end;
$$;

create function private.audit_session_speakers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.conference_id, 'session.speaker_assigned', 'session', new.session_id, '{}'::jsonb);
  elsif tg_op = 'DELETE' then
    -- Not recorded when the whole session (or conference) is being removed.
    if exists (select 1 from public.sessions s where s.id = old.session_id) then
      perform private.write_audit(old.conference_id, 'session.speaker_removed', 'session', old.session_id, '{}'::jsonb);
    end if;
  elsif (new.display_order, new.optional_role) is distinct from (old.display_order, old.optional_role) then
    perform private.write_audit(new.conference_id, 'session.speakers_reordered', 'session', new.session_id, '{}'::jsonb);
  end if;
  return null;
end;
$$;
revoke all on function private.audit_session_speakers() from public;

create trigger session_speakers_audit after insert or update or delete on public.session_speakers
  for each row execute function private.audit_session_speakers();

-- Sessions: also record ordinary edits (title, descriptions, type, track, flags).
create or replace function private.audit_session()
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
  elsif (pg_catalog.to_jsonb(new) - 'updated_at') <> (pg_catalog.to_jsonb(old) - 'updated_at') then
    perform private.write_audit(new.conference_id, 'session.updated', 'session', new.id,
      pg_catalog.jsonb_build_object('status', new.status));
  end if;
  return null;
end;
$$;

-- Conferences: record settings edits too (never the values themselves).
create or replace function private.audit_conference()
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
  elsif (pg_catalog.to_jsonb(new) - 'updated_at') <> (pg_catalog.to_jsonb(old) - 'updated_at') then
    perform private.write_audit(new.id, 'conference.settings_changed', 'conference', new.id, '{}'::jsonb);
  end if;
  return null;
end;
$$;
