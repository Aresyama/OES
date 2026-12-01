-- =============================================================================
-- Migration 1: Core organization and conference models
--
-- Creates the private (non-API) schema for internal helpers, shared validation
-- functions, organizations and conferences. Row Level Security is enabled on
-- every table at creation (default deny); grants and policies are added in the
-- authorization migration.
-- =============================================================================

-- Private schema: never exposed through the Data API (not in api.schemas).
create schema if not exists private;
revoke all on schema private from public;
comment on schema private is
  'Internal helpers, trigger functions and authorization checks. Not exposed through the Data API.';

-- -----------------------------------------------------------------------------
-- Shared helper functions (pure validation; no privileged access)
-- -----------------------------------------------------------------------------

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create function private.is_http_url(value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select value ~* '^https?://[^[:space:]/?#]+[^[:space:]]*$' and pg_catalog.char_length(value) <= 2048;
$$;

create function private.is_email(value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select value ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and pg_catalog.char_length(value) <= 320;
$$;

create function private.is_hex_color(value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select value ~ '^#[0-9A-Fa-f]{6}$';
$$;

create function private.is_slug(value text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select value ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and pg_catalog.char_length(value) <= 64;
$$;

-- -----------------------------------------------------------------------------
-- organizations: provisioned by trusted operators only (no client writes)
-- -----------------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 200),
  slug text not null unique check (private.is_slug(slug)),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.organizations is
  'Organizations that operate conferences. Created and managed only through trusted provisioning.';

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

alter table public.organizations enable row level security;
revoke all on table public.organizations from anon, authenticated;

-- -----------------------------------------------------------------------------
-- conferences
-- -----------------------------------------------------------------------------

create table public.conferences (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  slug text not null unique check (private.is_slug(slug)),
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 200),
  short_name text not null check (pg_catalog.char_length(pg_catalog.btrim(short_name)) between 1 and 100),
  year integer check (year between 2000 and 2200),
  description text check (pg_catalog.char_length(description) <= 5000),
  location text check (pg_catalog.char_length(location) <= 300),
  -- IANA time zone; validated against pg_timezone_names by trigger (integrity migration).
  time_zone text not null,
  start_date date,
  end_date date,
  logo_url text check (logo_url is null or private.is_http_url(logo_url)),
  primary_color text check (primary_color is null or private.is_hex_color(primary_color)),
  secondary_color text check (secondary_color is null or private.is_hex_color(secondary_color)),
  accent_color text check (accent_color is null or private.is_hex_color(accent_color)),
  subtle_color text check (subtle_color is null or private.is_hex_color(subtle_color)),
  background_color text check (background_color is null or private.is_hex_color(background_color)),
  welcome_message text check (pg_catalog.char_length(welcome_message) <= 5000),
  registration_url text check (registration_url is null or private.is_http_url(registration_url)),
  -- Public-facing organizer contact only. Never store private configuration here.
  contact_name text check (pg_catalog.char_length(contact_name) <= 200),
  contact_email text check (contact_email is null or private.is_email(contact_email)),
  evaluation_url text check (evaluation_url is null or private.is_http_url(evaluation_url)),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conferences_date_order check (end_date is null or start_date is null or end_date >= start_date),
  constraint conferences_dates_paired check ((start_date is null) = (end_date is null)),
  constraint conferences_published_requires_dates check (status <> 'published' or (start_date is not null and end_date is not null))
);

comment on table public.conferences is
  'Conferences. Publicly readable only when published. Slugs are globally unique (/c/:slug routing).';
comment on column public.conferences.time_zone is
  'IANA time zone used to interpret local conference dates and display times.';

create index conferences_organization_id_idx on public.conferences (organization_id);

create trigger conferences_set_updated_at
  before update on public.conferences
  for each row execute function private.set_updated_at();

alter table public.conferences enable row level security;
revoke all on table public.conferences from anon, authenticated;
