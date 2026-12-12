-- =============================================================================
-- Phase 015A.1: Saved People and private networking notes.
--
-- 1. public.saved_contacts: one row per (conference, owner account, saved
--    directory listing) with an optional private plain-text note (1-1000
--    characters) and a note version for optimistic concurrency. No profile
--    data is copied: attendee details are always read from the consented
--    attendee_directory projection. RLS is enabled with no policies and no
--    client privileges; every operation goes through the functions below.
-- 2. Lifecycle: the saved listing is referenced through a composite foreign
--    key to attendee_directory with ON DELETE CASCADE. A directory row
--    disappears when its owner withdraws from the directory, deletes the
--    profile or account, or when the registration or membership is revoked or
--    removed (Phase 012 trigger resets participation). The saved entry and
--    its note are then deleted permanently, so rejoining never restores them.
--    A save locks the listing (FOR KEY SHARE) so a concurrent withdrawal
--    either waits and then removes the new entry, or wins and the save fails.
-- 3. Access: list, save, remove and note editing require the caller's current
--    eligibility and an open directory, and only cover listings that are still
--    visible (listed attendee currently eligible). Temporary directory closure
--    hides but keeps entries. clear_saved_contacts works for the owner in any
--    state (also after revocation and for archived conferences).
-- 4. Owners only: administrators have no path to saved lists or notes, nothing
--    is audited (notes never reach audit_log), and the listed attendee cannot
--    learn who saved them or how many did.
-- 5. my_conference_data() gains saved_contact_count (return type change:
--    both functions are recreated with their grants).
-- =============================================================================

-- attendee_directory: the composite key the saved entries reference. It
-- replaces the equivalent non-unique index (the primary key already makes
-- the pair unique).
alter table public.attendee_directory
  add constraint attendee_directory_conference_profile_key unique (conference_id, attendee_profile_id);
drop index public.attendee_directory_profile_idx;

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------
create table public.saved_contacts (
  conference_id uuid not null references public.conferences (id) on delete cascade,
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  target_profile_id uuid not null,
  note text,
  note_version integer not null default 0 check (note_version >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (conference_id, owner_user_id, target_profile_id),
  constraint saved_contacts_target_fkey foreign key (conference_id, target_profile_id)
    references public.attendee_directory (conference_id, attendee_profile_id) on delete cascade,
  -- Plain text only: no control characters other than tab and line breaks.
  constraint saved_contacts_note_check check (
    note is null or (
      pg_catalog.char_length(note) between 1 and 1000
      and pg_catalog.btrim(note, E' \t\r\n') <> ''
      and note !~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]'
    )
  )
);
comment on table public.saved_contacts is
  'Saved People: an attendee''s private list of directory listings they saved in one conference, with an optional private note. Owner-only through functions; no client privileges; removed with the listing.';
comment on column public.saved_contacts.note is
  'Private plain-text networking note (max 1000 characters). Never logged or audited.';
comment on column public.saved_contacts.note_version is
  'Increments on every note change; note writes must name the version they edit.';

create index saved_contacts_owner_idx on public.saved_contacts (owner_user_id);
create index saved_contacts_target_idx on public.saved_contacts (conference_id, target_profile_id);

alter table public.saved_contacts enable row level security;
revoke all on table public.saved_contacts from public, anon, authenticated;

create trigger saved_contacts_set_updated_at
  before update on public.saved_contacts
  for each row execute function private.set_updated_at();

-- Ownership, conference and target never change; nobody saves their own listing.
create function private.guard_saved_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if (new.conference_id, new.owner_user_id, new.target_profile_id)
       is distinct from (old.conference_id, old.owner_user_id, old.target_profile_id) then
      raise exception 'Saved entries cannot be reassigned' using errcode = '42501', hint = 'immutable';
    end if;
    return new;
  end if;
  if exists (
    select 1 from public.attendee_directory d
    where d.conference_id = new.conference_id
      and d.attendee_profile_id = new.target_profile_id
      and d.user_id = new.owner_user_id
  ) then
    raise exception 'You cannot save your own profile' using errcode = '22023', hint = 'cannot_save_self';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_saved_contact() from public, anon, authenticated, service_role;

create trigger saved_contacts_guard
  before insert or update on public.saved_contacts
  for each row execute function private.guard_saved_contact();

-- -----------------------------------------------------------------------------
-- 2. Helpers
-- -----------------------------------------------------------------------------
-- Ordinary access: signed in, currently eligible, directory open.
create function private.require_saved_contacts_access(p_conference_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or not private.user_is_eligible(v_user, p_conference_id) then
    raise exception 'Only verified attendees can use Saved People' using errcode = '42501', hint = 'not_eligible';
  end if;
  if not private.is_directory_open(p_conference_id) then
    raise exception 'The attendee directory is closed' using errcode = '42501', hint = 'directory_closed';
  end if;
  return v_user;
end;
$$;

-- A listing the caller may see: in the directory of this conference and its
-- attendee still eligible. Returns the listed account id (internal only).
create function private.visible_listing_user(p_conference_id uuid, p_profile_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.user_id from public.attendee_directory d
  where d.conference_id = p_conference_id
    and d.attendee_profile_id = p_profile_id
    and private.user_is_eligible(d.user_id, p_conference_id);
$$;

revoke all on function private.require_saved_contacts_access(uuid) from public, anon, authenticated, service_role;
revoke all on function private.visible_listing_user(uuid, uuid) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. Owner operations
-- -----------------------------------------------------------------------------
-- The caller's visible saved entries (listing id and own note only).
create function private.list_saved_contacts(p_conference_id uuid)
returns table (attendee_profile_id uuid, note text, note_version integer, saved_at timestamptz, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_saved_contacts_access(p_conference_id);
begin
  return query
  select s.target_profile_id, s.note, s.note_version, s.created_at, s.updated_at
  from public.saved_contacts s
  join public.attendee_directory d
    on d.conference_id = s.conference_id and d.attendee_profile_id = s.target_profile_id
  where s.conference_id = p_conference_id
    and s.owner_user_id = v_user
    and private.user_is_eligible(d.user_id, p_conference_id);
end;
$$;

-- Saves a visible listing. Idempotent: saving again returns the existing entry.
create function private.save_contact(p_conference_id uuid, p_attendee_profile_id uuid)
returns table (attendee_profile_id uuid, note text, note_version integer, saved_at timestamptz, updated_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_saved_contacts_access(p_conference_id);
  v_target uuid;
begin
  -- Lock the listing so a concurrent withdrawal cannot slip between the
  -- check and the insert (it waits, then removes this entry by cascade).
  select d.user_id into v_target from public.attendee_directory d
  where d.conference_id = p_conference_id and d.attendee_profile_id = p_attendee_profile_id
  for key share;
  if v_target is null or not private.user_is_eligible(v_target, p_conference_id) then
    raise exception 'This profile is not available in the attendee directory' using errcode = 'P0002', hint = 'unavailable';
  end if;
  if v_target = v_user then
    raise exception 'You cannot save your own profile' using errcode = '22023', hint = 'cannot_save_self';
  end if;

  insert into public.saved_contacts (conference_id, owner_user_id, target_profile_id)
  values (p_conference_id, v_user, p_attendee_profile_id)
  on conflict do nothing;

  return query
  select s.target_profile_id, s.note, s.note_version, s.created_at, s.updated_at
  from public.saved_contacts s
  where s.conference_id = p_conference_id and s.owner_user_id = v_user and s.target_profile_id = p_attendee_profile_id;
end;
$$;

-- Removes one saved entry and its note. With p_expected_note_version, a note
-- changed elsewhere since the caller loaded it is not deleted (note_conflict).
-- Returns false when the entry did not exist.
create function private.remove_saved_contact(p_conference_id uuid, p_attendee_profile_id uuid, p_expected_note_version integer)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_saved_contacts_access(p_conference_id);
  v_version integer;
begin
  select s.note_version into v_version from public.saved_contacts s
  where s.conference_id = p_conference_id and s.owner_user_id = v_user and s.target_profile_id = p_attendee_profile_id
  for update;
  if not found then
    return false;
  end if;
  if p_expected_note_version is not null and v_version <> p_expected_note_version then
    raise exception 'Your note was changed on another device' using errcode = '40001', hint = 'note_conflict';
  end if;
  delete from public.saved_contacts s
  where s.conference_id = p_conference_id and s.owner_user_id = v_user and s.target_profile_id = p_attendee_profile_id;
  return true;
end;
$$;

-- Creates, replaces or (with empty text) deletes the private note of a saved
-- entry. p_expected_version must equal the stored note_version.
create function private.set_saved_contact_note(
  p_conference_id uuid, p_attendee_profile_id uuid, p_note text, p_expected_version integer)
returns table (attendee_profile_id uuid, note text, note_version integer, saved_at timestamptz, updated_at timestamptz)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_saved_contacts_access(p_conference_id);
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, ''), E' \t\r\n'), '');
  v_version integer;
begin
  if v_note is not null and pg_catalog.char_length(v_note) > 1000 then
    raise exception 'Notes can be at most 1,000 characters' using errcode = '22001', hint = 'note_too_long';
  end if;
  if v_note ~ '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]' then
    raise exception 'Notes must be plain text' using errcode = '22023', hint = 'note_invalid';
  end if;
  if private.visible_listing_user(p_conference_id, p_attendee_profile_id) is null then
    raise exception 'This profile is not available in the attendee directory' using errcode = 'P0002', hint = 'unavailable';
  end if;
  select s.note_version into v_version from public.saved_contacts s
  where s.conference_id = p_conference_id and s.owner_user_id = v_user and s.target_profile_id = p_attendee_profile_id
  for update;
  if not found then
    raise exception 'Save this person before adding a note' using errcode = 'P0002', hint = 'not_saved';
  end if;
  if p_expected_version is null or v_version <> p_expected_version then
    raise exception 'Your note was changed on another device' using errcode = '40001', hint = 'note_conflict';
  end if;

  update public.saved_contacts s
  set note = v_note, note_version = s.note_version + 1
  where s.conference_id = p_conference_id and s.owner_user_id = v_user and s.target_profile_id = p_attendee_profile_id;

  return query
  select s.target_profile_id, s.note, s.note_version, s.created_at, s.updated_at
  from public.saved_contacts s
  where s.conference_id = p_conference_id and s.owner_user_id = v_user and s.target_profile_id = p_attendee_profile_id;
end;
$$;

-- Owner cleanup: deletes all of the caller's saved entries and notes in one
-- conference. Requires only sign-in (works after revocation, while the
-- directory is closed and for archived conferences). Returns the count.
create function private.clear_saved_contacts(p_conference_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_count integer;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = '42501', hint = 'not_authorized';
  end if;
  delete from public.saved_contacts s where s.conference_id = p_conference_id and s.owner_user_id = v_user;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.list_saved_contacts(uuid) from public, anon, authenticated, service_role;
revoke all on function private.save_contact(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function private.remove_saved_contact(uuid, uuid, integer) from public, anon, authenticated, service_role;
revoke all on function private.set_saved_contact_note(uuid, uuid, text, integer) from public, anon, authenticated, service_role;
revoke all on function private.clear_saved_contacts(uuid) from public, anon, authenticated, service_role;
grant execute on function private.list_saved_contacts(uuid) to authenticated;
grant execute on function private.save_contact(uuid, uuid) to authenticated;
grant execute on function private.remove_saved_contact(uuid, uuid, integer) to authenticated;
grant execute on function private.set_saved_contact_note(uuid, uuid, text, integer) to authenticated;
grant execute on function private.clear_saved_contacts(uuid) to authenticated;

-- Public invoker wrappers (authenticated only).
create function public.list_saved_contacts(p_conference_id uuid)
returns table (attendee_profile_id uuid, note text, note_version integer, saved_at timestamptz, updated_at timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from private.list_saved_contacts(p_conference_id); $$;
create function public.save_contact(p_conference_id uuid, p_attendee_profile_id uuid)
returns table (attendee_profile_id uuid, note text, note_version integer, saved_at timestamptz, updated_at timestamptz)
language sql volatile security invoker set search_path = ''
as $$ select * from private.save_contact(p_conference_id, p_attendee_profile_id); $$;
create function public.remove_saved_contact(p_conference_id uuid, p_attendee_profile_id uuid, p_expected_note_version integer default null)
returns boolean
language sql volatile security invoker set search_path = ''
as $$ select private.remove_saved_contact(p_conference_id, p_attendee_profile_id, p_expected_note_version); $$;
create function public.set_saved_contact_note(p_conference_id uuid, p_attendee_profile_id uuid, p_note text, p_expected_version integer)
returns table (attendee_profile_id uuid, note text, note_version integer, saved_at timestamptz, updated_at timestamptz)
language sql volatile security invoker set search_path = ''
as $$ select * from private.set_saved_contact_note(p_conference_id, p_attendee_profile_id, p_note, p_expected_version); $$;
create function public.clear_saved_contacts(p_conference_id uuid)
returns integer
language sql volatile security invoker set search_path = ''
as $$ select private.clear_saved_contacts(p_conference_id); $$;

revoke all on function public.list_saved_contacts(uuid) from public, anon, authenticated, service_role;
revoke all on function public.save_contact(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.remove_saved_contact(uuid, uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.set_saved_contact_note(uuid, uuid, text, integer) from public, anon, authenticated, service_role;
revoke all on function public.clear_saved_contacts(uuid) from public, anon, authenticated, service_role;
grant execute on function public.list_saved_contacts(uuid) to authenticated;
grant execute on function public.save_contact(uuid, uuid) to authenticated;
grant execute on function public.remove_saved_contact(uuid, uuid, integer) to authenticated;
grant execute on function public.set_saved_contact_note(uuid, uuid, text, integer) to authenticated;
grant execute on function public.clear_saved_contacts(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Your conference data: saved entry counts
-- -----------------------------------------------------------------------------
drop function public.my_conference_data();
drop function private.my_conference_data();

create function private.my_conference_data()
returns table (
  conference_id uuid, conference_name text, conference_status text,
  has_profile boolean, directory_listed boolean, email_shared boolean, agenda_count integer,
  saved_contact_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select p.conference_id from public.attendee_profiles p where p.user_id = (select auth.uid())
    union
    select a.conference_id from public.agenda_entries a where a.user_id = (select auth.uid())
    union
    select s.conference_id from public.saved_contacts s where s.owner_user_id = (select auth.uid())
  )
  select c.id, c.name, c.status,
    p.id is not null,
    coalesce(p.directory_opt_in, false),
    coalesce(p.show_public_email, false),
    (select pg_catalog.count(*)::integer from public.agenda_entries a
      where a.conference_id = c.id and a.user_id = (select auth.uid())),
    (select pg_catalog.count(*)::integer from public.saved_contacts s
      where s.conference_id = c.id and s.owner_user_id = (select auth.uid()))
  from mine
  join public.conferences c on c.id = mine.conference_id
  left join public.attendee_profiles p on p.conference_id = c.id and p.user_id = (select auth.uid())
  order by c.start_date desc nulls last, c.name;
$$;
revoke all on function private.my_conference_data() from public, anon, authenticated, service_role;
grant execute on function private.my_conference_data() to authenticated;

create function public.my_conference_data()
returns table (
  conference_id uuid, conference_name text, conference_status text,
  has_profile boolean, directory_listed boolean, email_shared boolean, agenda_count integer,
  saved_contact_count integer)
language sql stable security invoker set search_path = ''
as $$ select * from private.my_conference_data(); $$;
revoke all on function public.my_conference_data() from public, anon, authenticated, service_role;
grant execute on function public.my_conference_data() to authenticated;
