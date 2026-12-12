-- Committed synthetic fixtures for the concurrency check (LOCAL scratch database only).
create or replace function public.ck(key text) returns uuid language sql immutable as
  $$ select extensions.uuid_generate_v5('6f1c2b0e-8a1d-4c55-9e1a-2f6b7c3d9e01'::uuid, key) $$;
insert into auth.users (id, aud, role, email, email_confirmed_at)
select public.ck('cc-user:' || u), 'authenticated', 'authenticated', 'cc-' || u || '@example.test', now()
from unnest(array['claimer', 'admin', 'revokee']) u;
insert into public.conference_registrants (conference_id, registration_email, full_name)
values (public.ck('conf:oes2027'), 'cc-claimer@example.test', 'Claimer Synthetic'),
       (public.ck('conf:oes2027'), 'cc-revokee@example.test', 'Revokee Synthetic');
insert into public.conference_admins (conference_id, user_id) values (public.ck('conf:oes2027'), public.ck('cc-user:admin'));
insert into public.conference_creators (organization_id, user_id)
select organization_id, public.ck('cc-user:admin') from public.conferences where id = public.ck('conf:oes2027');
insert into public.registration_sources (conference_id, name, status_mappings)
values (public.ck('conf:oes2027'), 'CC source', '{"registered": "eligible", "canceled": "revoke"}');
create table public.cc_rows (rows jsonb, token text);
grant all on public.cc_rows to authenticated;
-- Acting helpers.
create or replace function public.cc_act(p_user text, p_aal text default 'aal2') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', public.ck('cc-user:' || p_user), 'role', 'authenticated',
    'aal', p_aal, 'email', 'cc-' || p_user || '@example.test',
    'amr', json_build_array(json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, false);
  select set_config('role', 'authenticated', false);
$$;
-- Phase 015A.1: a saver and listed targets for save/withdraw and note races.
insert into auth.users (id, aud, role, email, email_confirmed_at)
select public.ck('cc-user:' || u), 'authenticated', 'authenticated', 'cc-' || u || '@example.test', now()
from unnest(array['saver', 'target1', 'target2', 'target3']) u;
insert into public.conference_registrants (conference_id, registration_email, full_name)
select public.ck('conf:oes2027'), 'cc-' || u || '@example.test', 'CC ' || u
from unnest(array['saver', 'target1', 'target2', 'target3']) u;
insert into public.conference_memberships (conference_id, user_id, registrant_id, status, verified_at)
select r.conference_id, public.ck('cc-user:' || u), r.id, 'active', now()
from unnest(array['saver', 'target1', 'target2', 'target3']) u
join public.conference_registrants r on r.normalized_email = 'cc-' || u || '@example.test';
insert into public.attendee_profiles (conference_id, user_id, first_name, last_name, directory_opt_in)
select public.ck('conf:oes2027'), public.ck('cc-user:' || u), 'CC', u, true
from unnest(array['target1', 'target2', 'target3']) u;
create or replace function public.cc_pid(p_user text) returns uuid language sql security definer set search_path = '' as
  $$ select id from public.attendee_profiles where user_id = public.ck('cc-user:' || p_user) $$;
