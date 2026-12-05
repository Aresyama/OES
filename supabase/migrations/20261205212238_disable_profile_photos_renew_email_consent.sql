-- =============================================================================
-- Phase 009
-- 1. Profile photographs are disabled until secure photo storage exists:
--    ordinary clients can no longer insert or update attendee_profiles.photo_url,
--    and the unused attendee_directory.photo_url column is no longer readable.
--    Existing values are kept (none existed when this was applied); owners can
--    still read their own profile row.
-- 2. Changing or clearing the contact email turns contact-email sharing off, so
--    a replacement address is never published without a new explicit consent.
-- =============================================================================
revoke insert (photo_url), update (photo_url) on table public.attendee_profiles from authenticated;
revoke select (photo_url) on table public.attendee_directory from authenticated;

create or replace function private.maintain_directory_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.directory_opt_in or new.public_email is null then
    new.show_public_email := false;
  end if;

  if tg_op = 'UPDATE' and new.public_email is distinct from old.public_email then
    new.show_public_email := false;
  end if;

  if new.directory_opt_in then
    if tg_op = 'INSERT' or not old.directory_opt_in then
      new.directory_consent_at := pg_catalog.now();
    else
      new.directory_consent_at := old.directory_consent_at;
    end if;
  else
    new.directory_consent_at := null;
  end if;
  return new;
end;
$$;
