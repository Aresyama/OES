-- Phase 010: secure conference file storage. Upload authorization, conference
-- isolation, validation, publication-based delivery, replacement and removal.
-- Storage API requests are simulated by setting storage.operation and acting
-- on storage.objects with the caller's role, as the Storage server does.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

create temp table asset_ids (name text primary key, id uuid, path text) on commit drop;
grant all on asset_ids to public;

-- Only MFA-verified administrators of the conference can start uploads.
select pg_temp.act_as('att');
select throws_ok($$ select public.admin_create_asset(pg_temp.k('conf:oes2027'), 'speaker_photo', 'image/png', 1000, 100, 100, 'a.png') $$,
  '42501', null, 'an attendee cannot upload files');
reset role;
select pg_temp.act_as('admin', 'aal1');
select throws_ok($$ select public.admin_create_asset(pg_temp.k('conf:oes2027'), 'speaker_photo', 'image/png', 1000, 100, 100, 'a.png') $$,
  '42501', null, 'an administrator without MFA cannot upload files');
reset role;
select pg_temp.act_as('admin', 'aal2');
select throws_ok($$ select public.admin_create_asset(pg_temp.k('conf:isolation-test-2027'), 'speaker_photo', 'image/png', 1000, 100, 100, 'a.png') $$,
  '42501', null, 'an administrator cannot upload files to another conference');
select throws_ok($$ select public.admin_create_asset(pg_temp.k('conf:oes2027'), 'speaker_photo', 'image/svg+xml', 1000, 100, 100, 'a.svg') $$,
  '23514', null, 'unsupported file types are rejected');
select throws_ok($$ select public.admin_create_asset(pg_temp.k('conf:oes2027'), 'speaker_photo', 'application/pdf', 1000, null, null, 'a.pdf') $$,
  '23514', null, 'a document cannot be used as a photograph');
select throws_ok($$ select public.admin_create_asset(pg_temp.k('conf:oes2027'), 'speaker_photo', 'image/png', 5242881, 100, 100, 'big.png') $$,
  '23514', null, 'images over 5 MB are rejected');
select throws_ok($$ select public.admin_create_asset(pg_temp.k('conf:oes2027'), 'document', 'application/pdf', 26214401, null, null, 'big.pdf') $$,
  '23514', null, 'documents over 25 MB are rejected');

select lives_ok($$
  insert into asset_ids select 'photo', id, storage_path
  from public.admin_create_asset(pg_temp.k('conf:oes2027'), 'speaker_photo', 'image/png', 2048, 400, 400, '../../etc/<script>.png') $$,
  'an administrator starts a photo upload');
select ok((select path = pg_temp.k('conf:oes2027')::text || '/' || id::text from asset_ids where name = 'photo'),
  'the storage path is the conference and a generated asset id, never the file name');
select ok((select label !~ '[/<>]' from public.conference_assets where id = (select id from asset_ids where name = 'photo')),
  'the file label is sanitized');

-- Storage uploads are limited to the pending asset path.
select set_config('storage.operation', 'storage.object.upload', true);
select lives_ok($$
  insert into storage.objects (bucket_id, name, metadata)
  values ('conference-assets', (select path from asset_ids where name = 'photo'), '{"size": 2048, "mimetype": "image/png"}') $$,
  'the administrator uploads the file to its pending path');
select throws_ok($$
  insert into storage.objects (bucket_id, name, metadata)
  values ('conference-assets', pg_temp.k('conf:oes2027')::text || '/' || gen_random_uuid()::text, '{"size": 1, "mimetype": "image/png"}') $$,
  '42501', null, 'uploads to arbitrary paths are rejected');
select throws_ok($$
  insert into storage.objects (bucket_id, name, metadata)
  values ('conference-assets', pg_temp.k('conf:isolation-test-2027')::text || '/x', '{"size": 1, "mimetype": "image/png"}') $$,
  '42501', null, 'uploads into another conference are rejected');

select lives_ok($$
  insert into asset_ids select 'mismatch', id, storage_path
  from public.admin_create_asset(pg_temp.k('conf:oes2027'), 'document', 'application/pdf', 5000, null, null, 'program.pdf') $$,
  'an administrator starts a document upload');
select lives_ok($$
  insert into storage.objects (bucket_id, name, metadata)
  values ('conference-assets', (select path from asset_ids where name = 'mismatch'), '{"size": 9999, "mimetype": "application/pdf"}') $$,
  'a document object is stored');
select throws_ok($$ select public.admin_finalize_asset((select id from asset_ids where name = 'mismatch')) $$,
  '23514', null, 'a stored file whose size differs from the declared size is not accepted');
select throws_ok($$ update public.speakers set photo_asset_id = (select id from asset_ids where name = 'photo')
                   where id = pg_temp.k('oes2027:speaker:spk-alex-rivera') $$,
  '23514', null, 'an unfinished upload cannot be attached to content');
select pg_temp.service_validate((select id from asset_ids where name = 'photo'));
select lives_ok($$ select public.admin_finalize_asset((select id from asset_ids where name = 'photo')) $$,
  'a stored file matching its metadata is accepted');
select throws_ok($$ update public.sponsors set logo_asset_id = (select id from asset_ids where name = 'photo')
                   where conference_id = pg_temp.k('conf:oes2027') $$,
  '23514', null, 'a file cannot be attached as a different kind');
select lives_ok($$ update public.speakers set photo_asset_id = (select id from asset_ids where name = 'photo')
                   where id = pg_temp.k('oes2027:speaker:spk-alex-rivera') $$,
  'the administrator attaches the photo to a published speaker');
select lives_ok($$ update public.speakers set photo_asset_id = null where id = pg_temp.k('oes2027:speaker:draft-fixture') $$,
  'an administrator edits a draft speaker');

-- Delivery: published references can be signed by anyone; nothing can be listed.
reset role;
select pg_temp.act_as_anon();
select set_config('storage.operation', 'storage.object.sign', true);
select isnt_empty($$ select 1 from storage.objects where name = (select path from asset_ids where name = 'photo') $$,
  'a photo of a published speaker can be signed publicly');
select is_empty($$ select 1 from storage.objects where name = (select path from asset_ids where name = 'mismatch') $$,
  'an unreferenced (draft) file cannot be signed publicly');
select set_config('storage.operation', 'storage.object.list', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'conference-assets' $$, 'the public cannot list conference files');
select set_config('storage.operation', 'storage.object.get_authenticated', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'conference-assets' $$,
  'the public cannot download through the authenticated endpoint');

reset role;
update public.speakers set status = 'draft' where id = pg_temp.k('oes2027:speaker:spk-alex-rivera');
select pg_temp.act_as_anon();
select set_config('storage.operation', 'storage.object.sign', true);
select is_empty($$ select 1 from storage.objects where name = (select path from asset_ids where name = 'photo') $$,
  'a photo of an unpublished speaker cannot be signed publicly');
reset role;
update public.speakers set status = 'published' where id = pg_temp.k('oes2027:speaker:spk-alex-rivera');
update public.conferences set status = 'draft' where id = pg_temp.k('conf:oes2027');
select pg_temp.act_as_anon();
select set_config('storage.operation', 'storage.object.sign', true);
select is_empty($$ select 1 from storage.objects where name = (select path from asset_ids where name = 'photo') $$,
  'files of an unpublished conference cannot be signed publicly');
reset role;
update public.conferences set status = 'published' where id = pg_temp.k('conf:oes2027');

-- Administrators: their conference only.
select pg_temp.act_as('admin', 'aal2');
select set_config('storage.operation', 'storage.object.sign', true);
select isnt_empty($$ select 1 from storage.objects where name = (select path from asset_ids where name = 'mismatch') $$,
  'administrators can preview their conference''s draft files');
reset role;
select pg_temp.act_as('admin2', 'aal2');
select set_config('storage.operation', 'storage.object.list', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'conference-assets' $$,
  'administrators of another conference cannot see these files');
select is_empty($$ select 1 from public.conference_assets $$, 'administrators of another conference cannot read file metadata');
select throws_ok($$ select public.admin_finalize_asset((select id from asset_ids where name = 'photo')) $$,
  '42501', null, 'administrators of another conference cannot change these files');

-- Removal and reference integrity.
reset role;
select pg_temp.act_as('admin', 'aal2');
select ok(not private.asset_object_is_removable((select path from asset_ids where name = 'photo')),
  'a file used by content cannot be removed from storage');
select ok(private.asset_object_is_removable((select path from asset_ids where name = 'mismatch')),
  'an unused file can be removed from storage');
select throws_ok($$ select public.admin_forget_asset((select id from asset_ids where name = 'photo')) $$,
  '23503', null, 'a file used by content cannot be forgotten');
select throws_ok($$ select public.admin_forget_asset((select id from asset_ids where name = 'mismatch')) $$,
  '55000', null, 'file records are kept until the stored file is removed');
select throws_ok($$ delete from public.conference_assets $$, '42501', null, 'file records cannot be deleted directly');
select throws_ok($$ update public.conference_assets set status = 'ready' $$, '42501', null, 'file records cannot be changed directly');

-- Replacement keeps the published file until the new one is attached.
select lives_ok($$
  insert into asset_ids select 'photo2', id, storage_path
  from public.admin_create_asset(pg_temp.k('conf:oes2027'), 'speaker_photo', 'image/webp', 1024, 300, 300, 'new.webp') $$,
  'a replacement upload starts with a new asset id');
select ok((select (select path from asset_ids where name = 'photo2') <> path from asset_ids where name = 'photo'),
  'a replacement never overwrites the published file');
select set_config('storage.operation', 'storage.object.upload', true);
select lives_ok($$
  insert into storage.objects (bucket_id, name, metadata)
  values ('conference-assets', (select path from asset_ids where name = 'photo2'), '{"size": 1024, "mimetype": "image/webp"}') $$,
  'the replacement file is uploaded');
select pg_temp.service_validate((select id from asset_ids where name = 'photo2'));
select lives_ok($$ select public.admin_finalize_asset((select id from asset_ids where name = 'photo2')) $$, 'the replacement is accepted');
select lives_ok($$ update public.speakers set photo_asset_id = (select id from asset_ids where name = 'photo2')
                   where id = pg_temp.k('oes2027:speaker:spk-alex-rivera') $$, 'the speaker switches to the replacement');
select ok(private.asset_object_is_removable((select path from asset_ids where name = 'photo')),
  'the replaced file becomes an unused file that can be cleaned up');

-- Resources: an uploaded document is a valid destination for an available resource.
select lives_ok($$
  insert into asset_ids select 'doc', id, storage_path
  from public.admin_create_asset(pg_temp.k('conf:oes2027'), 'document', 'application/pdf', 3000, null, null, 'slides.pdf') $$,
  'a presentation PDF upload starts');
select lives_ok($$
  insert into storage.objects (bucket_id, name, metadata)
  values ('conference-assets', (select path from asset_ids where name = 'doc'), '{"size": 3000, "mimetype": "application/pdf"}') $$,
  'the PDF is uploaded');
select pg_temp.service_validate((select id from asset_ids where name = 'doc'));
select lives_ok($$ select public.admin_finalize_asset((select id from asset_ids where name = 'doc')) $$, 'the PDF is accepted');
select lives_ok($$ update public.resources set asset_id = (select id from asset_ids where name = 'doc'), url = null,
                     availability_status = 'available' where id = pg_temp.k('oes2027:resource:res-program') $$,
  'an uploaded document makes a resource available');
reset role;
select pg_temp.act_as_anon();
select throws_ok($$ select storage_path from public.resources $$, '42501', null, 'resource storage paths stay unreadable to the public');
select set_config('storage.operation', 'storage.object.sign', true);
select isnt_empty($$ select 1 from storage.objects where name = (select path from asset_ids where name = 'doc') $$,
  'the document of a published, available resource can be signed publicly');
reset role;
select is_empty($$ select 1 from public.audit_log where safe_metadata::text ~* '(new\.webp|program\.pdf|script)' $$,
  'audit metadata contains no file names');
select isnt_empty($$ select 1 from public.audit_log where action = 'asset.uploaded' $$, 'completed uploads are audited');

select * from finish();
rollback;
