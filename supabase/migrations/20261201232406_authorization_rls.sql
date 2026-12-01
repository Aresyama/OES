-- =============================================================================
-- Migration 5: Authorization helpers, grants and Row Level Security
--
-- Model: default deny. Grants decide which roles can reach a table at all;
-- RLS policies decide which rows. Helpers live in the unexposed `private`
-- schema. SECURITY DEFINER helpers use an empty search_path, schema-qualify
-- every object, read only the caller's own identity (auth.uid()/auth.jwt()),
-- and are executable only by the roles that need them inside policies.
-- Admin access requires an MFA session (JWT aal = 'aal2').
-- =============================================================================

grant usage on schema private to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Authorization helpers
-- -----------------------------------------------------------------------------

-- True when the current session completed MFA (Authenticator Assurance Level 2).
-- Reads the verified JWT claim, never user-editable metadata.
create function private.has_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;

-- True when the conference exists and is published.
-- SECURITY DEFINER: reads conferences without RLS so content policies do not
-- depend on conference policies. Reveals only publication status.
create function private.is_conference_published(p_conference_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conferences c
    where c.id = p_conference_id and c.status = 'published'
  );
$$;

-- True when the CURRENT user administers the conference AND has an MFA session.
-- SECURITY DEFINER: reads conference_admins for the caller's own uid only.
create function private.is_conference_admin(p_conference_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_mfa() and exists (
    select 1 from public.conference_admins a
    where a.conference_id = p_conference_id
      and a.user_id = (select auth.uid())
  );
$$;

-- True when the CURRENT user is an active, verified attendee of a published
-- conference whose linked registration record is still eligible. Revoking the
-- registrant or the membership takes effect on the next query, regardless of
-- any existing session. SECURITY DEFINER: reads memberships and registrants
-- (which the caller cannot read) for the caller's own uid only.
create function private.is_eligible_attendee(p_conference_id uuid)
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
    where m.conference_id = p_conference_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and r.registration_status = 'eligible'
      and c.status = 'published'
  );
$$;

-- True when a LISTED attendee (p_user_id) is currently eligible, evaluated only
-- for callers who are themselves eligible in the same conference, so the
-- function reveals nothing to anyone else. Used by the directory policy.
create function private.is_listed_attendee_eligible(p_user_id uuid, p_conference_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_eligible_attendee(p_conference_id) and exists (
    select 1
    from public.conference_memberships m
    join public.conference_registrants r
      on r.id = m.registrant_id and r.conference_id = m.conference_id
    where m.conference_id = p_conference_id
      and m.user_id = p_user_id
      and m.status = 'active'
      and r.registration_status = 'eligible'
  );
$$;

revoke all on function private.has_mfa() from public;
revoke all on function private.is_conference_published(uuid) from public;
revoke all on function private.is_conference_admin(uuid) from public;
revoke all on function private.is_eligible_attendee(uuid) from public;
revoke all on function private.is_listed_attendee_eligible(uuid, uuid) from public;
grant execute on function private.has_mfa() to anon, authenticated;
grant execute on function private.is_conference_published(uuid) to anon, authenticated;
grant execute on function private.is_conference_admin(uuid) to anon, authenticated;
grant execute on function private.is_eligible_attendee(uuid) to authenticated;
grant execute on function private.is_listed_attendee_eligible(uuid, uuid) to authenticated;

-- Shared validation helpers are only used in constraints.
revoke all on function private.set_updated_at() from public;
revoke all on function private.is_http_url(text) from public;
revoke all on function private.is_email(text) from public;
revoke all on function private.is_hex_color(text) from public;
revoke all on function private.is_slug(text) from public;

-- -----------------------------------------------------------------------------
-- audit_log: private; written only by trusted triggers
-- -----------------------------------------------------------------------------
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid references public.conferences (id) on delete set null,
  actor_user_id uuid references auth.users (id) on delete set null,
  action text not null check (pg_catalog.char_length(action) <= 100),
  entity_type text not null check (pg_catalog.char_length(entity_type) <= 100),
  entity_id uuid,
  occurred_at timestamptz not null default now(),
  -- Never passwords, tokens, emails or full profiles.
  safe_metadata jsonb not null default '{}' check (pg_catalog.jsonb_typeof(safe_metadata) = 'object')
);
comment on table public.audit_log is
  'Administrative audit trail. Inserted only by trusted triggers; readable only by MFA-verified admins of the conference.';
alter table public.audit_log enable row level security;
revoke all on table public.audit_log from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Grants (least privilege; RLS still applies)
-- -----------------------------------------------------------------------------

-- Trusted server-side operations.
grant all on all tables in schema public to service_role;

-- Organizations: no client access.

-- Conferences: public read; admins may edit presentation fields and status only.
grant select on table public.conferences to anon, authenticated;
grant update (
  name, short_name, year, description, location, time_zone, start_date, end_date,
  logo_url, primary_color, secondary_color, accent_color, subtle_color, background_color,
  welcome_message, registration_url, contact_name, contact_email, evaluation_url, status
) on table public.conferences to authenticated;

-- Conference content: public read; admin writes (RLS-gated).
grant select on table
  public.conference_days, public.session_types, public.tracks, public.venues, public.rooms,
  public.speakers, public.sessions, public.session_speakers, public.announcements,
  public.sponsors, public.information_items
  to anon, authenticated;
grant insert, update, delete on table
  public.conference_days, public.session_types, public.tracks, public.venues, public.rooms,
  public.speakers, public.sessions, public.session_speakers, public.announcements,
  public.sponsors, public.information_items, public.resources
  to authenticated;
-- resources.storage_path is never readable by client roles.
grant select (
  id, conference_id, title, description, kind, url, status, availability_status,
  display_order, created_at, updated_at
) on table public.resources to anon, authenticated;

-- Account and eligibility tables.
grant select, insert, update, delete on table public.user_profiles to authenticated;
revoke update on table public.user_profiles from authenticated;
grant update (first_name, last_name) on table public.user_profiles to authenticated;

grant select, delete on table public.conference_registrants to authenticated;
grant insert (conference_id, registration_email, external_registration_id, first_name, last_name, registration_status)
  on table public.conference_registrants to authenticated;
grant update (registration_email, external_registration_id, first_name, last_name, registration_status)
  on table public.conference_registrants to authenticated;

grant select on table public.conference_memberships to authenticated;   -- no client writes
grant select on table public.conference_admins to authenticated;        -- no client writes
grant select on table public.audit_log to authenticated;                -- no client writes

-- Attendee profiles: ownership columns are not client-updatable.
grant select, delete on table public.attendee_profiles to authenticated;
grant insert (
  conference_id, user_id, first_name, last_name, organization, professional_title, biography,
  interests, photo_url, website_url, linkedin_url, public_email, show_public_email, directory_opt_in
) on table public.attendee_profiles to authenticated;
grant update (
  first_name, last_name, organization, professional_title, biography, interests, photo_url,
  website_url, linkedin_url, public_email, show_public_email, directory_opt_in
) on table public.attendee_profiles to authenticated;

-- Directory: read-only projection; user_id is not readable.
grant select (
  attendee_profile_id, conference_id, first_name, last_name, organization, professional_title,
  biography, interests, photo_url, website_url, linkedin_url, public_email, updated_at
) on table public.attendee_directory to authenticated;

-- Agendas: add and remove only.
grant select, delete on table public.agenda_entries to authenticated;
grant insert (conference_id, user_id, session_id) on table public.agenda_entries to authenticated;

-- -----------------------------------------------------------------------------
-- Policies: conferences
-- -----------------------------------------------------------------------------
create policy "Published conferences are public; admins see their own"
  on public.conferences for select to anon, authenticated
  using (status = 'published' or private.is_conference_admin(id));

create policy "Admins update their own conferences"
  on public.conferences for update to authenticated
  using (private.is_conference_admin(id))
  with check (private.is_conference_admin(id));

-- -----------------------------------------------------------------------------
-- Policies: conference content
-- Public visibility requires a published conference AND a published row (and,
-- for relationships, visible related rows). Admin access requires MFA.
-- Related-row checks use EXISTS subqueries evaluated under the caller's own
-- RLS, so unpublished related records are never disclosed through joins.
-- -----------------------------------------------------------------------------
create policy "Read published days; admins read all"
  on public.conference_days for select to anon, authenticated
  using (
    (status = 'published' and private.is_conference_published(conference_id))
    or private.is_conference_admin(conference_id)
  );

create policy "Read published session types; admins read all"
  on public.session_types for select to anon, authenticated
  using (
    (status = 'published' and private.is_conference_published(conference_id))
    or private.is_conference_admin(conference_id)
  );

create policy "Read published tracks; admins read all"
  on public.tracks for select to anon, authenticated
  using (
    (status = 'published' and private.is_conference_published(conference_id))
    or private.is_conference_admin(conference_id)
  );

create policy "Read published venues; admins read all"
  on public.venues for select to anon, authenticated
  using (
    (status = 'published' and private.is_conference_published(conference_id))
    or private.is_conference_admin(conference_id)
  );

create policy "Read published rooms in published venues; admins read all"
  on public.rooms for select to anon, authenticated
  using (
    (
      status = 'published'
      and private.is_conference_published(conference_id)
      and exists (select 1 from public.venues v where v.id = rooms.venue_id)
    )
    or private.is_conference_admin(conference_id)
  );

create policy "Read published speakers; admins read all"
  on public.speakers for select to anon, authenticated
  using (
    (status = 'published' and private.is_conference_published(conference_id))
    or private.is_conference_admin(conference_id)
  );

create policy "Read published sessions with visible references; admins read all"
  on public.sessions for select to anon, authenticated
  using (
    (
      status = 'published'
      and private.is_conference_published(conference_id)
      and exists (select 1 from public.conference_days d where d.id = sessions.day_id)
      and exists (select 1 from public.session_types st where st.id = sessions.type_id)
      and (track_id is null or exists (select 1 from public.tracks t where t.id = sessions.track_id))
      and (room_id is null or exists (select 1 from public.rooms r where r.id = sessions.room_id))
    )
    or private.is_conference_admin(conference_id)
  );

create policy "Read speaker links between visible sessions and speakers; admins read all"
  on public.session_speakers for select to anon, authenticated
  using (
    (
      exists (select 1 from public.sessions s where s.id = session_speakers.session_id)
      and exists (select 1 from public.speakers sp where sp.id = session_speakers.speaker_id)
    )
    or private.is_conference_admin(conference_id)
  );

create policy "Read currently visible announcements; admins read all"
  on public.announcements for select to anon, authenticated
  using (
    (
      status = 'published'
      and private.is_conference_published(conference_id)
      and published_at <= now()
      and (expires_at is null or expires_at > now())
    )
    or private.is_conference_admin(conference_id)
  );

create policy "Read published resources; admins read all"
  on public.resources for select to anon, authenticated
  using (
    (status = 'published' and private.is_conference_published(conference_id))
    or private.is_conference_admin(conference_id)
  );

create policy "Read published sponsors; admins read all"
  on public.sponsors for select to anon, authenticated
  using (
    (status = 'published' and private.is_conference_published(conference_id))
    or private.is_conference_admin(conference_id)
  );

create policy "Read published information items; admins read all"
  on public.information_items for select to anon, authenticated
  using (
    (status = 'published' and private.is_conference_published(conference_id))
    or private.is_conference_admin(conference_id)
  );

-- Admin write policies (MFA-verified admins of that conference only).
do $$
declare
  t text;
begin
  foreach t in array array[
    'conference_days', 'session_types', 'tracks', 'venues', 'rooms', 'speakers',
    'sessions', 'session_speakers', 'announcements', 'resources', 'sponsors', 'information_items'
  ] loop
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (private.is_conference_admin(conference_id))',
      'Admins insert ' || t, t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (private.is_conference_admin(conference_id)) with check (private.is_conference_admin(conference_id))',
      'Admins update ' || t, t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (private.is_conference_admin(conference_id))',
      'Admins delete ' || t, t);
  end loop;
end;
$$;

-- -----------------------------------------------------------------------------
-- Policies: accounts, eligibility, administration
-- -----------------------------------------------------------------------------
create policy "Users read their own account profile"
  on public.user_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users create their own account profile"
  on public.user_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users update their own account profile"
  on public.user_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Users delete their own account profile"
  on public.user_profiles for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Admins manage registrants of their conference"
  on public.conference_registrants for all to authenticated
  using (private.is_conference_admin(conference_id))
  with check (private.is_conference_admin(conference_id));

create policy "Users read their own memberships; admins read their conference"
  on public.conference_memberships for select to authenticated
  using (user_id = (select auth.uid()) or private.is_conference_admin(conference_id));

create policy "Users read their own admin assignments"
  on public.conference_admins for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Admins read their conference audit log"
  on public.audit_log for select to authenticated
  using (conference_id is not null and private.is_conference_admin(conference_id));

-- -----------------------------------------------------------------------------
-- Policies: attendee profiles, directory, agendas
-- Owners can always read and delete their own data (including after
-- revocation, for cleanup). Creating or changing data requires current
-- eligibility. Admins get no access to these tables.
-- -----------------------------------------------------------------------------
create policy "Owners read their attendee profile"
  on public.attendee_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Eligible owners create their attendee profile"
  on public.attendee_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_eligible_attendee(conference_id));
create policy "Eligible owners update their attendee profile"
  on public.attendee_profiles for update to authenticated
  using (user_id = (select auth.uid()) and private.is_eligible_attendee(conference_id))
  with check (user_id = (select auth.uid()) and private.is_eligible_attendee(conference_id));
create policy "Owners delete their attendee profile"
  on public.attendee_profiles for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Eligible attendees read eligible, consenting attendees of the same conference"
  on public.attendee_directory for select to authenticated
  using (private.is_listed_attendee_eligible(user_id, conference_id));

create policy "Owners read their agenda"
  on public.agenda_entries for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Eligible owners add published sessions to their agenda"
  on public.agenda_entries for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.is_eligible_attendee(conference_id)
    and exists (
      select 1 from public.sessions s
      where s.id = agenda_entries.session_id
        and s.conference_id = agenda_entries.conference_id
        and s.status = 'published'
    )
  );
create policy "Owners remove entries from their agenda"
  on public.agenda_entries for delete to authenticated
  using (user_id = (select auth.uid()));
