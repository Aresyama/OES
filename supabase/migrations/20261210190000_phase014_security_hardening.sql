-- =============================================================================
-- Phase 014: security hardening.
--
-- 1. Administrator MFA age. Administrator authorization (private.has_mfa, used
--    by is_conference_admin and conference creation) now also requires that
--    the session's MFA verification (JWT `amr` entry for totp, phone or
--    webauthn) happened within private.admin_mfa_max_age() (8 hours). After
--    that the database refuses administrator operations until the
--    administrator verifies their authenticator again. Attendee access is
--    unaffected.
--
-- 2. Trusted file validation. A pending upload can be finalized only after
--    the `validate-conference-asset` Edge Function has read the stored bytes
--    and recorded a passing result through service_record_asset_validation,
--    which only the service role can execute. The result is bound to the
--    exact Storage object (objects.id), so replacing the object afterwards
--    invalidates it. Files that fail are never signed or attached. Existing
--    ready files are marked legacy_unverified: they stay published where
--    already used and can be checked again by an administrator; a failed
--    re-check stops public signing.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Administrator MFA age
-- -----------------------------------------------------------------------------
create function private.admin_mfa_max_age()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '8 hours' $$;

create or replace function private.has_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    and exists (
      select 1
      from pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof((select auth.jwt()) -> 'amr') = 'array'
             then (select auth.jwt()) -> 'amr' else '[]'::jsonb end) as m
      where m ->> 'method' in ('totp', 'phone', 'webauthn')
        and (m ->> 'timestamp') ~ '^[0-9]{1,12}$'
        and pg_catalog.to_timestamp((m ->> 'timestamp')::double precision)
              > pg_catalog.now() - private.admin_mfa_max_age()
    );
$$;
comment on function private.has_mfa() is
  'True when the session is aal2 AND its MFA verification is newer than admin_mfa_max_age(). Reads only verified JWT claims.';

revoke all on function private.admin_mfa_max_age() from public;
grant execute on function private.admin_mfa_max_age() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Trusted file validation
-- -----------------------------------------------------------------------------
alter table public.conference_assets
  add column validation_status text not null default 'unchecked'
    check (validation_status in ('unchecked', 'passed', 'failed', 'legacy_unverified')),
  add column validated_object_id uuid,
  add column validated_at timestamptz,
  add column validation_error text check (validation_error is null or validation_error ~ '^[a-z_]{1,40}$'),
  add column content_sha256 text check (content_sha256 is null or content_sha256 ~ '^[0-9a-f]{64}$');

-- Files finalized before trusted validation existed: kept usable, clearly marked.
update public.conference_assets set validation_status = 'legacy_unverified' where status = 'ready';

alter table public.conference_assets
  add constraint conference_assets_ready_checked check (status = 'pending' or validation_status <> 'unchecked'),
  add constraint conference_assets_passed_bound check (validation_status <> 'passed' or (validated_object_id is not null and validated_at is not null));

comment on column public.conference_assets.validation_status is
  'unchecked (not yet inspected), passed / failed (trusted server inspection of the stored bytes), legacy_unverified (finalized before Phase 014).';

-- What the trusted validator may inspect: resolved from the asset record, for a
-- current MFA-verified administrator of the asset's conference. The caller
-- supplies only the asset id; the storage path always comes from the record.
create function private.admin_asset_validation_target(p_asset_id uuid)
returns table (
  asset_id uuid, conference_id uuid, kind text, mime_type text, byte_size integer, storage_path text,
  status text, validation_status text, object_id uuid, object_size bigint, object_mimetype text, actor_user_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_asset public.conference_assets;
begin
  select * into v_asset from public.conference_assets a where a.id = p_asset_id;
  if not found or not private.is_conference_admin(v_asset.conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  return query
  select v_asset.id, v_asset.conference_id, v_asset.kind, v_asset.mime_type, v_asset.byte_size, v_asset.storage_path,
         v_asset.status, v_asset.validation_status, o.id, (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype',
         (select auth.uid())
  from storage.objects o
  where o.bucket_id = 'conference-assets' and o.name = v_asset.storage_path;
  if not found then
    raise exception 'The uploaded file was not found' using errcode = 'P0002', hint = 'upload_missing';
  end if;
end;
$$;

-- Records the trusted validator's result. Service role only (the Edge
-- Function); never callable by administrators or attendees. The result
-- applies only if the stored object is still the one that was inspected.
create function private.service_record_asset_validation(
  p_asset_id uuid, p_object_id uuid, p_passed boolean, p_error text,
  p_width integer, p_height integer, p_sha256 text, p_actor uuid)
returns public.conference_assets
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_asset public.conference_assets;
begin
  select * into v_asset from public.conference_assets a where a.id = p_asset_id for update;
  if not found then
    raise exception 'Unknown file' using errcode = 'P0002';
  end if;
  if not exists (select 1 from storage.objects o
                 where o.bucket_id = 'conference-assets' and o.name = v_asset.storage_path and o.id = p_object_id) then
    raise exception 'The stored file changed during the check' using errcode = '40001', hint = 'object_changed';
  end if;
  if p_passed and (p_sha256 is null or (v_asset.kind <> 'document' and (p_width is null or p_height is null))) then
    raise exception 'A passing result needs the content hash and image dimensions' using errcode = '22023';
  end if;
  update public.conference_assets a set
    validation_status = case when p_passed then 'passed' else 'failed' end,
    validated_object_id = case when p_passed then p_object_id end,
    validated_at = pg_catalog.now(),
    validation_error = case when p_passed then null else coalesce(p_error, 'invalid_file') end,
    content_sha256 = case when p_passed then p_sha256 else a.content_sha256 end,
    width = case when p_passed and a.kind <> 'document' then p_width else a.width end,
    height = case when p_passed and a.kind <> 'document' then p_height else a.height end
  where a.id = p_asset_id
  returning * into v_asset;
  insert into public.audit_log (conference_id, actor_user_id, action, entity_type, entity_id, safe_metadata)
  values (v_asset.conference_id, p_actor,
          case when p_passed then 'asset.validation_passed' else 'asset.validation_failed' end,
          'conference_asset', v_asset.id,
          pg_catalog.jsonb_build_object('kind', v_asset.kind, 'reason', v_asset.validation_error));
  return v_asset;
end;
$$;

-- Finalization now requires a passing trusted result for the current object.
create or replace function private.admin_finalize_asset(p_asset_id uuid)
returns public.conference_assets
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_asset public.conference_assets;
  v_size bigint;
  v_type text;
  v_object uuid;
begin
  select * into v_asset from public.conference_assets a where a.id = p_asset_id for update;
  if not found or not private.is_conference_admin(v_asset.conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  if v_asset.status = 'ready' then
    return v_asset;
  end if;
  select o.id, (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype' into v_object, v_size, v_type
  from storage.objects o
  where o.bucket_id = 'conference-assets' and o.name = v_asset.storage_path;
  if not found then
    raise exception 'The uploaded file was not found' using errcode = 'P0002', hint = 'upload_missing';
  end if;
  if v_size is distinct from v_asset.byte_size or v_type is distinct from v_asset.mime_type then
    raise exception 'The stored file does not match the declared size or type' using errcode = '23514', hint = 'upload_mismatch';
  end if;
  if v_asset.validation_status = 'failed' then
    raise exception 'The file did not pass the server check' using errcode = '23514', hint = 'validation_failed';
  end if;
  if v_asset.validation_status <> 'passed' or v_asset.validated_object_id is distinct from v_object then
    raise exception 'The file has not been checked by the server' using errcode = '55000', hint = 'validation_required';
  end if;
  update public.conference_assets set status = 'ready' where id = p_asset_id returning * into v_asset;
  return v_asset;
end;
$$;

-- Public delivery additionally requires a file that passed (or predates) trusted validation.
create or replace function private.asset_object_is_public(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conference_assets a
    join public.conferences c on c.id = a.conference_id and c.status = 'published'
    where a.storage_path = p_name
      and a.status = 'ready'
      and a.validation_status in ('passed', 'legacy_unverified')
      and (
        c.logo_asset_id = a.id
        or exists (select 1 from public.speakers s where s.photo_asset_id = a.id and s.status = 'published')
        or exists (select 1 from public.sponsors s where s.logo_asset_id = a.id and s.status = 'published')
        or exists (select 1 from public.resources r where r.asset_id = a.id and r.status = 'published'
                     and r.availability_status = 'available')
      )
  );
$$;

-- New references require a file that passed trusted validation. References
-- that already exist are not re-checked when other fields change.
create or replace function private.validate_asset_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_asset_id uuid := (pg_catalog.to_jsonb(new) ->> tg_argv[0])::uuid;
  v_old_id uuid := case when tg_op = 'UPDATE' then (pg_catalog.to_jsonb(old) ->> tg_argv[0])::uuid end;
  v_path text;
begin
  if v_asset_id is not null and v_asset_id is distinct from v_old_id then
    select a.storage_path into v_path from public.conference_assets a
    where a.id = v_asset_id and a.kind = tg_argv[1] and a.status = 'ready' and a.validation_status = 'passed';
    if v_path is null then
      raise exception 'The file is not a finished, checked upload of the expected kind' using errcode = '23514', hint = 'asset_not_ready';
    end if;
  end if;
  if tg_table_name = 'resources' then
    new.storage_path := (select a.storage_path from public.conference_assets a where a.id = new.asset_id);
  end if;
  return new;
end;
$$;

-- File list for organizers, now with the check result.
drop function public.admin_list_assets(uuid);
drop function private.admin_list_assets(uuid);
create function private.admin_list_assets(p_conference_id uuid)
returns table (
  id uuid, kind text, storage_path text, mime_type text, byte_size integer, width integer, height integer,
  label text, status text, created_at timestamptz, in_use boolean, stored boolean,
  validation_status text, validation_error text, validated_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  return query
  select a.id, a.kind, a.storage_path, a.mime_type, a.byte_size, a.width, a.height, a.label, a.status, a.created_at,
         private.asset_is_referenced(a.id),
         exists (select 1 from storage.objects o where o.bucket_id = 'conference-assets' and o.name = a.storage_path),
         a.validation_status, a.validation_error, a.validated_at
  from public.conference_assets a
  where a.conference_id = p_conference_id
  order by a.created_at desc;
end;
$$;

create function public.admin_list_assets(p_conference_id uuid)
returns table (
  id uuid, kind text, storage_path text, mime_type text, byte_size integer, width integer, height integer,
  label text, status text, created_at timestamptz, in_use boolean, stored boolean,
  validation_status text, validation_error text, validated_at timestamptz)
language sql stable security invoker set search_path = ''
as $$ select * from private.admin_list_assets(p_conference_id); $$;

create function public.admin_asset_validation_target(p_asset_id uuid)
returns table (
  asset_id uuid, conference_id uuid, kind text, mime_type text, byte_size integer, storage_path text,
  status text, validation_status text, object_id uuid, object_size bigint, object_mimetype text, actor_user_id uuid)
language sql stable security invoker set search_path = ''
as $$ select * from private.admin_asset_validation_target(p_asset_id); $$;

create function public.service_record_asset_validation(
  p_asset_id uuid, p_object_id uuid, p_passed boolean, p_error text,
  p_width integer, p_height integer, p_sha256 text, p_actor uuid)
returns public.conference_assets language sql volatile security invoker set search_path = ''
as $$ select * from private.service_record_asset_validation(p_asset_id, p_object_id, p_passed, p_error, p_width, p_height, p_sha256, p_actor); $$;

revoke all on function private.admin_list_assets(uuid) from public;
revoke all on function private.admin_asset_validation_target(uuid) from public;
revoke all on function private.service_record_asset_validation(uuid, uuid, boolean, text, integer, integer, text, uuid) from public;
grant execute on function private.admin_list_assets(uuid) to authenticated;
grant execute on function private.admin_asset_validation_target(uuid) to authenticated;
grant execute on function private.service_record_asset_validation(uuid, uuid, boolean, text, integer, integer, text, uuid) to service_role;

revoke all on function public.admin_list_assets(uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_asset_validation_target(uuid) from public, anon, authenticated, service_role;
revoke all on function public.service_record_asset_validation(uuid, uuid, boolean, text, integer, integer, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_list_assets(uuid) to authenticated;
grant execute on function public.admin_asset_validation_target(uuid) to authenticated;
grant execute on function public.service_record_asset_validation(uuid, uuid, boolean, text, integer, integer, text, uuid) to service_role;
