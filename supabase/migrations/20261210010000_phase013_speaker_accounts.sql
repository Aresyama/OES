-- =============================================================================
-- Phase 013: speaker-attendee identity linking
--
-- 1. speaker_accounts: a conference-scoped association between one speaker
--    record and one account (at most one each way per conference). No client
--    table privileges: administrators (aal2) link and unlink through trusted
--    functions; the linked account reads its own association through a
--    function that requires current eligibility.
-- 2. Optional speaker identification in the attendee directory: a separate,
--    default-off consent on the association, writable only by the linked
--    account, requiring eligibility, directory participation and a published
--    speaker. Withdrawn when directory participation ends (including
--    revocation and profile deletion) and removed with the link.
-- 3. attendee_directory.speaker_id: the published speaker id of a consenting
--    linked attendee, maintained only by triggers.
--
-- Linking never creates eligibility, registrations, memberships, admin
-- assignments or any consent. create_next_conference copies no speakers and
-- therefore no associations.
-- =============================================================================

create table public.speaker_accounts (
  conference_id uuid not null references public.conferences (id) on delete cascade,
  speaker_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  directory_disclosure boolean not null default false,
  disclosure_consent_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  primary key (conference_id, speaker_id),
  constraint speaker_accounts_user_key unique (user_id, conference_id),
  constraint speaker_accounts_speaker_fkey foreign key (conference_id, speaker_id)
    references public.speakers (conference_id, id) on delete cascade
);
comment on table public.speaker_accounts is
  'Phase 013: links a speaker record to an account within one conference. No client privileges; managed through admin_link_speaker / admin_unlink_speaker and read through my_speaker_link.';
comment on column public.speaker_accounts.directory_disclosure is
  'The linked attendee chose to show in the directory that they are a speaker. Default false; never set by administrators.';

create index speaker_accounts_created_by_idx on public.speaker_accounts (created_by);

alter table public.speaker_accounts enable row level security;
revoke all on table public.speaker_accounts from anon, authenticated;

create trigger speaker_accounts_prevent_conference_change
  before update of conference_id on public.speaker_accounts
  for each row execute function private.prevent_conference_change();

-- Consent timestamp is maintained here, never by callers.
create function private.maintain_speaker_disclosure()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.directory_disclosure then
    if tg_op = 'INSERT' or not old.directory_disclosure then
      new.disclosure_consent_at := pg_catalog.now();
    else
      new.disclosure_consent_at := old.disclosure_consent_at;
    end if;
  else
    new.disclosure_consent_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.maintain_speaker_disclosure() from public;

create trigger speaker_accounts_maintain_disclosure
  before insert or update on public.speaker_accounts
  for each row execute function private.maintain_speaker_disclosure();

-- -----------------------------------------------------------------------------
-- Directory projection: published speaker id of consenting linked attendees.
-- -----------------------------------------------------------------------------
alter table public.attendee_directory add column speaker_id uuid;
alter table public.attendee_directory
  add constraint attendee_directory_speaker_fkey foreign key (conference_id, speaker_id)
  references public.speakers (conference_id, id) on delete set null (speaker_id);
create index attendee_directory_speaker_idx on public.attendee_directory (conference_id, speaker_id);
comment on column public.attendee_directory.speaker_id is
  'Published speaker record of this attendee, present only while the attendee chose to show it. Maintained by triggers.';
grant select (speaker_id) on table public.attendee_directory to authenticated;

create function private.directory_speaker_id(p_conference_id uuid, p_user_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select sa.speaker_id
  from public.speaker_accounts sa
  join public.speakers s on s.conference_id = sa.conference_id and s.id = sa.speaker_id
  where sa.conference_id = p_conference_id
    and sa.user_id = p_user_id
    and sa.directory_disclosure
    and s.status = 'published';
$$;
revoke all on function private.directory_speaker_id(uuid, uuid) from public, anon, authenticated, service_role;

create function private.refresh_directory_speaker(p_conference_id uuid, p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.attendee_directory d
  set speaker_id = private.directory_speaker_id(d.conference_id, d.user_id)
  where d.conference_id = p_conference_id
    and d.user_id = p_user_id
    and d.speaker_id is distinct from private.directory_speaker_id(d.conference_id, d.user_id);
$$;
revoke all on function private.refresh_directory_speaker(uuid, uuid) from public, anon, authenticated, service_role;

-- New directory rows (first opt-in or re-opt-in) compute the value themselves.
create function private.set_directory_speaker()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.speaker_id := private.directory_speaker_id(new.conference_id, new.user_id);
  return new;
end;
$$;
revoke all on function private.set_directory_speaker() from public;

create trigger attendee_directory_set_speaker
  before insert on public.attendee_directory
  for each row execute function private.set_directory_speaker();

-- Association changes (link, consent, unlink) update the projection.
create function private.speaker_accounts_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.conference_id, 'speaker.account_linked', 'speaker', new.speaker_id, '{}'::jsonb);
    perform private.refresh_directory_speaker(new.conference_id, new.user_id);
  elsif tg_op = 'DELETE' then
    perform private.write_audit(old.conference_id, 'speaker.account_unlinked', 'speaker', old.speaker_id, '{}'::jsonb);
    perform private.refresh_directory_speaker(old.conference_id, old.user_id);
  else
    -- Consent changes are the attendee's own choice and are not audited for administrators.
    perform private.refresh_directory_speaker(new.conference_id, new.user_id);
  end if;
  return null;
end;
$$;
revoke all on function private.speaker_accounts_changed() from public;

create trigger speaker_accounts_changed
  after insert or update or delete on public.speaker_accounts
  for each row execute function private.speaker_accounts_changed();

-- Publishing or unpublishing a linked speaker shows or hides the badge.
create function private.speaker_publication_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if new.status is distinct from old.status then
    select sa.user_id into v_user from public.speaker_accounts sa
    where sa.conference_id = new.conference_id and sa.speaker_id = new.id;
    if v_user is not null then
      perform private.refresh_directory_speaker(new.conference_id, v_user);
    end if;
  end if;
  return null;
end;
$$;
revoke all on function private.speaker_publication_changed() from public;

create trigger speakers_refresh_directory_speaker
  after update of status on public.speakers
  for each row execute function private.speaker_publication_changed();

-- Ending directory participation (withdrawal, revocation reset, profile
-- deletion) withdraws speaker identification too, so rejoining never
-- restores it without a new choice.
create function private.reset_speaker_disclosure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.speaker_accounts sa set directory_disclosure = false
    where sa.conference_id = old.conference_id and sa.user_id = old.user_id and sa.directory_disclosure;
    return null;
  end if;
  if not new.directory_opt_in then
    update public.speaker_accounts sa set directory_disclosure = false
    where sa.conference_id = new.conference_id and sa.user_id = new.user_id and sa.directory_disclosure;
  end if;
  return null;
end;
$$;
revoke all on function private.reset_speaker_disclosure() from public;

create trigger attendee_profiles_reset_speaker_disclosure
  after update of directory_opt_in or delete on public.attendee_profiles
  for each row execute function private.reset_speaker_disclosure();

-- Revocation also withdraws it directly (covers accounts without a profile).
create function private.reset_speaker_disclosure_on_revocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'conference_registrants' then
    if new.registration_status = 'revoked' and old.registration_status is distinct from 'revoked' then
      update public.speaker_accounts sa set directory_disclosure = false
      from public.conference_memberships m
      where m.registrant_id = new.id and sa.conference_id = m.conference_id and sa.user_id = m.user_id
        and sa.directory_disclosure;
    end if;
    return null;
  end if;
  if tg_op = 'DELETE' then
    update public.speaker_accounts sa set directory_disclosure = false
    where sa.conference_id = old.conference_id and sa.user_id = old.user_id and sa.directory_disclosure;
  elsif new.status = 'revoked' and old.status is distinct from 'revoked' then
    update public.speaker_accounts sa set directory_disclosure = false
    where sa.conference_id = new.conference_id and sa.user_id = new.user_id and sa.directory_disclosure;
  end if;
  return null;
end;
$$;
revoke all on function private.reset_speaker_disclosure_on_revocation() from public;

create trigger conference_registrants_reset_speaker_disclosure
  after update of registration_status on public.conference_registrants
  for each row execute function private.reset_speaker_disclosure_on_revocation();
create trigger conference_memberships_reset_speaker_disclosure
  after update of status or delete on public.conference_memberships
  for each row execute function private.reset_speaker_disclosure_on_revocation();

-- -----------------------------------------------------------------------------
-- Administrator operations (aal2 administrators of the conference only).
-- Errors carry a machine-readable reason in HINT. Results contain the
-- registration name and email administrators can already read, never
-- account ids, attendee profiles, agendas or consent.
-- -----------------------------------------------------------------------------

-- Verified, currently eligible attendees, found by name or email search.
create function private.admin_find_speaker_link_candidates(p_conference_id uuid, p_search text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := pg_catalog.btrim(coalesce(p_search, ''));
  v_pattern text;
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501', hint = 'not_authorized';
  end if;
  if pg_catalog.char_length(v_search) < 2 or pg_catalog.char_length(v_search) > 200 then
    return '[]'::jsonb;
  end if;
  v_pattern := '%' || pg_catalog.replace(pg_catalog.replace(pg_catalog.replace(pg_catalog.lower(v_search), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return coalesce((
    select pg_catalog.jsonb_agg(c order by c ->> 'name', c ->> 'email')
    from (
      select pg_catalog.jsonb_build_object(
        'registrant_id', r.id,
        'name', coalesce(r.full_name, nullif(pg_catalog.btrim(coalesce(r.first_name, '') || ' ' || coalesce(r.last_name, '')), '')),
        'email', r.registration_email,
        'linked_speaker_id', sa.speaker_id) as c
      from public.conference_registrants r
      join public.conference_memberships m on m.registrant_id = r.id and m.conference_id = r.conference_id
      left join public.speaker_accounts sa on sa.conference_id = m.conference_id and sa.user_id = m.user_id
      where r.conference_id = p_conference_id
        and m.status = 'active'
        and m.verified_at is not null
        and private.user_is_eligible(m.user_id, p_conference_id)
        and (pg_catalog.lower(coalesce(r.full_name, '') || ' ' || coalesce(r.first_name, '') || ' ' || coalesce(r.last_name, '')) like v_pattern
             or r.normalized_email like v_pattern)
      limit 25
    ) found
  ), '[]'::jsonb);
end;
$$;

-- Current links of the conference.
create function private.admin_list_speaker_links(p_conference_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501', hint = 'not_authorized';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'speaker_id', sa.speaker_id,
      'linked_at', sa.created_at,
      'registrant_id', r.id,
      'name', coalesce(r.full_name, nullif(pg_catalog.btrim(coalesce(r.first_name, '') || ' ' || coalesce(r.last_name, '')), '')),
      'email', r.registration_email,
      'eligible', private.user_is_eligible(sa.user_id, sa.conference_id)) order by sa.created_at)
    from public.speaker_accounts sa
    left join public.conference_memberships m on m.conference_id = sa.conference_id and m.user_id = sa.user_id
    left join public.conference_registrants r on r.id = m.registrant_id and r.conference_id = m.conference_id
    where sa.conference_id = p_conference_id
  ), '[]'::jsonb);
end;
$$;

create function private.admin_link_speaker(p_conference_id uuid, p_speaker_id uuid, p_registrant_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_link public.speaker_accounts;
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501', hint = 'not_authorized';
  end if;
  -- One linking change at a time per conference.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('speaker_accounts:' || p_conference_id::text, 0));

  perform 1 from public.speakers s where s.id = p_speaker_id and s.conference_id = p_conference_id for update;
  if not found then
    raise exception 'Speaker not found in this conference' using errcode = 'P0002', hint = 'speaker_not_found';
  end if;

  select m.user_id into v_user
  from public.conference_registrants r
  join public.conference_memberships m on m.registrant_id = r.id and m.conference_id = r.conference_id
  where r.id = p_registrant_id
    and r.conference_id = p_conference_id
    and m.status = 'active'
    and m.verified_at is not null;
  if v_user is null or not private.user_is_eligible(v_user, p_conference_id) then
    raise exception 'Choose a verified, currently eligible attendee of this conference' using errcode = '22023', hint = 'attendee_not_eligible';
  end if;

  if exists (select 1 from public.speaker_accounts sa where sa.conference_id = p_conference_id and sa.speaker_id = p_speaker_id) then
    raise exception 'This speaker is already linked to an account. Remove that link first.' using errcode = '23505', hint = 'speaker_already_linked';
  end if;
  if exists (select 1 from public.speaker_accounts sa where sa.conference_id = p_conference_id and sa.user_id = v_user) then
    raise exception 'This attendee is already linked to another speaker. Remove that link first.' using errcode = '23505', hint = 'account_already_linked';
  end if;

  insert into public.speaker_accounts (conference_id, speaker_id, user_id, created_by)
  values (p_conference_id, p_speaker_id, v_user, (select auth.uid()))
  returning * into v_link;

  return pg_catalog.jsonb_build_object('speaker_id', v_link.speaker_id, 'registrant_id', p_registrant_id, 'linked_at', v_link.created_at);
end;
$$;

-- p_linked_at: the link the administrator reviewed; a different link is never removed.
create function private.admin_unlink_speaker(p_conference_id uuid, p_speaker_id uuid, p_linked_at timestamptz)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_link public.speaker_accounts;
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501', hint = 'not_authorized';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('speaker_accounts:' || p_conference_id::text, 0));
  select * into v_link from public.speaker_accounts sa
  where sa.conference_id = p_conference_id and sa.speaker_id = p_speaker_id for update;
  if not found or v_link.created_at is distinct from p_linked_at then
    raise exception 'The link changed. Reload and review it again.' using errcode = '40001', hint = 'link_changed';
  end if;
  delete from public.speaker_accounts sa where sa.conference_id = p_conference_id and sa.speaker_id = p_speaker_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Linked attendee operations
-- -----------------------------------------------------------------------------

-- The caller's own association, only while they are an eligible attendee.
-- The speaker id is returned only while the speaker record is published.
create function private.my_speaker_link(p_conference_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_link public.speaker_accounts;
  v_published boolean;
begin
  if (select auth.uid()) is null or not private.user_is_eligible((select auth.uid()), p_conference_id) then
    return null;
  end if;
  select * into v_link from public.speaker_accounts sa
  where sa.conference_id = p_conference_id and sa.user_id = (select auth.uid());
  if not found then
    return null;
  end if;
  select s.status = 'published' into v_published from public.speakers s
  where s.conference_id = v_link.conference_id and s.id = v_link.speaker_id;
  return pg_catalog.jsonb_build_object(
    'speaker_id', case when v_published then v_link.speaker_id end,
    'published', coalesce(v_published, false),
    'directory_disclosure', v_link.directory_disclosure);
end;
$$;

-- Enabling requires eligibility, a link, a published speaker and directory
-- participation; withdrawing only requires the caller's own link.
create function private.set_speaker_directory_disclosure(p_conference_id uuid, p_enabled boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_link public.speaker_accounts;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = '42501', hint = 'not_authorized';
  end if;
  select * into v_link from public.speaker_accounts sa
  where sa.conference_id = p_conference_id and sa.user_id = v_user for update;
  if not found then
    if coalesce(p_enabled, false) then
      raise exception 'Your account is not linked to a speaker' using errcode = '42501', hint = 'not_linked';
    end if;
    return false;
  end if;

  if not coalesce(p_enabled, false) then
    update public.speaker_accounts sa set directory_disclosure = false
    where sa.conference_id = p_conference_id and sa.user_id = v_user and sa.directory_disclosure;
    return false;
  end if;

  if not private.user_is_eligible(v_user, p_conference_id) then
    raise exception 'Only verified attendees can use this setting' using errcode = '42501', hint = 'not_eligible';
  end if;
  if not exists (select 1 from public.speakers s
                 where s.conference_id = p_conference_id and s.id = v_link.speaker_id and s.status = 'published') then
    raise exception 'Your speaker profile is not published yet' using errcode = '22023', hint = 'speaker_unpublished';
  end if;
  if not exists (select 1 from public.attendee_profiles p
                 where p.conference_id = p_conference_id and p.user_id = v_user and p.directory_opt_in) then
    raise exception 'Include your profile in the attendee directory first' using errcode = '22023', hint = 'directory_required';
  end if;

  update public.speaker_accounts sa set directory_disclosure = true
  where sa.conference_id = p_conference_id and sa.user_id = v_user and not sa.directory_disclosure;
  return true;
end;
$$;

revoke all on function private.admin_find_speaker_link_candidates(uuid, text) from public;
revoke all on function private.admin_list_speaker_links(uuid) from public;
revoke all on function private.admin_link_speaker(uuid, uuid, uuid) from public;
revoke all on function private.admin_unlink_speaker(uuid, uuid, timestamptz) from public;
revoke all on function private.my_speaker_link(uuid) from public;
revoke all on function private.set_speaker_directory_disclosure(uuid, boolean) from public;
grant execute on function private.admin_find_speaker_link_candidates(uuid, text) to authenticated;
grant execute on function private.admin_list_speaker_links(uuid) to authenticated;
grant execute on function private.admin_link_speaker(uuid, uuid, uuid) to authenticated;
grant execute on function private.admin_unlink_speaker(uuid, uuid, timestamptz) to authenticated;
grant execute on function private.my_speaker_link(uuid) to authenticated;
grant execute on function private.set_speaker_directory_disclosure(uuid, boolean) to authenticated;

-- Public invoker wrappers (authenticated only).
create function public.admin_find_speaker_link_candidates(p_conference_id uuid, p_search text)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.admin_find_speaker_link_candidates(p_conference_id, p_search); $$;
create function public.admin_list_speaker_links(p_conference_id uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.admin_list_speaker_links(p_conference_id); $$;
create function public.admin_link_speaker(p_conference_id uuid, p_speaker_id uuid, p_registrant_id uuid)
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select private.admin_link_speaker(p_conference_id, p_speaker_id, p_registrant_id); $$;
create function public.admin_unlink_speaker(p_conference_id uuid, p_speaker_id uuid, p_linked_at timestamptz)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.admin_unlink_speaker(p_conference_id, p_speaker_id, p_linked_at); $$;
create function public.my_speaker_link(p_conference_id uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.my_speaker_link(p_conference_id); $$;
create function public.set_speaker_directory_disclosure(p_conference_id uuid, p_enabled boolean)
returns boolean language sql volatile security invoker set search_path = ''
as $$ select private.set_speaker_directory_disclosure(p_conference_id, p_enabled); $$;

revoke all on function public.admin_find_speaker_link_candidates(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_list_speaker_links(uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_link_speaker(uuid, uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_unlink_speaker(uuid, uuid, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.my_speaker_link(uuid) from public, anon, authenticated, service_role;
revoke all on function public.set_speaker_directory_disclosure(uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.admin_find_speaker_link_candidates(uuid, text) to authenticated;
grant execute on function public.admin_list_speaker_links(uuid) to authenticated;
grant execute on function public.admin_link_speaker(uuid, uuid, uuid) to authenticated;
grant execute on function public.admin_unlink_speaker(uuid, uuid, timestamptz) to authenticated;
grant execute on function public.my_speaker_link(uuid) to authenticated;
grant execute on function public.set_speaker_directory_disclosure(uuid, boolean) to authenticated;
