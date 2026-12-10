-- Phase 014: administrator MFA age, trusted file validation, publication of
-- validated files only, and direct API/RPC isolation checks.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

create temp table ids (name text primary key, id uuid, path text) on commit drop;
grant all on ids to public;

-- ---------------------------------------------------------------------------
-- Administrator MFA age (server-enforced maximum administrative session)
-- ---------------------------------------------------------------------------
select pg_temp.act_as('admin', 'aal2');
select ok(private.is_conference_admin(pg_temp.k('conf:oes2027')), 'an administrator with a recent MFA verification is authorized');
reset role;
select pg_temp.act_as('admin', 'aal2', interval '7 hours 50 minutes');
select ok(private.is_conference_admin(pg_temp.k('conf:oes2027')), 'MFA verified 7 h 50 min ago still authorizes');
reset role;
select pg_temp.act_as('admin', 'aal2', interval '8 hours 5 minutes');
select ok(not private.is_conference_admin(pg_temp.k('conf:oes2027')), 'MFA verified more than 8 hours ago no longer authorizes');
select throws_ok($$ select public.admin_list_assets(pg_temp.k('conf:oes2027')) $$, '42501', null,
  'administrator RPCs are refused after 8 hours without MFA re-verification');
select is_empty($$ select 1 from public.conference_registrants $$, 'registrations are hidden after 8 hours without MFA re-verification');
select throws_ok($$ select public.create_next_conference(pg_temp.k('conf:oes2027'), gen_random_uuid(), 'Fictional 2099', 'F99', 'fictional-2099',
    null, null, 'America/Los_Angeles', '{}'::jsonb) $$,
  '42501', null, 'conference creation also requires a recent MFA verification');
reset role;
select set_config('request.jwt.claims', pg_catalog.json_build_object('sub', pg_temp.k('test-user:admin'), 'role', 'authenticated', 'aal', 'aal2')::text, true);
set local role authenticated;
select ok(not private.is_conference_admin(pg_temp.k('conf:oes2027')), 'aal2 without an MFA method in amr is not enough');
reset role;
select set_config('request.jwt.claims', pg_catalog.json_build_object('sub', pg_temp.k('test-user:admin'), 'role', 'authenticated', 'aal', 'aal2',
  'amr', pg_catalog.json_build_object('method', 'totp'))::text, true);
set local role authenticated;
select ok(not private.is_conference_admin(pg_temp.k('conf:oes2027')), 'a malformed amr claim is rejected without an error');
reset role;
select set_config('request.jwt.claims', pg_catalog.json_build_object('sub', pg_temp.k('test-user:admin'), 'role', 'authenticated', 'aal', 'aal1',
  'amr', pg_catalog.json_build_array(pg_catalog.json_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint)))::text, true);
set local role authenticated;
select ok(not private.is_conference_admin(pg_temp.k('conf:oes2027')), 'an MFA entry without aal2 is not enough');
reset role;
select pg_temp.act_as('att', 'aal1');
select ok(private.is_eligible_attendee(pg_temp.k('conf:oes2027')), 'attendee access does not depend on MFA age');

-- ---------------------------------------------------------------------------
-- Trusted file validation
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$
  insert into ids select 'photo', id, storage_path
  from public.admin_create_asset(pg_temp.k('conf:oes2027'), 'speaker_photo', 'image/png', 2048, 9, 9, 'p.png') $$,
  'an administrator starts an upload');
select ok((select validation_status = 'unchecked' from public.conference_assets where id = (select id from ids where name = 'photo')),
  'a new upload starts unchecked');
select set_config('storage.operation', 'storage.object.upload', true);
insert into storage.objects (bucket_id, name, metadata)
values ('conference-assets', (select path from ids where name = 'photo'), '{"size": 2048, "mimetype": "image/png"}');

select throws_ok($$ select public.admin_finalize_asset((select id from ids where name = 'photo')) $$,
  '55000', null, 'a matching upload cannot be finalized before the server check');
select throws_ok($$ select public.service_record_asset_validation((select id from ids where name = 'photo'),
    gen_random_uuid(), true, null, 10, 10, repeat('a', 64), null) $$,
  '42501', null, 'administrators cannot record a validation result themselves');
select throws_ok($$ update public.conference_assets set validation_status = 'passed' $$, '42501', null,
  'validation fields cannot be written directly');

-- The validator target comes from the record (path never supplied by the caller).
select is((select storage_path from public.admin_asset_validation_target((select id from ids where name = 'photo'))),
  (select path from ids where name = 'photo'), 'the validation target path is resolved from the asset record');
select is((select object_size from public.admin_asset_validation_target((select id from ids where name = 'photo'))), 2048::bigint,
  'the validation target reports the stored object size');
reset role;
select pg_temp.act_as('admin', 'aal1');
select throws_ok($$ select * from public.admin_asset_validation_target((select id from ids where name = 'photo')) $$,
  '42501', null, 'the validation target requires aal2');
reset role;
select pg_temp.act_as('admin2', 'aal2');
select throws_ok($$ select * from public.admin_asset_validation_target((select id from ids where name = 'photo')) $$,
  '42501', null, 'administrators of another conference cannot validate this file');
reset role;
select pg_temp.act_as('att');
select throws_ok($$ select * from public.admin_asset_validation_target((select id from ids where name = 'photo')) $$,
  '42501', null, 'attendees cannot reach the validation target');
reset role;
select pg_temp.act_as_anon();
select throws_ok($$ select * from public.admin_asset_validation_target(gen_random_uuid()) $$,
  '42501', null, 'the public cannot call the validation target');
select throws_ok($$ select public.service_record_asset_validation(gen_random_uuid(), gen_random_uuid(), true, null, 1, 1, repeat('a', 64), null) $$,
  '42501', null, 'the public cannot record a validation result');

-- A result recorded for a different object version does not apply.
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select throws_ok($$ select public.service_record_asset_validation((select id from ids where name = 'photo'),
    gen_random_uuid(), true, null, 10, 10, repeat('a', 64), null) $$,
  '40001', null, 'a result for an object that is no longer stored is refused');
select throws_ok($$ select public.service_record_asset_validation((select id from ids where name = 'photo'),
    (select o.id from storage.objects o where o.name = (select path from ids where name = 'photo')), true, null, null, null, repeat('a', 64), null) $$,
  '22023', null, 'a passing image result must include verified dimensions');
select lives_ok($$ select public.service_record_asset_validation((select id from ids where name = 'photo'),
    (select o.id from storage.objects o where o.name = (select path from ids where name = 'photo')), true, null, 640, 480, repeat('c', 64),
    pg_temp.k('test-user:admin')) $$,
  'the trusted validator records a passing result');
reset role;
select is((select width || 'x' || height from public.conference_assets where id = (select id from ids where name = 'photo')), '640x480',
  'verified dimensions replace the browser-declared dimensions');

-- Replacing the stored object after the check invalidates it. (Hosted Storage forbids
-- direct deletes from storage.objects, so a replacement is simulated by giving the row a
-- new object id, which is what a delete and re-upload produces.)
update storage.objects set id = gen_random_uuid(), metadata = '{"size": 2048, "mimetype": "image/png"}'
where name = (select path from ids where name = 'photo');
select pg_temp.act_as('admin', 'aal2');
select throws_ok($$ select public.admin_finalize_asset((select id from ids where name = 'photo')) $$,
  '55000', null, 'a file replaced after its check cannot be finalized');
select pg_temp.service_validate((select id from ids where name = 'photo'));
select lives_ok($$ select public.admin_finalize_asset((select id from ids where name = 'photo')) $$,
  'after a passing check of the current object the upload is finalized');

-- A failing file is never finalized, attached or signed.
select lives_ok($$
  insert into ids select 'bad', id, storage_path
  from public.admin_create_asset(pg_temp.k('conf:oes2027'), 'document', 'application/pdf', 3000, null, null, 'bad.pdf') $$,
  'a second upload starts');
select set_config('storage.operation', 'storage.object.upload', true);
insert into storage.objects (bucket_id, name, metadata)
values ('conference-assets', (select path from ids where name = 'bad'), '{"size": 3000, "mimetype": "application/pdf"}');
select pg_temp.service_validate((select id from ids where name = 'bad'), false);
select is((select validation_status || ':' || validation_error from public.conference_assets where id = (select id from ids where name = 'bad')),
  'failed:signature_mismatch', 'the failure reason is recorded as a code');
select throws_ok($$ select public.admin_finalize_asset((select id from ids where name = 'bad')) $$,
  '23514', null, 'a file that failed the server check cannot be finalized');
select throws_ok($$ update public.resources set asset_id = (select id from ids where name = 'bad'), url = null
                   where id = pg_temp.k('oes2027:resource:res-program') $$,
  '23514', null, 'a failed file cannot be attached to content');
select is((select validation_status from public.admin_list_assets(pg_temp.k('conf:oes2027')) where id = (select id from ids where name = 'bad')),
  'failed', 'organizers see the check result in the file list');

-- Publication: passed files of published content can be signed.
select lives_ok($$ update public.speakers set photo_asset_id = (select id from ids where name = 'photo')
                   where id = pg_temp.k('oes2027:speaker:spk-alex-rivera') $$, 'a checked photo is attached');
reset role;
select pg_temp.act_as_anon();
select set_config('storage.operation', 'storage.object.sign', true);
select isnt_empty($$ select 1 from storage.objects where name = (select path from ids where name = 'photo') $$,
  'a checked photo of a published speaker can be signed');
select is_empty($$ select 1 from storage.objects where name = (select path from ids where name = 'bad') $$,
  'a failed file cannot be signed publicly');

-- Legacy files (finalized before Phase 014) stay published but cannot be newly attached.
reset role;
update public.conference_assets set validation_status = 'legacy_unverified', validated_object_id = null
where id = (select id from ids where name = 'photo');
select pg_temp.act_as_anon();
select set_config('storage.operation', 'storage.object.sign', true);
select isnt_empty($$ select 1 from storage.objects where name = (select path from ids where name = 'photo') $$,
  'a legacy file already in use stays available');
reset role;
select pg_temp.act_as('admin', 'aal2');
select throws_ok($$ update public.speakers set photo_asset_id = (select id from ids where name = 'photo')
                    where id = pg_temp.k('oes2027:speaker:spk-jordan-ellis') $$,
  '23514', null, 'a legacy file cannot be newly attached until it is checked');
select pg_temp.service_validate((select id from ids where name = 'photo'), false);
reset role;
select pg_temp.act_as_anon();
select set_config('storage.operation', 'storage.object.sign', true);
select is_empty($$ select 1 from storage.objects where name = (select path from ids where name = 'photo') $$,
  'a legacy file that fails a re-check stops being signed');
reset role;
select isnt_empty($$ select 1 from public.audit_log where action = 'asset.validation_failed'
                    and entity_id = (select id from ids where name = 'photo') $$, 'validation results are audited');
select is_empty($$ select 1 from public.audit_log where action like 'asset.validation%' and safe_metadata::text ~* '(p\.png|bad\.pdf)' $$,
  'validation audit entries contain no file names');

-- ---------------------------------------------------------------------------
-- Direct API isolation of private attendee data from administrators
-- ---------------------------------------------------------------------------
select pg_temp.act_as('att');
insert into public.agenda_entries (conference_id, user_id, session_id)
values (pg_temp.k('conf:oes2027'), pg_temp.k('test-user:att'), pg_temp.k('oes2027:session:s-d1-keynote'));
reset role;
select pg_temp.act_as('admin', 'aal2');
select is_empty($$ select 1 from public.agenda_entries where user_id = pg_temp.k('test-user:att') $$,
  'administrators cannot read another person''s agenda');
select is_empty($$ select 1 from public.attendee_profiles where user_id <> pg_temp.k('test-user:admin') $$,
  'administrators cannot read attendee profiles through the table');
select throws_ok($$ select 1 from public.speaker_accounts $$, '42501', null, 'speaker-account links are not directly readable');
reset role;
select pg_temp.act_as('att2');
select is_empty($$ select 1 from public.agenda_entries where user_id = pg_temp.k('test-user:att') $$,
  'attendees cannot read another attendee''s agenda');
select throws_ok($$ select public.admin_list_assets(pg_temp.k('conf:oes2027')) $$, '42501', null,
  'attendees cannot call administrator RPCs');
reset role;
select pg_temp.act_as_anon();
select throws_ok($$ select public.admin_list_assets(pg_temp.k('conf:oes2027')) $$, '42501', null,
  'the public cannot call administrator RPCs');
select is_empty($$ select 1 from public.conferences where status <> 'published' $$,
  'draft and archived conferences are invisible to the public');

reset role;
select * from finish();
rollback;
