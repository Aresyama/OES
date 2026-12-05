-- =============================================================================
-- Phase 008: contact-email sharing exists only together with directory
-- participation and a contact email. Turning directory participation off by
-- any path (ordinary update, withdraw_directory_consent) or clearing the
-- contact email also turns email sharing off, so re-enabling the directory
-- never restores email sharing without a new explicit choice.
-- =============================================================================
create or replace function private.maintain_directory_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.directory_opt_in or new.public_email is null then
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
