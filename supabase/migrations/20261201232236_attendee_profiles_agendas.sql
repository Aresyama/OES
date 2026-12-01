-- =============================================================================
-- Migration 4: Attendee profiles, attendee directory projection, personal agendas
--
-- attendee_profiles is private to its owner. attendee_directory is a projection
-- containing only consented fields, maintained transactionally by a trusted
-- trigger (integrity migration); clients can never write it directly.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- attendee_profiles: one per user per conference; owner-only
-- -----------------------------------------------------------------------------
create table public.attendee_profiles (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  first_name text not null check (pg_catalog.char_length(pg_catalog.btrim(first_name)) between 1 and 100),
  last_name text not null check (pg_catalog.char_length(pg_catalog.btrim(last_name)) between 1 and 100),
  organization text check (pg_catalog.char_length(organization) <= 200),
  professional_title text check (pg_catalog.char_length(professional_title) <= 200),
  biography text check (pg_catalog.char_length(biography) <= 1000),
  interests text[] not null default '{}' check (pg_catalog.cardinality(interests) <= 20),
  photo_url text check (photo_url is null or private.is_http_url(photo_url)),
  website_url text check (website_url is null or private.is_http_url(website_url)),
  linkedin_url text check (linkedin_url is null or private.is_http_url(linkedin_url)),
  -- Separate from the sign-in email; never populated automatically.
  public_email text check (public_email is null or private.is_email(public_email)),
  show_public_email boolean not null default false,
  directory_opt_in boolean not null default false,
  -- Maintained by trusted trigger logic only.
  directory_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendee_profiles_user_key unique (conference_id, user_id),
  constraint attendee_profiles_conference_id_id_key unique (conference_id, id)
);
comment on table public.attendee_profiles is
  'Private attendee profile per conference. Only the owner can read it; others see the consented directory projection.';

-- -----------------------------------------------------------------------------
-- attendee_directory: consented projection only. A row exists only while the
-- owner has opted in. public_email is null unless email sharing is enabled.
-- user_id is kept for authorization checks and is not readable by clients.
-- -----------------------------------------------------------------------------
create table public.attendee_directory (
  attendee_profile_id uuid primary key,
  conference_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  first_name text not null,
  last_name text not null,
  organization text,
  professional_title text,
  biography text,
  interests text[] not null default '{}',
  photo_url text,
  website_url text,
  linkedin_url text,
  public_email text,
  updated_at timestamptz not null default now(),
  constraint attendee_directory_profile_fkey foreign key (conference_id, attendee_profile_id)
    references public.attendee_profiles (conference_id, id) on delete cascade
);
comment on table public.attendee_directory is
  'Consented directory projection maintained by trusted triggers. Readable only by currently eligible attendees of the same conference, for currently eligible listed attendees.';

-- -----------------------------------------------------------------------------
-- agenda_entries: personal agenda, owner-only; overlaps allowed
-- -----------------------------------------------------------------------------
create table public.agenda_entries (
  conference_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  added_at timestamptz not null default now(),
  primary key (conference_id, user_id, session_id),
  constraint agenda_entries_session_fkey foreign key (conference_id, session_id)
    references public.sessions (conference_id, id) on delete cascade
);
comment on table public.agenda_entries is
  'Personal agendas. Only the owner can read or change entries. Entries are kept when sessions are canceled or rescheduled.';

-- -----------------------------------------------------------------------------
-- Triggers, RLS (default deny), default grants removed
-- -----------------------------------------------------------------------------
create trigger attendee_profiles_set_updated_at
  before update on public.attendee_profiles
  for each row execute function private.set_updated_at();

alter table public.attendee_profiles enable row level security;
alter table public.attendee_directory enable row level security;
alter table public.agenda_entries enable row level security;

revoke all on table public.attendee_profiles from anon, authenticated;
revoke all on table public.attendee_directory from anon, authenticated;
revoke all on table public.agenda_entries from anon, authenticated;
