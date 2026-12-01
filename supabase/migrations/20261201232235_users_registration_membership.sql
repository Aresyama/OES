-- =============================================================================
-- Migration 3: User, registration and membership models
--
-- Identity comes from Supabase Auth (auth.users). Conference eligibility is a
-- separate, trusted concept: an authenticated account is NOT a verified
-- attendee until a conference_membership links it to an eligible registrant.
-- Clients can never create or activate memberships or admin assignments.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- user_profiles: minimal, private; the auth email is never copied here
-- -----------------------------------------------------------------------------
create table public.user_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  first_name text check (pg_catalog.char_length(first_name) <= 100),
  last_name text check (pg_catalog.char_length(last_name) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.user_profiles is
  'Private per-account profile. Readable and editable only by its owner.';

-- -----------------------------------------------------------------------------
-- conference_registrants: private eligibility imported from the external
-- registration system. Never publicly readable.
-- -----------------------------------------------------------------------------
create table public.conference_registrants (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  registration_email text not null check (private.is_email(pg_catalog.btrim(registration_email))),
  -- Conservative normalization only: trim and lower-case. No Gmail dot or
  -- plus-suffix removal; distinct addresses are never merged.
  normalized_email text generated always as (pg_catalog.lower(pg_catalog.btrim(registration_email))) stored,
  external_registration_id text check (pg_catalog.char_length(external_registration_id) <= 200),
  first_name text check (pg_catalog.char_length(first_name) <= 100),
  last_name text check (pg_catalog.char_length(last_name) <= 100),
  registration_status text not null default 'eligible' check (registration_status in ('eligible', 'revoked')),
  imported_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conference_registrants_email_key unique (conference_id, normalized_email),
  constraint conference_registrants_conference_id_id_key unique (conference_id, id)
);
create unique index conference_registrants_external_id_key
  on public.conference_registrants (conference_id, external_registration_id)
  where external_registration_id is not null;
comment on table public.conference_registrants is
  'Private registration eligibility. Managed only by MFA-verified conference admins or trusted operators.';

-- -----------------------------------------------------------------------------
-- conference_memberships: links an auth account to an eligible registrant.
-- Created only by trusted verification logic (Phase 005).
-- -----------------------------------------------------------------------------
create table public.conference_memberships (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  registrant_id uuid not null,
  status text not null default 'active' check (status in ('active', 'revoked')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conference_memberships_user_key unique (conference_id, user_id),
  -- A registration record can be claimed by at most one account.
  constraint conference_memberships_registrant_key unique (registrant_id),
  constraint conference_memberships_registrant_fkey foreign key (conference_id, registrant_id)
    references public.conference_registrants (conference_id, id) on delete cascade,
  constraint conference_memberships_active_requires_verification check (status <> 'active' or verified_at is not null)
);
comment on table public.conference_memberships is
  'Verified attendee memberships. Access also requires the linked registrant to remain eligible.';

-- -----------------------------------------------------------------------------
-- conference_admins: conference-scoped admin assignments (trusted provisioning)
-- -----------------------------------------------------------------------------
create table public.conference_admins (
  conference_id uuid not null references public.conferences (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  primary key (conference_id, user_id)
);
comment on table public.conference_admins is
  'Conference-specific administrators. Assigned only through trusted provisioning. Admins are not automatically attendees.';

-- -----------------------------------------------------------------------------
-- Triggers, RLS (default deny), default grants removed
-- -----------------------------------------------------------------------------
create trigger user_profiles_set_updated_at
  before update on public.user_profiles
  for each row execute function private.set_updated_at();
create trigger conference_registrants_set_updated_at
  before update on public.conference_registrants
  for each row execute function private.set_updated_at();
create trigger conference_memberships_set_updated_at
  before update on public.conference_memberships
  for each row execute function private.set_updated_at();

alter table public.user_profiles enable row level security;
alter table public.conference_registrants enable row level security;
alter table public.conference_memberships enable row level security;
alter table public.conference_admins enable row level security;

revoke all on table public.user_profiles from anon, authenticated;
revoke all on table public.conference_registrants from anon, authenticated;
revoke all on table public.conference_memberships from anon, authenticated;
revoke all on table public.conference_admins from anon, authenticated;
