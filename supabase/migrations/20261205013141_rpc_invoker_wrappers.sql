-- Keep privileged (SECURITY DEFINER) logic in the unexposed private schema; the
-- Data API exposes only thin SECURITY INVOKER wrappers. Behavior and grants are
-- unchanged: authenticated only.
alter function public.verify_conference_membership(uuid) set schema private;
alter function public.withdraw_directory_consent(uuid) set schema private;

create function public.verify_conference_membership(p_conference_id uuid)
returns text
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.verify_conference_membership(p_conference_id);
$$;

create function public.withdraw_directory_consent(p_conference_id uuid)
returns void
language sql
volatile
security invoker
set search_path = ''
as $$
  select private.withdraw_directory_consent(p_conference_id);
$$;

revoke all on function public.verify_conference_membership(uuid) from public, anon, authenticated, service_role;
revoke all on function public.withdraw_directory_consent(uuid) from public, anon, authenticated, service_role;
grant execute on function public.verify_conference_membership(uuid) to authenticated;
grant execute on function public.withdraw_directory_consent(uuid) to authenticated;
