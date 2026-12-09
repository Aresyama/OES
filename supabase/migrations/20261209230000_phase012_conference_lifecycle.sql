-- =============================================================================
-- Phase 012: conference lifecycle and annual reuse
--
-- 1. conference_creators: explicit, organization-scoped conference-creation
--    authority. Granted only by trusted operators (SQL editor / service role);
--    a conference administrator assignment never implies it.
-- 2. create_next_conference: one trusted, atomic, idempotent operation that
--    creates a new DRAFT conference in the source conference's organization,
--    generates days from the entered dates, copies only the selected
--    configuration (new ids, remapped venue/room references), and assigns the
--    creator as its administrator. Nothing personal, no program content, no
--    registration data and no other administrators are copied.
-- 3. conferences.directory_open: an administrator-controlled switch that
--    closes directory browsing in the database without unpublishing.
-- 4. Revocation resets directory participation, so reinstatement never
--    silently republishes a profile.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Conference-creation authority
-- -----------------------------------------------------------------------------
create table public.conference_creators (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  primary key (organization_id, user_id)
);
comment on table public.conference_creators is
  'Accounts allowed to create new conferences in an organization (Phase 012). Granted only through trusted provisioning; never by clients and never implied by a conference admin assignment.';

create index conference_creators_user_idx on public.conference_creators (user_id);
create index conference_creators_created_by_idx on public.conference_creators (created_by);

alter table public.conference_creators enable row level security;
revoke all on table public.conference_creators from anon, authenticated;
grant select on table public.conference_creators to authenticated;

create policy "Accounts read their own conference-creation authority"
  on public.conference_creators for select to authenticated
  using (user_id = (select auth.uid()));

-- Audit grants and removals (no conference; visible only to trusted operators).
create function private.audit_conference_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(null, 'creator.granted', 'organization', new.organization_id, '{}'::jsonb);
  else
    perform private.write_audit(null, 'creator.removed', 'organization', old.organization_id, '{}'::jsonb);
  end if;
  return null;
end;
$$;
revoke all on function private.audit_conference_creator() from public;

create trigger conference_creators_audit
  after insert or delete on public.conference_creators
  for each row execute function private.audit_conference_creator();

-- -----------------------------------------------------------------------------
-- 2. Idempotency records for conference creation (no client access)
-- -----------------------------------------------------------------------------
create table public.conference_creation_requests (
  idempotency_key uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  source_conference_id uuid not null references public.conferences (id) on delete cascade,
  conference_id uuid not null references public.conferences (id) on delete cascade,
  fingerprint text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
comment on table public.conference_creation_requests is
  'One row per completed create_next_conference request, so a retried request returns the original result instead of creating a duplicate.';

create index conference_creation_requests_user_idx on public.conference_creation_requests (user_id);
create index conference_creation_requests_source_idx on public.conference_creation_requests (source_conference_id);
create index conference_creation_requests_conference_idx on public.conference_creation_requests (conference_id);

alter table public.conference_creation_requests enable row level security;
revoke all on table public.conference_creation_requests from anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Directory availability
-- -----------------------------------------------------------------------------
alter table public.conferences
  add column directory_open boolean not null default true;
comment on column public.conferences.directory_open is
  'When false, no attendee can browse or open directory listings of this conference (enforced by RLS). Individual consent is unchanged.';
grant update (directory_open) on table public.conferences to authenticated;

create function private.is_directory_open(p_conference_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select c.directory_open from public.conferences c where c.id = p_conference_id), false);
$$;
revoke all on function private.is_directory_open(uuid) from public;
grant execute on function private.is_directory_open(uuid) to authenticated;

drop policy "Eligible attendees read eligible, consenting attendees of the same conference"
  on public.attendee_directory;
create policy "Eligible attendees read consenting listings of open directories"
  on public.attendee_directory for select to authenticated
  using (private.is_directory_open(conference_id) and private.is_listed_attendee_eligible(user_id, conference_id));

-- Audit directory closure and reopening explicitly.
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
  elsif new.directory_open is distinct from old.directory_open then
    perform private.write_audit(new.id,
      case when new.directory_open then 'conference.directory_opened' else 'conference.directory_closed' end,
      'conference', new.id, '{}'::jsonb);
  elsif (new.start_date, new.end_date, new.time_zone) is distinct from (old.start_date, old.end_date, old.time_zone) then
    perform private.write_audit(new.id, 'conference.dates_changed', 'conference', new.id,
      pg_catalog.jsonb_build_object('start_date', new.start_date, 'end_date', new.end_date, 'time_zone', new.time_zone));
  elsif (pg_catalog.to_jsonb(new) - 'updated_at') <> (pg_catalog.to_jsonb(old) - 'updated_at') then
    perform private.write_audit(new.id, 'conference.settings_changed', 'conference', new.id, '{}'::jsonb);
  end if;
  return null;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Revocation resets directory participation
-- A revoked registration or membership (or a removed membership) turns off
-- directory listing and email sharing for that account's profile in that
-- conference. Profile details are kept for the owner; reinstatement never
-- turns participation back on, so a renewed explicit choice is required.
-- -----------------------------------------------------------------------------
create function private.reset_directory_participation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'conference_registrants' then
    if new.registration_status = 'revoked' and old.registration_status is distinct from 'revoked' then
      update public.attendee_profiles p
      set directory_opt_in = false, show_public_email = false
      from public.conference_memberships m
      where m.registrant_id = new.id
        and p.conference_id = m.conference_id
        and p.user_id = m.user_id
        and (p.directory_opt_in or p.show_public_email);
    end if;
    return null;
  end if;

  -- conference_memberships
  if tg_op = 'DELETE' then
    update public.attendee_profiles p
    set directory_opt_in = false, show_public_email = false
    where p.conference_id = old.conference_id
      and p.user_id = old.user_id
      and (p.directory_opt_in or p.show_public_email);
  elsif new.status = 'revoked' and old.status is distinct from 'revoked' then
    update public.attendee_profiles p
    set directory_opt_in = false, show_public_email = false
    where p.conference_id = new.conference_id
      and p.user_id = new.user_id
      and (p.directory_opt_in or p.show_public_email);
  end if;
  return null;
end;
$$;
revoke all on function private.reset_directory_participation() from public;

create trigger conference_registrants_reset_directory
  after update of registration_status on public.conference_registrants
  for each row execute function private.reset_directory_participation();
create trigger conference_memberships_reset_directory
  after update of status or delete on public.conference_memberships
  for each row execute function private.reset_directory_participation();

-- -----------------------------------------------------------------------------
-- 5. create_next_conference
-- p_options (all optional booleans): brand_colors (default true),
-- session_types (default true), tracks (default true), venues (default false),
-- rooms (default false; requires venues), information (default false).
-- Errors carry a machine-readable reason in HINT.
-- -----------------------------------------------------------------------------
create function private.create_next_conference(
  p_source_conference_id uuid,
  p_idempotency_key uuid,
  p_name text,
  p_short_name text,
  p_slug text,
  p_start_date date,
  p_end_date date,
  p_time_zone text,
  p_options jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_source public.conferences;
  v_existing public.conference_creation_requests;
  v_slug text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_slug, '')));
  v_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_short text := pg_catalog.btrim(coalesce(p_short_name, ''));
  v_options jsonb := coalesce(p_options, '{}'::jsonb);
  v_brand boolean;
  v_types boolean;
  v_tracks boolean;
  v_venues boolean;
  v_rooms boolean;
  v_info boolean;
  v_fingerprint text;
  v_new uuid;
  v_venue_map jsonb := '{}'::jsonb;
  n_days integer := 0;
  n_types integer := 0;
  n_tracks integer := 0;
  n_venues integer := 0;
  n_rooms integer := 0;
  n_info integer := 0;
  v_result jsonb;
begin
  if v_user is null or not private.has_mfa() then
    raise exception 'Current sign-in with verified MFA is required' using errcode = '42501', hint = 'not_authorized';
  end if;
  if p_idempotency_key is null or pg_catalog.jsonb_typeof(v_options) <> 'object' then
    raise exception 'Invalid request' using errcode = '22023', hint = 'invalid_request';
  end if;

  v_brand := coalesce((v_options ->> 'brand_colors')::boolean, true);
  v_types := coalesce((v_options ->> 'session_types')::boolean, true);
  v_tracks := coalesce((v_options ->> 'tracks')::boolean, true);
  v_venues := coalesce((v_options ->> 'venues')::boolean, false);
  v_rooms := coalesce((v_options ->> 'rooms')::boolean, false);
  v_info := coalesce((v_options ->> 'information')::boolean, false);

  v_fingerprint := pg_catalog.md5(pg_catalog.jsonb_build_array(
    p_source_conference_id, v_name, v_short, v_slug, p_start_date, p_end_date, p_time_zone,
    v_brand, v_types, v_tracks, v_venues, v_rooms, v_info)::text);

  -- Retries with the same key are serialized and return the original result.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('create_next_conference:' || p_idempotency_key::text, 0));
  select * into v_existing from public.conference_creation_requests r where r.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.user_id <> v_user then
      raise exception 'Invalid request' using errcode = '42501', hint = 'not_authorized';
    end if;
    if v_existing.fingerprint <> v_fingerprint then
      raise exception 'This request was already used with different details' using errcode = '22023', hint = 'idempotency_mismatch';
    end if;
    return v_existing.result || pg_catalog.jsonb_build_object('replayed', true);
  end if;

  -- Authority: administrator (aal2) of the source conference AND explicit
  -- creation authority for its organization. The organization is never
  -- taken from the client.
  select * into v_source from public.conferences c where c.id = p_source_conference_id;
  if not found
     or not private.is_conference_admin(v_source.id)
     or not exists (
       select 1 from public.conference_creators cc
       join public.organizations o on o.id = cc.organization_id
       where cc.organization_id = v_source.organization_id
         and cc.user_id = v_user
         and o.status = 'active') then
    raise exception 'Conference creation authority is required' using errcode = '42501', hint = 'not_authorized';
  end if;

  if pg_catalog.char_length(v_name) not between 1 and 200 then
    raise exception 'Enter a conference name' using errcode = '22023', hint = 'invalid_name';
  end if;
  if pg_catalog.char_length(v_short) not between 1 and 100 then
    raise exception 'Enter a short name' using errcode = '22023', hint = 'invalid_short_name';
  end if;
  if not private.is_slug(v_slug) then
    raise exception 'Use lowercase letters, numbers and single hyphens' using errcode = '22023', hint = 'invalid_slug';
  end if;
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date or p_end_date - p_start_date > 13 then
    raise exception 'Enter a start date and an end date up to 14 days later' using errcode = '22023', hint = 'invalid_dates';
  end if;
  if p_time_zone is null or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_time_zone) then
    raise exception 'Choose a valid time zone' using errcode = '22023', hint = 'invalid_time_zone';
  end if;
  if v_rooms and not v_venues then
    raise exception 'Rooms can only be copied with their venues' using errcode = '22023', hint = 'rooms_need_venues';
  end if;

  -- Concurrent requests for the same address: one wins, the other is told.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('conference_slug:' || v_slug, 0));
  if exists (select 1 from public.conferences c where c.slug = v_slug) then
    raise exception 'This web address is already in use' using errcode = '23505', hint = 'slug_taken';
  end if;

  begin
    insert into public.conferences (
      organization_id, slug, name, short_name, year, time_zone, start_date, end_date,
      primary_color, secondary_color, accent_color, subtle_color, background_color, status)
    values (
      v_source.organization_id, v_slug, v_name, v_short, extract(year from p_start_date)::integer,
      p_time_zone, p_start_date, p_end_date,
      case when v_brand then v_source.primary_color end,
      case when v_brand then v_source.secondary_color end,
      case when v_brand then v_source.accent_color end,
      case when v_brand then v_source.subtle_color end,
      case when v_brand then v_source.background_color end,
      'draft')
    returning id into v_new;
  exception when unique_violation then
    raise exception 'This web address is already in use' using errcode = '23505', hint = 'slug_taken';
  end;

  -- The creator administers the new conference; no other assignment is copied.
  insert into public.conference_admins (conference_id, user_id, created_by) values (v_new, v_user, v_user);

  -- Days come only from the dates entered for the new conference.
  insert into public.conference_days (conference_id, date, day_number, status)
  select v_new, g.d::date, (g.n)::integer, 'draft'
  from pg_catalog.generate_series(p_start_date::timestamp, p_end_date::timestamp, interval '1 day') with ordinality as g(d, n);
  get diagnostics n_days = row_count;

  if v_types then
    insert into public.session_types (conference_id, name, description, display_order, status)
    select v_new, t.name, t.description, t.display_order, t.status
    from public.session_types t where t.conference_id = v_source.id;
    get diagnostics n_types = row_count;
  end if;

  if v_tracks then
    insert into public.tracks (conference_id, name, description, color, display_order, status)
    select v_new, t.name, t.description, t.color, t.display_order, t.status
    from public.tracks t where t.conference_id = v_source.id;
    get diagnostics n_tracks = row_count;
  end if;

  if v_venues then
    select coalesce(pg_catalog.jsonb_object_agg(v.id, gen_random_uuid()), '{}'::jsonb) into v_venue_map
    from public.venues v where v.conference_id = v_source.id;

    insert into public.venues (
      id, conference_id, name, description, address, city, region, postal_code, country,
      latitude, longitude, map_url, accessibility_notes, parking_notes, status, display_order)
    select (v_venue_map ->> v.id::text)::uuid, v_new, v.name, v.description, v.address, v.city, v.region,
      v.postal_code, v.country, v.latitude, v.longitude, v.map_url, v.accessibility_notes, v.parking_notes,
      v.status, v.display_order
    from public.venues v where v.conference_id = v_source.id;
    get diagnostics n_venues = row_count;

    if v_rooms then
      insert into public.rooms (conference_id, venue_id, name, description, accessibility_notes, capacity, status, display_order)
      select v_new, (v_venue_map ->> r.venue_id::text)::uuid, r.name, r.description, r.accessibility_notes,
        r.capacity, r.status, r.display_order
      from public.rooms r where r.conference_id = v_source.id;
      get diagnostics n_rooms = row_count;
    end if;
  end if;

  -- General information is copied as drafts that must be reviewed.
  if v_info then
    insert into public.information_items (conference_id, title, category, content, is_pending, display_order, status)
    select v_new, i.title, i.category, i.content, i.is_pending, i.display_order, 'draft'
    from public.information_items i where i.conference_id = v_source.id;
    get diagnostics n_info = row_count;
  end if;

  v_result := pg_catalog.jsonb_build_object(
    'conference_id', v_new,
    'slug', v_slug,
    'replayed', false,
    'counts', pg_catalog.jsonb_build_object(
      'days', n_days, 'session_types', n_types, 'tracks', n_tracks,
      'venues', n_venues, 'rooms', n_rooms, 'information_items', n_info));

  perform private.write_audit(v_new, 'conference.created_from_source', 'conference', v_new,
    pg_catalog.jsonb_build_object('source_conference_id', v_source.id, 'counts', v_result -> 'counts'));

  insert into public.conference_creation_requests (idempotency_key, user_id, source_conference_id, conference_id, fingerprint, result)
  values (p_idempotency_key, v_user, v_source.id, v_new, v_fingerprint, v_result);

  return v_result;
end;
$$;

revoke all on function private.create_next_conference(uuid, uuid, text, text, text, date, date, text, jsonb) from public;
grant execute on function private.create_next_conference(uuid, uuid, text, text, text, date, date, text, jsonb) to authenticated;

create function public.create_next_conference(
  p_source_conference_id uuid, p_idempotency_key uuid, p_name text, p_short_name text, p_slug text,
  p_start_date date, p_end_date date, p_time_zone text, p_options jsonb)
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select private.create_next_conference(p_source_conference_id, p_idempotency_key, p_name, p_short_name, p_slug,
  p_start_date, p_end_date, p_time_zone, p_options); $$;

revoke all on function public.create_next_conference(uuid, uuid, text, text, text, date, date, text, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.create_next_conference(uuid, uuid, text, text, text, date, date, text, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Owner data after access ends
-- Lists the caller's own profile and agenda data per conference, including
-- draft and archived conferences the caller can no longer open, so the owner
-- can still withdraw consent, delete the profile or clear the agenda (the
-- existing owner policies and withdraw_directory_consent already allow it).
-- Returns only the caller's own data and the conference name.
-- -----------------------------------------------------------------------------
create function private.my_conference_data()
returns table (
  conference_id uuid, conference_name text, conference_status text,
  has_profile boolean, directory_listed boolean, email_shared boolean, agenda_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select p.conference_id from public.attendee_profiles p where p.user_id = (select auth.uid())
    union
    select a.conference_id from public.agenda_entries a where a.user_id = (select auth.uid())
  )
  select c.id, c.name, c.status,
    p.id is not null,
    coalesce(p.directory_opt_in, false),
    coalesce(p.show_public_email, false),
    (select pg_catalog.count(*)::integer from public.agenda_entries a
      where a.conference_id = c.id and a.user_id = (select auth.uid()))
  from mine
  join public.conferences c on c.id = mine.conference_id
  left join public.attendee_profiles p on p.conference_id = c.id and p.user_id = (select auth.uid())
  order by c.start_date desc nulls last, c.name;
$$;
revoke all on function private.my_conference_data() from public;
grant execute on function private.my_conference_data() to authenticated;

create function public.my_conference_data()
returns table (
  conference_id uuid, conference_name text, conference_status text,
  has_profile boolean, directory_listed boolean, email_shared boolean, agenda_count integer)
language sql stable security invoker set search_path = ''
as $$ select * from private.my_conference_data(); $$;
revoke all on function public.my_conference_data() from public, anon, authenticated, service_role;
grant execute on function public.my_conference_data() to authenticated;
