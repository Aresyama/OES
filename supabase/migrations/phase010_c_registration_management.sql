-- =============================================================================
-- Phase 010 (3 of 3): registration management and imports.
--
-- Registrations stay in conference_registrants, matched by the existing
-- (conference_id, normalized_email) key (trim + lower-case only). Imports are
-- additive and review-first:
--   * new rows with an approved positive status create eligible access;
--   * missing rows never revoke; unknown statuses never grant or revoke;
--   * a mapped negative status only PROPOSES a revocation, applied only when
--     the administrator approves it in the commit;
--   * a revoked registration reappearing positive only PROPOSES reinstatement;
--   * conflicting rows or names are held for review, never merged.
-- All registration writes go through SECURITY DEFINER functions that check the
-- caller is an MFA-verified administrator of the conference; direct table
-- writes by clients are revoked so these rules cannot be bypassed.
-- Imports never create Auth users, profiles, consent or admin assignments.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Registrants: preserved full name, source and decision metadata
-- -----------------------------------------------------------------------------
alter table public.conference_registrants
  add column full_name text check (pg_catalog.char_length(full_name) <= 300),
  add column access_source text not null default 'manual' check (access_source in ('import', 'manual')),
  add column revoked_reason text check (revoked_reason in (
    'source_status', 'registration_canceled', 'not_eligible', 'duplicate', 'entered_in_error', 'other')),
  add column decided_at timestamptz,
  add column decided_by uuid references auth.users (id) on delete set null,
  add column source_registered_at timestamptz;
comment on column public.conference_registrants.full_name is 'Registered full name exactly as provided (never split or invented).';
comment on column public.conference_registrants.access_source is 'How app eligibility was granted: registration import or manual administrator decision.';
comment on column public.conference_registrants.decided_at is 'Time of the last explicit administrator access decision (manual add, revocation, reinstatement).';
create index conference_registrants_decided_by_idx on public.conference_registrants (decided_by);

revoke insert, update, delete on table public.conference_registrants from authenticated;

-- A claimed registration's email cannot change: accounts are never transferred.
create function private.guard_registrant_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.lower(pg_catalog.btrim(new.registration_email)) is distinct from old.normalized_email
     and exists (select 1 from public.conference_memberships m where m.registrant_id = old.id) then
    raise exception 'The email of a claimed registration cannot be changed' using errcode = '23514', hint = 'registrant_claimed';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_registrant_update() from public;
create trigger conference_registrants_guard_update before update on public.conference_registrants
  for each row execute function private.guard_registrant_update();

-- -----------------------------------------------------------------------------
-- Registration sources, observations and import batches
-- -----------------------------------------------------------------------------
create function private.is_status_mappings(value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.jsonb_typeof(value) = 'object'
    and (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(value)) <= 50
    and not exists (
      select 1 from pg_catalog.jsonb_each(value) as e(key, val)
      where pg_catalog.char_length(e.key) not between 1 and 100
         or e.key <> pg_catalog.lower(pg_catalog.btrim(e.key))
         or coalesce(pg_catalog.jsonb_typeof(e.val), '') <> 'string'
         or (e.val #>> '{}') not in ('eligible', 'revoke', 'ignore')
    );
$$;
revoke all on function private.is_status_mappings(jsonb) from public;
grant execute on function private.is_status_mappings(jsonb) to authenticated, service_role;

create table public.registration_sources (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  name text not null check (pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 100),
  -- Approved meanings of source status values (keys trimmed and lower-cased):
  -- eligible (grants access), revoke (proposes revocation), ignore.
  status_mappings jsonb not null default '{}'::jsonb check (private.is_status_mappings(status_mappings)),
  notes text check (pg_catalog.char_length(notes) <= 1000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint registration_sources_conference_id_id_key unique (conference_id, id)
);
create unique index registration_sources_conference_name_key
  on public.registration_sources (conference_id, lower(btrim(name)));
create index registration_sources_created_by_idx on public.registration_sources (created_by);

create table public.registration_import_batches (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid not null references public.conferences (id) on delete cascade,
  source_id uuid not null,
  idempotency_key uuid not null,
  file_label text check (pg_catalog.char_length(file_label) <= 120),
  status text not null default 'completed' check (status in ('completed')),
  rows_read integer not null check (rows_read >= 0),
  -- Committed counts only (no names, emails or row contents).
  counts jsonb not null check (pg_catalog.jsonb_typeof(counts) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz not null default now(),
  constraint registration_import_batches_conference_id_id_key unique (conference_id, id),
  constraint registration_import_batches_idempotency_key unique (conference_id, idempotency_key),
  constraint registration_import_batches_source_fkey foreign key (conference_id, source_id)
    references public.registration_sources (conference_id, id) on delete restrict
);
create index registration_import_batches_source_idx on public.registration_import_batches (conference_id, source_id, created_at desc);
create index registration_import_batches_created_by_idx on public.registration_import_batches (created_by);

create table public.registration_source_observations (
  conference_id uuid not null,
  source_id uuid not null,
  registrant_id uuid not null,
  last_status text check (pg_catalog.char_length(last_status) <= 100),
  last_meaning text not null check (last_meaning in ('eligible', 'revoke', 'ignore')),
  first_batch_id uuid not null,
  last_batch_id uuid not null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (source_id, registrant_id),
  constraint registration_source_observations_source_fkey foreign key (conference_id, source_id)
    references public.registration_sources (conference_id, id) on delete restrict,
  constraint registration_source_observations_registrant_fkey foreign key (conference_id, registrant_id)
    references public.conference_registrants (conference_id, id) on delete cascade,
  constraint registration_source_observations_first_batch_fkey foreign key (conference_id, first_batch_id)
    references public.registration_import_batches (conference_id, id) on delete restrict,
  constraint registration_source_observations_last_batch_fkey foreign key (conference_id, last_batch_id)
    references public.registration_import_batches (conference_id, id) on delete restrict
);
create index registration_source_observations_registrant_idx on public.registration_source_observations (conference_id, registrant_id);
create index registration_source_observations_source_idx on public.registration_source_observations (conference_id, source_id);
create index registration_source_observations_first_batch_idx on public.registration_source_observations (conference_id, first_batch_id);
create index registration_source_observations_last_batch_idx on public.registration_source_observations (conference_id, last_batch_id);

create trigger registration_sources_set_updated_at before update on public.registration_sources
  for each row execute function private.set_updated_at();
do $$
declare
  t text;
begin
  foreach t in array array['registration_sources', 'registration_import_batches', 'registration_source_observations'] loop
    execute format(
      'create trigger %I before update of conference_id on public.%I for each row execute function private.prevent_conference_change()',
      t || '_prevent_conference_change', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_conference_admin(conference_id))',
      'Admins read ' || t, t);
  end loop;
end;
$$;

grant insert (conference_id, name, status_mappings, notes) on table public.registration_sources to authenticated;
grant update (name, status_mappings, notes) on table public.registration_sources to authenticated;
create policy "Admins add registration sources"
  on public.registration_sources for insert to authenticated
  with check (private.is_conference_admin(conference_id));
create policy "Admins update registration sources"
  on public.registration_sources for update to authenticated
  using (private.is_conference_admin(conference_id))
  with check (private.is_conference_admin(conference_id));

create function private.set_created_by()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_by := (select auth.uid());
  return new;
end;
$$;
revoke all on function private.set_created_by() from public;
create trigger registration_sources_set_created_by before insert on public.registration_sources
  for each row execute function private.set_created_by();

create trigger registration_sources_audit after insert or update or delete on public.registration_sources
  for each row execute function private.audit_content('registration_source');

-- -----------------------------------------------------------------------------
-- Import planning (shared by preview and commit)
-- Input rows: [{"row": int, "email": text, "full_name": text|null,
--               "status": text|null, "registered_at": ISO 8601 text|null}]
-- Options: {"assume_eligible": bool} (required confirmation when the file has
-- no status column), {"use_registered_at": bool}.
-- -----------------------------------------------------------------------------
create function private.registration_import_plan(
  p_conference_id uuid, p_source_id uuid, p_rows jsonb, p_options jsonb)
returns table (
  row_number integer, email text, full_name text, source_status text, registered_at timestamptz,
  meaning text, action text, reason text, registrant_id uuid, is_primary boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_mappings jsonb;
  v_assume boolean := coalesce((p_options ->> 'assume_eligible')::boolean, false);
  v_use_time boolean := coalesce((p_options ->> 'use_registered_at')::boolean, false);
begin
  select s.status_mappings into v_mappings from public.registration_sources s
  where s.id = p_source_id and s.conference_id = p_conference_id;
  if v_mappings is null then
    raise exception 'Registration source not found' using errcode = 'P0002', hint = 'source_not_found';
  end if;
  if pg_catalog.jsonb_typeof(p_rows) is distinct from 'array' or pg_catalog.jsonb_array_length(p_rows) > 5000 then
    raise exception 'Provide at most 5,000 rows' using errcode = '22023', hint = 'too_many_rows';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_rows) e(item)
    where case when pg_catalog.jsonb_typeof(e.item) <> 'object' then true
               else exists (select 1 from pg_catalog.jsonb_object_keys(e.item) k(key)
                            where k.key not in ('row', 'email', 'full_name', 'status', 'registered_at'))
          end
       or coalesce(pg_catalog.jsonb_typeof(e.item -> 'row'), '') <> 'number'
       or pg_catalog.jsonb_typeof(e.item -> 'email') is distinct from 'string'
       or pg_catalog.char_length(e.item ->> 'email') > 400
       or coalesce(pg_catalog.char_length(e.item ->> 'full_name'), 0) > 300
       or coalesce(pg_catalog.char_length(e.item ->> 'status'), 0) > 100
       or (e.item ->> 'registered_at') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$'
    ) or (
    select pg_catalog.count(*) <> pg_catalog.count(distinct (e.item ->> 'row'))
    from pg_catalog.jsonb_array_elements(p_rows) e(item)
  ) then
    raise exception 'The registration rows are not in the expected format' using errcode = '22023', hint = 'invalid_rows';
  end if;

  return query
  with input as (
    select (e.item ->> 'row')::integer as rn,
           pg_catalog.btrim(e.item ->> 'email') as raw_email,
           pg_catalog.lower(pg_catalog.btrim(e.item ->> 'email')) as norm_email,
           nullif(pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(e.item ->> 'full_name', '')), '\s+', ' ', 'g'), '') as name,
           nullif(pg_catalog.btrim(coalesce(e.item ->> 'status', '')), '') as status,
           case when v_use_time then (e.item ->> 'registered_at')::timestamptz end as reg_at
    from pg_catalog.jsonb_array_elements(p_rows) e(item)
  ),
  classified as (
    select i.*,
      case
        when i.raw_email ~ '^[0-9.,]+$' then 'excluded'
        when not coalesce(private.is_email(i.raw_email), false) then 'invalid'
      end as pre_action,
      case
        when i.status is null then case when v_assume then 'eligible' end
        else v_mappings ->> pg_catalog.lower(i.status)
      end as mapped
    from input i
  ),
  -- Distinct name and status combinations per email (conflicting rows need review).
  variants as (
    select v.norm_email,
           pg_catalog.count(distinct pg_catalog.lower(coalesce(v.name, '')) || '|' || pg_catalog.lower(coalesce(v.status, ''))) as n
    from classified v where v.pre_action is null group by v.norm_email
  ),
  decided as (
    select c.rn, c.norm_email, c.name, c.status, c.reg_at, c.mapped, c.pre_action,
      r.id as reg_id, r.registration_status as reg_status, r.full_name as reg_name,
      w.seq, w.group_size, vv.n as n_variants
    from classified c
    left join (
      select x.rn, pg_catalog.row_number() over (partition by x.norm_email order by x.rn) as seq,
             pg_catalog.count(*) over (partition by x.norm_email) as group_size
      from classified x where x.pre_action is null
    ) w on w.rn = c.rn
    left join variants vv on vv.norm_email = c.norm_email and c.pre_action is null
    left join public.conference_registrants r
      on c.pre_action is null and r.conference_id = p_conference_id and r.normalized_email = c.norm_email
  )
  select d.rn, d.norm_email, d.name, d.status, d.reg_at, d.mapped,
    a.action, a.reason, d.reg_id,
    (a.action not in ('invalid', 'excluded', 'duplicate') and coalesce(d.seq, 1) = 1)
  from decided d
  cross join lateral (
    select
      case
        when d.pre_action is not null then d.pre_action
        when d.n_variants > 1 then 'review'
        when d.seq > 1 then 'duplicate'
        when d.mapped is null then 'review'
        when d.reg_id is null and d.mapped = 'eligible' then 'new'
        when d.reg_id is null then 'ignored'
        when d.mapped = 'ignore' then 'ignored'
        when d.mapped = 'eligible' and d.reg_status = 'revoked' then 'reinstate'
        when d.mapped = 'eligible' and d.reg_name is not null and d.name is not null
             and pg_catalog.lower(d.reg_name) <> pg_catalog.lower(d.name) then 'review'
        when d.mapped = 'eligible' and d.reg_name is null and d.name is not null then 'update'
        when d.mapped = 'eligible' then 'unchanged'
        when d.mapped = 'revoke' and d.reg_status = 'revoked' then 'unchanged'
        when d.mapped = 'revoke' and exists (
          select 1 from public.registration_source_observations o
          where o.registrant_id = d.reg_id and o.source_id <> p_source_id and o.last_meaning = 'eligible') then 'review'
        else 'revoke'
      end as action,
      case
        when d.pre_action = 'excluded' then 'numeric_row'
        when d.pre_action = 'invalid' then 'invalid_email'
        when d.n_variants > 1 then 'conflicting_rows'
        when d.seq > 1 then 'duplicate_row'
        when d.mapped is null and d.status is null then 'missing_status'
        when d.mapped is null then 'unknown_status'
        when d.reg_id is null and d.mapped = 'revoke' then 'negative_without_registration'
        when d.mapped = 'ignore' then 'ignored_status'
        when d.mapped = 'eligible' and d.reg_status = 'revoked' then 'previously_revoked'
        when d.mapped = 'eligible' and d.reg_name is not null and d.name is not null
             and pg_catalog.lower(d.reg_name) <> pg_catalog.lower(d.name) then 'name_differs'
        when d.mapped = 'revoke' and d.reg_status = 'revoked' then 'already_revoked'
        when d.mapped = 'revoke' and exists (
          select 1 from public.registration_source_observations o
          where o.registrant_id = d.reg_id and o.source_id <> p_source_id and o.last_meaning = 'eligible') then 'positive_in_other_source'
        when d.mapped = 'revoke' then 'negative_status'
      end as reason
  ) a
  order by d.rn;
end;
$$;
revoke all on function private.registration_import_plan(uuid, uuid, jsonb, jsonb) from public;

-- Typed view of a stored plan (jsonb array of plan rows).
create function private.import_plan_rows(p_plan jsonb)
returns table (row_number integer, email text, full_name text, source_status text, registered_at timestamptz, meaning text, action text, reason text, registrant_id uuid, is_primary boolean)
language sql
immutable
set search_path = ''
as $$
  select * from pg_catalog.jsonb_to_recordset(p_plan) as x(row_number integer, email text, full_name text, source_status text, registered_at timestamptz, meaning text, action text, reason text, registrant_id uuid, is_primary boolean);
$$;
revoke all on function private.import_plan_rows(jsonb) from public;

-- Fingerprint of everything a preview depends on: rows, options, the source's
-- mappings and the current state of every matching registration.
create function private.registration_import_token(
  p_conference_id uuid, p_source_id uuid, p_rows jsonb, p_options jsonb)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.md5(
    p_rows::text || '|' || coalesce(p_options::text, '') || '|' ||
    coalesce((select s.status_mappings::text || s.updated_at::text from public.registration_sources s where s.id = p_source_id), '') || '|' ||
    coalesce((
      select pg_catalog.string_agg(r.id::text || r.updated_at::text || r.registration_status, ',' order by r.id)
      from public.conference_registrants r
      where r.conference_id = p_conference_id
        and r.normalized_email in (
          select pg_catalog.lower(pg_catalog.btrim(e.item ->> 'email')) from pg_catalog.jsonb_array_elements(p_rows) e(item))
    ), '') || '|' ||
    coalesce((
      select pg_catalog.string_agg(o.registrant_id::text || o.source_id::text || o.last_meaning, ',' order by o.registrant_id, o.source_id)
      from public.registration_source_observations o
      join public.conference_registrants r on r.id = o.registrant_id
      where o.conference_id = p_conference_id
        and r.normalized_email in (
          select pg_catalog.lower(pg_catalog.btrim(e.item ->> 'email')) from pg_catalog.jsonb_array_elements(p_rows) e(item))
    ), ''));
$$;
revoke all on function private.registration_import_token(uuid, uuid, jsonb, jsonb) from public;

create function private.admin_preview_registration_import(
  p_conference_id uuid, p_source_id uuid, p_rows jsonb, p_options jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'row', p.row_number, 'action', p.action, 'reason', p.reason, 'meaning', p.meaning,
      'primary', p.is_primary, 'existing', p.registrant_id is not null) order by p.row_number), '[]'::jsonb)
    into v_rows
  from private.registration_import_plan(p_conference_id, p_source_id, p_rows, p_options) p;
  return pg_catalog.jsonb_build_object(
    'token', private.registration_import_token(p_conference_id, p_source_id, p_rows, p_options),
    'rows', v_rows);
end;
$$;

-- Commits a previewed import in one transaction. Approved revocations and
-- reinstatements are listed by source row number; everything else proposed is
-- skipped. Repeating a request with the same idempotency key returns the
-- original result without changing anything.
create function private.admin_commit_registration_import(
  p_conference_id uuid, p_source_id uuid, p_rows jsonb, p_options jsonb, p_token text,
  p_idempotency_key uuid, p_file_label text,
  p_excluded_rows integer[], p_approved_revocations integer[], p_approved_reinstatements integer[])
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_batch public.registration_import_batches;
  v_counts jsonb;
  v_rows_read integer;
  v_excluded integer[] := coalesce(p_excluded_rows, '{}');
  v_revoke integer[] := coalesce(p_approved_revocations, '{}');
  v_reinstate integer[] := coalesce(p_approved_reinstatements, '{}');
  v_new integer := 0; v_updated integer := 0; v_revoked integer := 0; v_reinstated integer := 0;
  v_plan record;
  v_all jsonb;
  v_registrant_id uuid;
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  if p_idempotency_key is null then
    raise exception 'An idempotency key is required' using errcode = '22023';
  end if;

  -- One import per conference at a time.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration-import:' || p_conference_id::text, 0));

  select * into v_batch from public.registration_import_batches b
  where b.conference_id = p_conference_id and b.idempotency_key = p_idempotency_key;
  if found then
    return pg_catalog.jsonb_build_object('batch_id', v_batch.id, 'completed_at', v_batch.completed_at,
      'rows_read', v_batch.rows_read, 'counts', v_batch.counts, 'replayed', true);
  end if;

  if p_token is distinct from private.registration_import_token(p_conference_id, p_source_id, p_rows, p_options) then
    raise exception 'Registrations or the source changed after this preview. Review the new preview before importing.'
      using errcode = '40001', hint = 'stale_preview';
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(p)), '[]'::jsonb) into v_all
  from private.registration_import_plan(p_conference_id, p_source_id, p_rows, p_options) p;

  if exists (select 1 from private.import_plan_rows(v_all) p where p.row_number = any (v_revoke) and p.action <> 'revoke')
     or exists (select 1 from private.import_plan_rows(v_all) p where p.row_number = any (v_reinstate) and p.action <> 'reinstate') then
    raise exception 'Only proposed revocations and reinstatements can be approved' using errcode = '22023', hint = 'invalid_approval';
  end if;

  v_rows_read := pg_catalog.jsonb_array_length(v_all);
  insert into public.registration_import_batches (conference_id, source_id, idempotency_key, file_label, rows_read, counts, created_by)
  values (p_conference_id, p_source_id, p_idempotency_key,
          nullif(pg_catalog.left(pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_file_label, ''), '[^A-Za-z0-9 ._()-]+', '_', 'g')), 120), ''),
          v_rows_read, '{}'::jsonb, v_user)
  returning * into v_batch;

  for v_plan in
    select * from private.import_plan_rows(v_all) p
    where p.is_primary and not (p.row_number = any (v_excluded))
      and p.action in ('new', 'update', 'unchanged', 'revoke', 'reinstate', 'ignored')
    order by p.row_number
  loop
    v_registrant_id := v_plan.registrant_id;
    if v_plan.action = 'new' then
      insert into public.conference_registrants
        (conference_id, registration_email, full_name, registration_status, access_source, source_registered_at)
      values (p_conference_id,
              (select pg_catalog.btrim(e.item ->> 'email') from pg_catalog.jsonb_array_elements(p_rows) e(item)
               where (e.item ->> 'row')::integer = v_plan.row_number),
              v_plan.full_name, 'eligible', 'import', v_plan.registered_at)
      returning id into v_registrant_id;
      v_new := v_new + 1;
    elsif v_plan.action = 'update' then
      update public.conference_registrants set full_name = v_plan.full_name where id = v_registrant_id;
      v_updated := v_updated + 1;
    elsif v_plan.action = 'revoke' and v_plan.row_number = any (v_revoke) then
      update public.conference_registrants
      set registration_status = 'revoked', revoked_reason = 'source_status', decided_at = pg_catalog.now(), decided_by = v_user
      where id = v_registrant_id;
      v_revoked := v_revoked + 1;
    elsif v_plan.action = 'reinstate' and v_plan.row_number = any (v_reinstate) then
      update public.conference_registrants
      set registration_status = 'eligible', revoked_reason = null, decided_at = pg_catalog.now(), decided_by = v_user
      where id = v_registrant_id;
      v_reinstated := v_reinstated + 1;
    end if;

    if v_registrant_id is not null then
      insert into public.registration_source_observations
        (conference_id, source_id, registrant_id, last_status, last_meaning, first_batch_id, last_batch_id)
      values (p_conference_id, p_source_id, v_registrant_id, v_plan.source_status, v_plan.meaning, v_batch.id, v_batch.id)
      on conflict (source_id, registrant_id) do update
        set last_status = excluded.last_status, last_meaning = excluded.last_meaning,
            last_batch_id = excluded.last_batch_id, last_seen_at = pg_catalog.now();
    end if;
  end loop;

  v_counts := pg_catalog.jsonb_build_object(
    'new', v_new,
    'updated', v_updated,
    'unchanged', (select pg_catalog.count(*) from private.import_plan_rows(v_all) p where p.is_primary and p.action = 'unchanged' and not (p.row_number = any (v_excluded))),
    'duplicate', (select pg_catalog.count(*) from private.import_plan_rows(v_all) p where p.action = 'duplicate'),
    'invalid', (select pg_catalog.count(*) from private.import_plan_rows(v_all) p where p.action = 'invalid'),
    'excluded', (select pg_catalog.count(*) from private.import_plan_rows(v_all) p where p.action = 'excluded' or (p.row_number = any (v_excluded) and p.action not in ('invalid', 'duplicate'))),
    'review', (select pg_catalog.count(*) from private.import_plan_rows(v_all) p where p.action = 'review' and not (p.row_number = any (v_excluded))),
    'ignored', (select pg_catalog.count(*) from private.import_plan_rows(v_all) p where p.action = 'ignored' and not (p.row_number = any (v_excluded))),
    'revoked', v_revoked,
    'reinstated', v_reinstated,
    'revocations_not_approved', (select pg_catalog.count(*) from private.import_plan_rows(v_all) p where p.is_primary and p.action = 'revoke' and not (p.row_number = any (v_revoke)) and not (p.row_number = any (v_excluded))),
    'reinstatements_not_approved', (select pg_catalog.count(*) from private.import_plan_rows(v_all) p where p.is_primary and p.action = 'reinstate' and not (p.row_number = any (v_reinstate)) and not (p.row_number = any (v_excluded))));

  update public.registration_import_batches set counts = v_counts, completed_at = pg_catalog.now()
  where id = v_batch.id returning * into v_batch;

  perform private.write_audit(p_conference_id, 'registration_import.completed', 'registration_import_batch', v_batch.id, v_counts);

  return pg_catalog.jsonb_build_object('batch_id', v_batch.id, 'completed_at', v_batch.completed_at,
    'rows_read', v_batch.rows_read, 'counts', v_batch.counts, 'replayed', false);
end;
$$;

-- -----------------------------------------------------------------------------
-- Manual registration management
-- -----------------------------------------------------------------------------
create function private.admin_add_registrant(p_conference_id uuid, p_email text, p_full_name text)
returns public.conference_registrants
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.conference_registrants;
begin
  if not private.is_conference_admin(p_conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  if exists (select 1 from public.conference_registrants r
             where r.conference_id = p_conference_id and r.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))) then
    raise exception 'A registration with this email already exists' using errcode = '23505', hint = 'registrant_exists';
  end if;
  insert into public.conference_registrants
    (conference_id, registration_email, full_name, registration_status, access_source, decided_at, decided_by)
  values (p_conference_id, pg_catalog.btrim(p_email),
          nullif(pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g'), ''),
          'eligible', 'manual', pg_catalog.now(), (select auth.uid()))
  returning * into v_row;
  return v_row;
end;
$$;

-- Corrects the registered name and, for unclaimed registrations only, the email.
create function private.admin_update_registrant(
  p_registrant_id uuid, p_expected_updated_at timestamptz, p_email text, p_full_name text)
returns public.conference_registrants
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.conference_registrants;
begin
  select * into v_row from public.conference_registrants r where r.id = p_registrant_id for update;
  if not found or not private.is_conference_admin(v_row.conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or v_row.updated_at <> p_expected_updated_at then
    raise exception 'This item was updated by another organizer.' using errcode = '40001', hint = 'conflict';
  end if;
  if pg_catalog.lower(pg_catalog.btrim(p_email)) <> v_row.normalized_email and exists (
    select 1 from public.conference_registrants r
    where r.conference_id = v_row.conference_id and r.normalized_email = pg_catalog.lower(pg_catalog.btrim(p_email))) then
    raise exception 'A registration with this email already exists' using errcode = '23505', hint = 'registrant_exists';
  end if;
  update public.conference_registrants
  set registration_email = pg_catalog.btrim(p_email),
      full_name = nullif(pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g'), '')
  where id = p_registrant_id
  returning * into v_row;
  return v_row;
end;
$$;

-- Revokes or explicitly reinstates app eligibility. Reinstatement never
-- reactivates a revoked membership or moves it to another account; the result
-- reports the membership state so the organizer knows what happens next.
create function private.admin_set_registrant_access(
  p_registrant_id uuid, p_expected_updated_at timestamptz, p_action text, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.conference_registrants;
  v_membership text;
  v_email_matches boolean;
begin
  select * into v_row from public.conference_registrants r where r.id = p_registrant_id for update;
  if not found or not private.is_conference_admin(v_row.conference_id) then
    raise exception 'Conference administrator access with verified MFA is required' using errcode = '42501';
  end if;
  if p_expected_updated_at is null or v_row.updated_at <> p_expected_updated_at then
    raise exception 'This item was updated by another organizer.' using errcode = '40001', hint = 'conflict';
  end if;

  if p_action = 'revoke' then
    if v_row.registration_status = 'revoked' then
      raise exception 'This registration is already revoked' using errcode = '22023', hint = 'already_revoked';
    end if;
    if p_reason is null or p_reason not in ('registration_canceled', 'not_eligible', 'duplicate', 'entered_in_error', 'other') then
      raise exception 'Choose a reason for revoking access' using errcode = '22023', hint = 'reason_required';
    end if;
    update public.conference_registrants
    set registration_status = 'revoked', revoked_reason = p_reason, decided_at = pg_catalog.now(), decided_by = (select auth.uid())
    where id = p_registrant_id returning * into v_row;
  elsif p_action = 'reinstate' then
    if v_row.registration_status <> 'revoked' then
      raise exception 'Only revoked registrations can be reinstated' using errcode = '22023', hint = 'not_revoked';
    end if;
    update public.conference_registrants
    set registration_status = 'eligible', revoked_reason = null, decided_at = pg_catalog.now(), decided_by = (select auth.uid())
    where id = p_registrant_id returning * into v_row;
  else
    raise exception 'Unknown action' using errcode = '22023';
  end if;

  select m.status, (u.email is not null and pg_catalog.lower(pg_catalog.btrim(u.email)) = v_row.normalized_email)
    into v_membership, v_email_matches
  from public.conference_memberships m
  left join auth.users u on u.id = m.user_id
  where m.registrant_id = v_row.id;

  return pg_catalog.jsonb_build_object(
    'registration_status', v_row.registration_status,
    'updated_at', v_row.updated_at,
    'membership', coalesce(v_membership, 'none'),
    'account_email_matches', v_email_matches);
end;
$$;

revoke all on function private.admin_preview_registration_import(uuid, uuid, jsonb, jsonb) from public;
revoke all on function private.admin_commit_registration_import(uuid, uuid, jsonb, jsonb, text, uuid, text, integer[], integer[], integer[]) from public;
revoke all on function private.admin_add_registrant(uuid, text, text) from public;
revoke all on function private.admin_update_registrant(uuid, timestamptz, text, text) from public;
revoke all on function private.admin_set_registrant_access(uuid, timestamptz, text, text) from public;
grant execute on function private.admin_preview_registration_import(uuid, uuid, jsonb, jsonb) to authenticated;
grant execute on function private.admin_commit_registration_import(uuid, uuid, jsonb, jsonb, text, uuid, text, integer[], integer[], integer[]) to authenticated;
grant execute on function private.admin_add_registrant(uuid, text, text) to authenticated;
grant execute on function private.admin_update_registrant(uuid, timestamptz, text, text) to authenticated;
grant execute on function private.admin_set_registrant_access(uuid, timestamptz, text, text) to authenticated;

create function public.admin_preview_registration_import(
  p_conference_id uuid, p_source_id uuid, p_rows jsonb, p_options jsonb)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.admin_preview_registration_import(p_conference_id, p_source_id, p_rows, p_options); $$;
create function public.admin_commit_registration_import(
  p_conference_id uuid, p_source_id uuid, p_rows jsonb, p_options jsonb, p_token text,
  p_idempotency_key uuid, p_file_label text,
  p_excluded_rows integer[], p_approved_revocations integer[], p_approved_reinstatements integer[])
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select private.admin_commit_registration_import(p_conference_id, p_source_id, p_rows, p_options, p_token,
  p_idempotency_key, p_file_label, p_excluded_rows, p_approved_revocations, p_approved_reinstatements); $$;
create function public.admin_add_registrant(p_conference_id uuid, p_email text, p_full_name text)
returns public.conference_registrants language sql volatile security invoker set search_path = ''
as $$ select * from private.admin_add_registrant(p_conference_id, p_email, p_full_name); $$;
create function public.admin_update_registrant(
  p_registrant_id uuid, p_expected_updated_at timestamptz, p_email text, p_full_name text)
returns public.conference_registrants language sql volatile security invoker set search_path = ''
as $$ select * from private.admin_update_registrant(p_registrant_id, p_expected_updated_at, p_email, p_full_name); $$;
create function public.admin_set_registrant_access(
  p_registrant_id uuid, p_expected_updated_at timestamptz, p_action text, p_reason text)
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select private.admin_set_registrant_access(p_registrant_id, p_expected_updated_at, p_action, p_reason); $$;

revoke all on function public.admin_preview_registration_import(uuid, uuid, jsonb, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.admin_commit_registration_import(uuid, uuid, jsonb, jsonb, text, uuid, text, integer[], integer[], integer[]) from public, anon, authenticated, service_role;
revoke all on function public.admin_add_registrant(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_update_registrant(uuid, timestamptz, text, text) from public, anon, authenticated, service_role;
revoke all on function public.admin_set_registrant_access(uuid, timestamptz, text, text) from public, anon, authenticated, service_role;
grant execute on function public.admin_preview_registration_import(uuid, uuid, jsonb, jsonb) to authenticated;
grant execute on function public.admin_commit_registration_import(uuid, uuid, jsonb, jsonb, text, uuid, text, integer[], integer[], integer[]) to authenticated;
grant execute on function public.admin_add_registrant(uuid, text, text) to authenticated;
grant execute on function public.admin_update_registrant(uuid, timestamptz, text, text) to authenticated;
grant execute on function public.admin_set_registrant_access(uuid, timestamptz, text, text) to authenticated;

-- Registrant audit: also record manual decisions (reason categories only).
create or replace function private.audit_registrant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.write_audit(new.conference_id, 'registrant.added', 'conference_registrant', new.id,
      pg_catalog.jsonb_build_object('registration_status', new.registration_status, 'access_source', new.access_source));
  elsif tg_op = 'DELETE' then
    perform private.write_audit(old.conference_id, 'registrant.removed', 'conference_registrant', old.id, '{}'::jsonb);
  elsif new.registration_status is distinct from old.registration_status then
    perform private.write_audit(new.conference_id, 'registrant.eligibility_changed', 'conference_registrant', new.id,
      pg_catalog.jsonb_build_object('from', old.registration_status, 'to', new.registration_status, 'reason', new.revoked_reason));
  elsif new.normalized_email is distinct from old.normalized_email then
    perform private.write_audit(new.conference_id, 'registrant.email_changed', 'conference_registrant', new.id, '{}'::jsonb);
  elsif new.full_name is distinct from old.full_name then
    perform private.write_audit(new.conference_id, 'registrant.name_changed', 'conference_registrant', new.id, '{}'::jsonb);
  end if;
  return null;
end;
$$;
