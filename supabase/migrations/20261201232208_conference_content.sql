-- =============================================================================
-- Migration 2: Conference content models
--
-- Every table is scoped to a conference. Each parent exposes a unique
-- (conference_id, id) key, and children reference parents through composite
-- foreign keys that include conference_id. This makes cross-conference
-- relationships impossible at the constraint level.
-- Publication status (draft/published) is independent from scheduling status.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- conference_days
-- -----------------------------------------------------------------------------
create table public.conference_days (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  date date not null,
  day_number integer not null check (day_number > 0),
  title text check (pg_catalog.char_length(title) <= 200),
  description text check (pg_catalog.char_length(description) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conference_days_conference_date_key unique (conference_id, date),
  constraint conference_days_conference_number_key unique (conference_id, day_number),
  constraint conference_days_conference_id_id_key unique (conference_id, id)
);

-- -----------------------------------------------------------------------------
-- session_types (conference-specific; not a database enum)
-- -----------------------------------------------------------------------------
create table public.session_types (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 100),
  description text check (pg_catalog.char_length(description) <= 1000),
  display_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint session_types_conference_id_id_key unique (conference_id, id)
);
create unique index session_types_conference_name_key
  on public.session_types (conference_id, lower(btrim(name)));

-- -----------------------------------------------------------------------------
-- tracks
-- -----------------------------------------------------------------------------
create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 100),
  description text check (pg_catalog.char_length(description) <= 1000),
  -- Optional; the interface must never rely on color alone.
  color text check (color is null or private.is_hex_color(color)),
  display_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tracks_conference_id_id_key unique (conference_id, id)
);
create unique index tracks_conference_name_key
  on public.tracks (conference_id, lower(btrim(name)));

-- -----------------------------------------------------------------------------
-- venues and rooms
-- -----------------------------------------------------------------------------
create table public.venues (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 200),
  description text check (pg_catalog.char_length(description) <= 2000),
  address text check (pg_catalog.char_length(address) <= 300),
  city text check (pg_catalog.char_length(city) <= 120),
  region text check (pg_catalog.char_length(region) <= 120),
  postal_code text check (pg_catalog.char_length(postal_code) <= 20),
  country text check (pg_catalog.char_length(country) <= 120),
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  map_url text check (map_url is null or private.is_http_url(map_url)),
  accessibility_notes text check (pg_catalog.char_length(accessibility_notes) <= 2000),
  parking_notes text check (pg_catalog.char_length(parking_notes) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint venues_coordinates_paired check ((latitude is null) = (longitude is null)),
  constraint venues_conference_id_id_key unique (conference_id, id)
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  venue_id uuid not null,
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 200),
  description text check (pg_catalog.char_length(description) <= 2000),
  accessibility_notes text check (pg_catalog.char_length(accessibility_notes) <= 2000),
  -- Informational only; no reservations or capacity enforcement.
  capacity integer check (capacity > 0),
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rooms_conference_id_id_key unique (conference_id, id),
  constraint rooms_venue_fkey foreign key (conference_id, venue_id)
    references public.venues (conference_id, id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- speakers (no private contact details)
-- -----------------------------------------------------------------------------
create table public.speakers (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  first_name text not null check (pg_catalog.char_length(pg_catalog.btrim(first_name)) between 1 and 100),
  last_name text not null check (pg_catalog.char_length(last_name) <= 100),
  professional_title text check (pg_catalog.char_length(professional_title) <= 200),
  organization text check (pg_catalog.char_length(organization) <= 200),
  biography text check (pg_catalog.char_length(biography) <= 5000),
  photo_url text check (photo_url is null or private.is_http_url(photo_url)),
  website_url text check (website_url is null or private.is_http_url(website_url)),
  linkedin_url text check (linkedin_url is null or private.is_http_url(linkedin_url)),
  featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint speakers_conference_id_id_key unique (conference_id, id)
);

-- -----------------------------------------------------------------------------
-- sessions
-- Overlaps are allowed. start_at must fall on the assigned day in the
-- conference time zone (validated by trigger in the integrity migration).
-- -----------------------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  day_id uuid not null,
  type_id uuid not null,
  track_id uuid,
  room_id uuid,
  title text not null check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 300),
  short_description text check (pg_catalog.char_length(short_description) <= 500),
  description text check (pg_catalog.char_length(description) <= 10000),
  start_at timestamptz not null,
  end_at timestamptz not null,
  notice text check (pg_catalog.char_length(notice) <= 2000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  schedule_status text not null default 'scheduled' check (schedule_status in ('scheduled', 'rescheduled', 'canceled')),
  featured boolean not null default false,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sessions_time_order check (end_at > start_at),
  constraint sessions_conference_id_id_key unique (conference_id, id),
  constraint sessions_day_fkey foreign key (conference_id, day_id)
    references public.conference_days (conference_id, id) on delete restrict,
  constraint sessions_type_fkey foreign key (conference_id, type_id)
    references public.session_types (conference_id, id) on delete restrict,
  constraint sessions_track_fkey foreign key (conference_id, track_id)
    references public.tracks (conference_id, id) on delete set null (track_id),
  constraint sessions_room_fkey foreign key (conference_id, room_id)
    references public.rooms (conference_id, id) on delete set null (room_id)
);

-- -----------------------------------------------------------------------------
-- session_speakers
-- -----------------------------------------------------------------------------
create table public.session_speakers (
  conference_id uuid not null,
  session_id uuid not null,
  speaker_id uuid not null,
  display_order integer not null default 0,
  optional_role text check (pg_catalog.char_length(optional_role) <= 100),
  created_at timestamptz not null default now(),
  primary key (session_id, speaker_id),
  constraint session_speakers_session_fkey foreign key (conference_id, session_id)
    references public.sessions (conference_id, id) on delete cascade,
  constraint session_speakers_speaker_fkey foreign key (conference_id, speaker_id)
    references public.speakers (conference_id, id) on delete cascade
);

-- -----------------------------------------------------------------------------
-- announcements
-- -----------------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  title text not null check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 200),
  message text not null check (pg_catalog.char_length(message) between 1 and 5000),
  priority text not null default 'information' check (priority in ('information', 'update', 'urgent')),
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint announcements_published_requires_time check (status <> 'published' or published_at is not null),
  constraint announcements_expiry_after_publication check (expires_at is null or published_at is null or expires_at > published_at)
);

-- -----------------------------------------------------------------------------
-- resources (storage buckets and file policies arrive in a later phase)
-- -----------------------------------------------------------------------------
create table public.resources (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  title text not null check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 200),
  description text check (pg_catalog.char_length(description) <= 2000),
  kind text not null default 'external_link' check (kind in ('external_link', 'document', 'evaluation', 'other')),
  url text check (url is null or private.is_http_url(url)),
  -- Internal storage location; not readable by client roles (column grants).
  storage_path text check (pg_catalog.char_length(storage_path) <= 1024),
  status text not null default 'draft' check (status in ('draft', 'published')),
  availability_status text not null default 'coming_soon' check (availability_status in ('coming_soon', 'available')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint resources_available_requires_destination
    check (availability_status <> 'available' or url is not null or storage_path is not null)
);

-- -----------------------------------------------------------------------------
-- sponsors (tier is a free-text, conference-configurable label)
-- -----------------------------------------------------------------------------
create table public.sponsors (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 200),
  tier text check (pg_catalog.char_length(tier) <= 100),
  description text check (pg_catalog.char_length(description) <= 2000),
  logo_url text check (logo_url is null or private.is_http_url(logo_url)),
  website_url text check (website_url is null or private.is_http_url(website_url)),
  display_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- information_items (plain text only; never rendered as HTML)
-- -----------------------------------------------------------------------------
create table public.information_items (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  title text not null check (pg_catalog.char_length(pg_catalog.btrim(title)) between 1 and 200),
  category text check (pg_catalog.char_length(category) <= 100),
  content text not null check (pg_catalog.char_length(content) between 1 and 10000),
  is_pending boolean not null default false,
  display_order integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.information_items.content is 'Plain text. Clients must render as text, never as HTML.';

-- -----------------------------------------------------------------------------
-- updated_at triggers, RLS on (default deny), default grants removed
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'conference_days', 'session_types', 'tracks', 'venues', 'rooms', 'speakers',
    'sessions', 'announcements', 'resources', 'sponsors', 'information_items'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function private.set_updated_at()',
      t || '_set_updated_at', t);
  end loop;

  foreach t in array array[
    'conference_days', 'session_types', 'tracks', 'venues', 'rooms', 'speakers',
    'sessions', 'session_speakers', 'announcements', 'resources', 'sponsors', 'information_items'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end;
$$;
