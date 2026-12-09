-- =============================================================================
-- Phase 010 (2 of 3): secure conference file storage.
--
-- Files live in the PRIVATE Storage bucket `conference-assets` at
-- `<conference id>/<asset id>`. Every file has a conference_assets row.
-- Upload flow: admin_create_asset (validated metadata, pending row) ->
-- Storage upload to that exact path (allowed only for a pending row of a
-- conference the caller administers with MFA; never overwrites) ->
-- admin_finalize_asset (checks the stored object's size and type) -> the
-- content record references the asset id. Replacement uploads a new asset and
-- switches the reference; the old file stays until it is removed as unused.
-- Delivery: short-lived signed URLs. Signing is allowed for administrators of
-- the conference, and for everyone else only while the file is referenced by
-- published content of a published conference. Listing is never allowed to
-- the public.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('conference-assets', 'conference-assets', false, 26214400,
        array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create table public.conference_assets (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  kind text not null check (kind in ('conference_logo', 'speaker_photo', 'sponsor_logo', 'document')),
  storage_path text generated always as (conference_id::text || '/' || id::text) stored,
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')),
  byte_size integer not null check (byte_size > 0),
  width integer check (width between 1 and 8000),
  height integer check (height between 1 and 8000),
  -- Sanitized original file name, for organizers only.
  label text not null check (pg_catalog.char_length(label) between 1 and 120),
  status text not null default 'pending' check (status in ('pending', 'ready')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conference_assets_conference_id_id_key unique (conference_id, id),
  constraint conference_assets_storage_path_key unique (storage_path),
  constraint conference_assets_kind_type check ((kind = 'document') = (mime_type = 'application/pdf')),
  constraint conference_assets_size_limit check (byte_size <= case when kind = 'document' then 26214400 else 5242880 end),
  constraint conference_assets_image_dimensions check ((kind = 'document') = (width is null and height is null))
);
comment on table public.conference_assets is
  'Uploaded conference files (metadata). Written only through admin_* functions; readable by MFA-verified administrators of the conference.';
create index conference_assets_created_by_idx on public.conference_assets (created_by);

create trigger conference_assets_set_updated_at before update on public.conference_assets
  for each row execute function private.set_updated_at();
create trigger conference_assets_prevent_conference_change before update of conference_id on public.conference_assets
  for each row execute function private.prevent_conference_change();

alter table public.conference_assets enable row level security;
revoke all on table public.conference_assets from anon, authenticated;
grant select on table public.conference_assets to authenticated;
grant all on table public.conference_assets to service_role;

create policy "Admins read their conference assets"
  on public.conference_assets for select to authenticated
  using (private.is_conference_admin(conference_id));

-- -----------------------------------------------------------------------------
-- References from content (same-conference composite keys; referenced files
-- cannot be removed)
-- -----------------------------------------------------------------------------
alter table public.conferences add column logo_asset_id uuid;
alter table public.conferences add constraint conferences_logo_asset_fkey
  foreign key (id, logo_asset_id) references public.conference_assets (conference_id, id) on delete restrict;
alter table public.speakers add column photo_asset_id uuid;
alter table public.speakers add constraint speakers_photo_asset_fkey
  foreign key (conference_id, photo_asset_id) references public.conference_assets (conference_id, id) on delete restrict;
alter table public.sponsors add column logo_asset_id uuid;
alter table public.sponsors add constraint sponsors_logo_asset_fkey
  foreign key (conference_id, logo_asset_id) references public.conference_assets (conference_id, id) on delete restrict;
alter table public.resources add column asset_id uuid;
alter table public.resources add constraint resources_asset_fkey
  foreign key (conference_id, asset_id) references public.conference_assets (conference_id, id) on delete restrict;

create index conferences_logo_asset_idx on public.conferences (logo_asset_id);
create index speakers_photo_asset_idx on public.speakers (conference_id, photo_asset_id);
create index sponsors_logo_asset_idx on public.sponsors (conference_id, logo_asset_id);
create index resources_asset_idx on public.resources (conference_id, asset_id);

grant update (logo_asset_id) on table public.conferences to authenticated;
grant select (asset_id) on table public.resources to anon, authenticated;

-- A referenced file must be ready and of the right kind. resources.storage_path
-- (not client-readable) mirrors the document so the existing "available
-- requires a destination" rule covers uploaded documents.
create function private.validate_asset_reference()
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
    where a.id = v_asset_id and a.kind = tg_argv[1] and a.status = 'ready';
    if v_path is null then
      raise exception 'The file is not a finished upload of the expected kind' using errcode = '23514', hint = 'asset_not_ready';
    end if;
  end if;
  if tg_table_name = 'resources' then
    new.storage_path := (select a.storage_path from public.conference_assets a where a.id = new.asset_id);
  end if;
  return new;
end;
$$;
revoke all on function private.validate_asset_reference() from public;

create trigger conferences_validate_logo_asset before insert or update on public.conferences
  for each row execute function private.validate_asset_reference('logo_asset_id', 'conference_logo');
create trigger speakers_validate_photo_asset before insert or update on public.speakers
  for each row execute function private.validate_asset_reference('photo_asset_id', 'speaker_photo');
create trigger sponsors_validate_logo_asset before insert or update on public.sponsors
  for each row execute function private.validate_asset_reference('logo_asset_id', 'sponsor_logo');
create trigger resources_validate_asset before insert or update on public.resources
  for each row execute function private.validate_asset_reference('asset_id', 'document');

-- -----------------------------------------------------------------------------
-- Authorization helpers for Storage policies (caller's own identity only)
-- -----------------------------------------------------------------------------
create function private.asset_is_referenced(p_asset_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.conferences c where c.logo_asset_id = p_asset_id)
      or exists (select 1 from public.speakers s where s.photo_asset_id = p_asset_id)
      or exists (select 1 from public.sponsors s where s.logo_asset_id = p_asset_id)
      or exists (select 1 from public.resources r where r.asset_id = p_asset_id);
$$;

-- Public delivery: referenced by published content of a published conference.
create function private.asset_object_is_public(p_name text)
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
      and (
        c.logo_asset_id = a.id
        or exists (select 1 from public.speakers s where s.photo_asset_id = a.id and s.status = 'published')
        or exists (select 1 from public.sponsors s where s.logo_asset_id = a.id and s.status = 'published')
        or exists (select 1 from public.resources r where r.asset_id = a.id and r.status = 'published'
                     and r.availability_status = 'available')
      )
  );
$$;

create function private.asset_object_is_managed(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conference_assets a
    where a.storage_path = p_name and private.is_conference_admin(a.conference_id)
  );
$$;

create function private.asset_object_is_uploadable(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conference_assets a
    where a.storage_path = p_name and a.status = 'pending' and private.is_conference_admin(a.conference_id)
  );
$$;

create function private.asset_object_is_removable(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conference_assets a
    where a.storage_path = p_name
      and private.is_conference_admin(a.conference_id)
      and not private.asset_is_referenced(a.id)
  );
$$;

revoke all on function private.asset_is_referenced(uuid) from public;
revoke all on function private.asset_object_is_public(text) from public;
revoke all on function private.asset_object_is_managed(text) from public;
revoke all on function private.asset_object_is_uploadable(text) from public;
revoke all on function private.asset_object_is_removable(text) from public;
grant execute on function private.asset_object_is_public(text) to anon, authenticated;
grant execute on function private.asset_object_is_managed(text) to authenticated;
grant execute on function private.asset_object_is_uploadable(text) to authenticated;
grant execute on function private.asset_object_is_removable(text) to authenticated;

create policy "Admins upload pending conference assets"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'conference-assets' and private.asset_object_is_uploadable(name));

create policy "Admins read their conference assets"
  on storage.objects for select to authenticated
  using (bucket_id = 'conference-assets' and private.asset_object_is_managed(name));

create policy "Published conference assets can be signed"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'conference-assets'
    and storage.allow_any_operation(array['storage.object.sign', 'storage.object.sign_many'])
    and private.asset_object_is_public(name)
  );

create policy "Admins remove unused conference assets"
  on storage.objects for delete to authenticated
  using (bucket_id = 'conference-assets' and private.asset_object_is_removable(name));

-- -----------------------------------------------------------------------------
-- Asset operations (SECURITY DEFINER in private; thin invoker wrappers in public)
-- -----------------------------------------------------------------------------
create function private.admin_create_asset(
  p_conference_id uuid, p_kind text, p_mime_type text, p_byte_size integer,
  p_width integer, p_height integer, p_label text)
returns public.conference_assets
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_label text;
  v_asset public.conference_assets;
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  if (select pg_catalog.count(*) from public.conference_assets a
      where a.conference_id = p_conference_id and a.status = 'pending'
        and a.created_at > pg_catalog.now() - interval '1 day') >= 100 then
    raise exception 'Too many unfinished uploads. Remove unused files and try again.' using errcode = '54000', hint = 'too_many_pending';
  end if;
  v_label := pg_catalog.left(pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_label, ''), '[^A-Za-z0-9 ._()-]+', '_', 'g')), 120);
  if v_label = '' then
    v_label := 'file';
  end if;
  insert into public.conference_assets (conference_id, kind, mime_type, byte_size, width, height, label, created_by)
  values (p_conference_id, p_kind, p_mime_type, p_byte_size, p_width, p_height, v_label, (select auth.uid()))
  returning * into v_asset;
  return v_asset;
end;
$$;

create function private.admin_finalize_asset(p_asset_id uuid)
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
begin
  select * into v_asset from public.conference_assets a where a.id = p_asset_id for update;
  if not found or not private.is_conference_admin(v_asset.conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  if v_asset.status = 'ready' then
    return v_asset;
  end if;
  select (o.metadata ->> 'size')::bigint, o.metadata ->> 'mimetype' into v_size, v_type
  from storage.objects o
  where o.bucket_id = 'conference-assets' and o.name = v_asset.storage_path;
  if not found then
    raise exception 'The uploaded file was not found' using errcode = 'P0002', hint = 'upload_missing';
  end if;
  if v_size is distinct from v_asset.byte_size or v_type is distinct from v_asset.mime_type then
    raise exception 'The stored file does not match the declared size or type' using errcode = '23514', hint = 'upload_mismatch';
  end if;
  update public.conference_assets set status = 'ready' where id = p_asset_id returning * into v_asset;
  return v_asset;
end;
$$;

-- Forgets an unused file whose stored object has already been removed (or was
-- never uploaded). Referenced files cannot be forgotten.
create function private.admin_forget_asset(p_asset_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_asset public.conference_assets;
begin
  select * into v_asset from public.conference_assets a where a.id = p_asset_id for update;
  if not found or not private.is_conference_admin(v_asset.conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  if private.asset_is_referenced(p_asset_id) then
    raise exception 'This file is still used by conference content' using errcode = '23503', hint = 'in_use';
  end if;
  if exists (select 1 from storage.objects o where o.bucket_id = 'conference-assets' and o.name = v_asset.storage_path) then
    raise exception 'Remove the stored file first' using errcode = '55000', hint = 'object_exists';
  end if;
  delete from public.conference_assets a where a.id = p_asset_id;
end;
$$;

-- Files of the conference with their usage, for the organizer file list.
create function private.admin_list_assets(p_conference_id uuid)
returns table (
  id uuid, kind text, storage_path text, mime_type text, byte_size integer, width integer, height integer,
  label text, status text, created_at timestamptz, in_use boolean, stored boolean)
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
         exists (select 1 from storage.objects o where o.bucket_id = 'conference-assets' and o.name = a.storage_path)
  from public.conference_assets a
  where a.conference_id = p_conference_id
  order by a.created_at desc;
end;
$$;

revoke all on function private.admin_create_asset(uuid, text, text, integer, integer, integer, text) from public;
revoke all on function private.admin_finalize_asset(uuid) from public;
revoke all on function private.admin_forget_asset(uuid) from public;
revoke all on function private.admin_list_assets(uuid) from public;
grant execute on function private.admin_create_asset(uuid, text, text, integer, integer, integer, text) to authenticated;
grant execute on function private.admin_finalize_asset(uuid) to authenticated;
grant execute on function private.admin_forget_asset(uuid) to authenticated;
grant execute on function private.admin_list_assets(uuid) to authenticated;

create function public.admin_create_asset(
  p_conference_id uuid, p_kind text, p_mime_type text, p_byte_size integer,
  p_width integer, p_height integer, p_label text)
returns public.conference_assets language sql volatile security invoker set search_path = ''
as $$ select * from private.admin_create_asset(p_conference_id, p_kind, p_mime_type, p_byte_size, p_width, p_height, p_label); $$;
create function public.admin_finalize_asset(p_asset_id uuid)
returns public.conference_assets language sql volatile security invoker set search_path = ''
as $$ select * from private.admin_finalize_asset(p_asset_id); $$;
create function public.admin_forget_asset(p_asset_id uuid)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.admin_forget_asset(p_asset_id); $$;
create function public.admin_list_assets(p_conference_id uuid)
returns table (
  id uuid, kind text, storage_path text, mime_type text, byte_size integer, width integer, height integer,
  label text, status text, created_at timestamptz, in_use boolean, stored boolean)
language sql stable security invoker set search_path = ''
as $$ select * from private.admin_list_assets(p_conference_id); $$;

revoke all on function public.admin_create_asset(uuid, text, text, integer, integer, integer, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_finalize_asset(uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_forget_asset(uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_list_assets(uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_create_asset(uuid, text, text, integer, integer, integer, text) to authenticated;
grant execute on function public.admin_finalize_asset(uuid) to authenticated;
grant execute on function public.admin_forget_asset(uuid) to authenticated;
grant execute on function public.admin_list_assets(uuid) to authenticated;

-- Audit file lifecycle and file associations (no file names recorded).
create function private.audit_asset()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.conference_id, 'asset.upload_started', 'conference_asset', new.id,
      pg_catalog.jsonb_build_object('kind', new.kind));
  elsif tg_op = 'DELETE' then
    if exists (select 1 from public.conferences c where c.id = old.conference_id) then
      perform private.write_audit(old.conference_id, 'asset.removed', 'conference_asset', old.id,
        pg_catalog.jsonb_build_object('kind', old.kind));
    end if;
  elsif new.status is distinct from old.status then
    perform private.write_audit(new.conference_id, 'asset.uploaded', 'conference_asset', new.id,
      pg_catalog.jsonb_build_object('kind', new.kind));
  end if;
  return null;
end;
$$;
revoke all on function private.audit_asset() from public;
create trigger conference_assets_audit after insert or update or delete on public.conference_assets
  for each row execute function private.audit_asset();
