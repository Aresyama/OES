-- =============================================================================
-- Phase 005: membership verification, identity-bound eligibility and consent
-- withdrawal after revocation.
-- =============================================================================

-- Internal eligibility of any user (no client grants). Eligibility requires an
-- active verified membership, an eligible registrant, a published conference,
-- a confirmed, non-deleted, non-banned Auth identity, and the identity's
-- CURRENT email (auth.users, not a JWT claim) matching the registration. A
-- pending email change lives in auth.users.email_change and never matches.
create function private.user_is_eligible(p_user_id uuid, p_conference_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conference_memberships m
    join public.conference_registrants r
      on r.id = m.registrant_id and r.conference_id = m.conference_id
    join public.conferences c on c.id = m.conference_id
    join auth.users u on u.id = m.user_id
    where m.conference_id = p_conference_id
      and m.user_id = p_user_id
      and m.status = 'active'
      and m.verified_at is not null
      and r.registration_status = 'eligible'
      and c.status = 'published'
      and u.email_confirmed_at is not null
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= pg_catalog.now())
      and r.normalized_email = pg_catalog.lower(pg_catalog.btrim(u.email))
  );
$$;
revoke all on function private.user_is_eligible(uuid, uuid) from public, anon, authenticated, service_role;

-- Same signatures as Phase 004; existing grants and policies are preserved.
create or replace function private.is_eligible_attendee(p_conference_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.user_is_eligible((select auth.uid()), p_conference_id);
$$;

create or replace function private.is_listed_attendee_eligible(p_user_id uuid, p_conference_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.user_is_eligible((select auth.uid()), p_conference_id)
     and private.user_is_eligible(p_user_id, p_conference_id);
$$;

-- -----------------------------------------------------------------------------
-- verify_conference_membership: the only way an account becomes an attendee.
-- Input: conference id only. Identity and email come from auth.uid() and
-- auth.users. Returns one of:
--   verified          eligible attendee (new or existing membership)
--   not_matched       no claimable eligible registration for the current
--                     verified email (also: revoked membership, registration
--                     claimed by another account, email changed since claim)
--   unverified_email  the account's email is not confirmed
--   unavailable       conference unknown or not published
-- Never reveals registration records, never reassigns or reactivates.
-- -----------------------------------------------------------------------------
create function public.verify_conference_membership(p_conference_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_registrant_id uuid;
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  if p_conference_id is null or not private.is_conference_published(p_conference_id) then
    return 'unavailable';
  end if;

  select pg_catalog.lower(pg_catalog.btrim(u.email)), u.email_confirmed_at
    into v_email, v_confirmed
  from auth.users u
  where u.id = v_user
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= pg_catalog.now());

  if v_email is null or v_email = '' or v_confirmed is null then
    return 'unverified_email';
  end if;

  -- Serialize repeated or concurrent requests from the same account.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_conference_id::text || ':' || v_user::text, 0));

  -- Existing membership: report its current state; never reassign or reactivate.
  if exists (
    select 1 from public.conference_memberships m
    where m.conference_id = p_conference_id and m.user_id = v_user
  ) then
    return case when private.user_is_eligible(v_user, p_conference_id)
                then 'verified' else 'not_matched' end;
  end if;

  -- Lock the matching registration so two accounts cannot claim it at once.
  select r.id into v_registrant_id
  from public.conference_registrants r
  where r.conference_id = p_conference_id
    and r.normalized_email = v_email
    and r.registration_status = 'eligible'
  for update;

  if v_registrant_id is null then
    return 'not_matched';
  end if;

  insert into public.conference_memberships (conference_id, user_id, registrant_id, status, verified_at)
  values (p_conference_id, v_user, v_registrant_id, 'active', pg_catalog.now())
  on conflict do nothing;

  if not found then
    -- The registration was already claimed by another account.
    return 'not_matched';
  end if;

  return 'verified';
end;
$$;

revoke all on function public.verify_conference_membership(uuid) from public, anon, authenticated, service_role;
grant execute on function public.verify_conference_membership(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- withdraw_directory_consent: lets the caller turn off directory listing and
-- email sharing for their own profile even after eligibility was revoked
-- (general profile edits still require eligibility). Idempotent.
-- -----------------------------------------------------------------------------
create function public.withdraw_directory_consent(p_conference_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  update public.attendee_profiles
  set directory_opt_in = false,
      show_public_email = false
  where conference_id = p_conference_id
    and user_id = (select auth.uid())
    and (directory_opt_in or show_public_email);
end;
$$;

revoke all on function public.withdraw_directory_consent(uuid) from public, anon, authenticated, service_role;
grant execute on function public.withdraw_directory_consent(uuid) to authenticated;
