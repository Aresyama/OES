-- Phase 010: registration sources, imports and manual access management.
-- Review-first reconciliation, idempotency, stale previews, manual decisions
-- surviving imports, no account transfer, privacy. All rows are synthetic.
begin;
\ir fixtures/auth_fixtures.psql
select no_plan();

create temp table t (key text primary key, value jsonb) on commit drop;
create function pg_temp.src(p_name text) returns uuid language sql security definer as
  $$ select id from public.registration_sources where name = p_name $$;
grant all on t to public;

-- Privacy and authorization.
select pg_temp.act_as('att');
select throws_ok($$ select public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), gen_random_uuid(), '[]', '{}') $$,
  '42501', null, 'an attendee cannot preview imports');
select throws_ok($$ select public.admin_add_registrant(pg_temp.k('conf:oes2027'), 'x@example.test', null) $$,
  '42501', null, 'an attendee cannot add registrations');
select is_empty($$ select 1 from public.registration_sources $$, 'an attendee cannot read registration sources');
select is_empty($$ select 1 from public.registration_import_batches $$, 'an attendee cannot read import history');
reset role;
select pg_temp.act_as('admin', 'aal1');
select throws_ok($$ select public.admin_add_registrant(pg_temp.k('conf:oes2027'), 'x@example.test', null) $$,
  '42501', null, 'an administrator without MFA cannot manage registrations');

reset role;
select pg_temp.act_as('admin', 'aal2');
select lives_ok($$
  insert into public.registration_sources (conference_id, name, status_mappings)
  values (pg_temp.k('conf:oes2027'), 'DSE main registration', '{"registered": "eligible", "canceled": "revoke"}'),
         (pg_temp.k('conf:oes2027'), 'DSE workshop', '{"registered": "eligible"}') $$,
  'an administrator creates registration sources with approved status meanings');
select throws_ok($$ insert into public.registration_sources (conference_id, name, status_mappings)
  values (pg_temp.k('conf:oes2027'), 'Bad', '{"Registered": "maybe"}') $$, '23514', null, 'status meanings are validated');
select throws_ok($$ insert into public.registration_sources (conference_id, name)
  values (pg_temp.k('conf:isolation-test-2027'), 'Cross') $$, '42501', null, 'sources cannot be created in another conference');

-- A file shaped like the DSE export (Phone already removed by the browser).
insert into t values ('rows', $$[
  {"row": 2, "email": "ada.example@example.test", "full_name": "Ada Example", "status": "Registered", "registered_at": "2026-11-02T09:15:00-08:00"},
  {"row": 3, "email": " ADA.Example@Example.test ", "full_name": "ada  example", "status": "registered", "registered_at": null},
  {"row": 4, "email": "14", "full_name": "14", "status": "14", "registered_at": null},
  {"row": 5, "email": "not-an-email", "full_name": "No Email", "status": "Registered", "registered_at": null},
  {"row": 6, "email": "wait@example.test", "full_name": "Wait Listed", "status": "Waitlisted", "registered_at": null},
  {"row": 7, "email": "shared@example.test", "full_name": "Pat One", "status": "Registered", "registered_at": null},
  {"row": 8, "email": "shared@example.test", "full_name": "Sam Two", "status": "Registered", "registered_at": null},
  {"row": 9, "email": "test-att@example.test", "full_name": null, "status": "Canceled", "registered_at": null},
  {"row": 10, "email": "test-rev@example.test", "full_name": null, "status": "Registered", "registered_at": null},
  {"row": 11, "email": "first.last+summit@example.test", "full_name": "First Last", "status": "Registered", "registered_at": null},
  {"row": 12, "email": "firstlast@example.test", "full_name": null, "status": "Registered", "registered_at": null}
]$$);

select throws_ok($$ select public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
    '[{"row": 1, "email": "a@example.test", "phone": "555"}]', '{}') $$,
  '22023', null, 'rows carrying unexpected fields such as Phone are rejected');

insert into t select 'preview', public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
  (select value from t where key = 'rows'), '{"use_registered_at": true}');
create function pg_temp.action(p_row int) returns text language sql as $$
  select r ->> 'action' from t, jsonb_array_elements(t.value -> 'rows') r where t.key = 'preview' and (r ->> 'row')::int = p_row $$;
select is(pg_temp.action(2), 'new', 'a new registration with an approved positive status is proposed');
select is(pg_temp.action(3), 'duplicate', 'an exact duplicate row (case and spacing ignored) produces no second registration');
select is(pg_temp.action(4), 'excluded', 'the numeric nonparticipant row is excluded');
select is(pg_temp.action(5), 'invalid', 'an invalid email is excluded');
select is(pg_temp.action(6), 'review', 'an unknown status needs review and grants nothing');
select is(pg_temp.action(7), 'review', 'different people sharing an email need review');
select is(pg_temp.action(8), 'review', 'every conflicting row is held for review');
select is(pg_temp.action(9), 'revoke', 'a mapped negative status only proposes a revocation');
select is(pg_temp.action(10), 'reinstate', 'a revoked registration reappearing positive only proposes reinstatement');
select is(pg_temp.action(11), 'new', 'plus-addressed emails are kept as written');
select is(pg_temp.action(12), 'new', 'dots and plus suffixes are never removed (no merging)');

-- Commit without approving the proposals: nothing is revoked or reinstated.
select lives_ok($$
  insert into t select 'commit', public.admin_commit_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
    (select value from t where key = 'rows'), '{"use_registered_at": true}', (select value ->> 'token' from t where key = 'preview'),
    pg_temp.k('test:idem:1'), 'dse-export.xlsx', '{}', '{}', '{}') $$,
  'the administrator commits the previewed import');
select is((select (value -> 'counts' ->> 'new')::int from t where key = 'commit'), 3, 'three new registrations were committed');
select is((select (value -> 'counts' ->> 'revocations_not_approved')::int from t where key = 'commit'), 1, 'the unapproved revocation was skipped');
select is((select registration_status from public.conference_registrants where id = pg_temp.k('test-registrant:att')), 'eligible',
  'an unapproved revocation leaves access unchanged');
select is((select registration_status from public.conference_registrants where id = pg_temp.k('test-registrant:rev')), 'revoked',
  'an unapproved reinstatement leaves the revocation in place');
select is((select full_name from public.conference_registrants where normalized_email = 'ada.example@example.test'), 'Ada Example',
  'the registered full name is preserved as provided');
select is((select access_source from public.conference_registrants where normalized_email = 'ada.example@example.test'), 'import',
  'imported registrations record their source');
select ok((select source_registered_at is not null from public.conference_registrants where normalized_email = 'ada.example@example.test'),
  'a confirmed registration time is stored');
select is_empty($$ select 1 from public.conference_registrants where normalized_email in ('wait@example.test', 'shared@example.test', '14') $$,
  'rows needing review or excluded rows create nothing');
select is((select count(*)::int from public.conference_memberships where registrant_id in
  (select id from public.conference_registrants where normalized_email = 'ada.example@example.test')), 0,
  'imports never create memberships or accounts');

-- Idempotency: the same request again changes nothing.
select lives_ok($$
  insert into t select 'replay', public.admin_commit_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
    (select value from t where key = 'rows'), '{"use_registered_at": true}', 'stale-token-ignored-for-replays',
    pg_temp.k('test:idem:1'), 'dse-export.xlsx', '{}', '{}', '{}') $$,
  'a retried request with the same idempotency key succeeds');
select is((select value ->> 'replayed' from t where key = 'replay'), 'true', 'the retry returns the original result');
select is((select count(*)::int from public.registration_import_batches where idempotency_key = pg_temp.k('test:idem:1')), 1,
  'the retry did not create a second batch');

-- Stale previews are rejected.
select throws_ok($$ select public.admin_commit_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
    (select value from t where key = 'rows'), '{"use_registered_at": true}', (select value ->> 'token' from t where key = 'preview'),
    pg_temp.k('test:idem:2'), null, '{}', '{}', '{}') $$,
  '40001', null, 'an import preview made before other changes is rejected');

-- Repeating the import: no duplicates, existing registrations unchanged.
insert into t select 'preview2', public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
  (select value from t where key = 'rows'), '{}');
select is((select r ->> 'action' from t, jsonb_array_elements(t.value -> 'rows') r where t.key = 'preview2' and (r ->> 'row')::int = 2),
  'unchanged', 'a repeated registration is unchanged');
select lives_ok($$ select public.admin_commit_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
    (select value from t where key = 'rows'), '{}', (select value ->> 'token' from t where key = 'preview2'),
    pg_temp.k('test:idem:3'), null, '{}', '{}', '{}') $$, 'the repeated import commits');
select is((select count(*)::int from public.conference_registrants where normalized_email = 'ada.example@example.test'), 1,
  'repeated imports never duplicate registrations');

-- Manual revocation survives later positive imports.
select lives_ok($$ select public.admin_set_registrant_access(r.id, r.updated_at, 'revoke', 'entered_in_error')
  from public.conference_registrants r where r.normalized_email = 'ada.example@example.test' $$,
  'an administrator revokes access with a reason');
select throws_ok($$ select public.admin_set_registrant_access(r.id, r.updated_at, 'revoke', null)
  from public.conference_registrants r where r.normalized_email = 'firstlast@example.test' $$,
  '22023', null, 'revocation requires a reason');
insert into t select 'preview3', public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
  '[{"row": 2, "email": "ada.example@example.test", "full_name": "Ada Example", "status": "Registered"}]', '{}');
select is((select r ->> 'action' from t, jsonb_array_elements(t.value -> 'rows') r where t.key = 'preview3'),
  'reinstate', 'a manually revoked registration reappearing positive is only proposed for reinstatement');
select lives_ok($$ select public.admin_commit_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
    '[{"row": 2, "email": "ada.example@example.test", "full_name": "Ada Example", "status": "Registered"}]', '{}',
    (select value ->> 'token' from t where key = 'preview3'), pg_temp.k('test:idem:4'), null, '{}', '{}', '{}') $$,
  'the positive import commits without approving reinstatement');
select is((select registration_status from public.conference_registrants where normalized_email = 'ada.example@example.test'), 'revoked',
  'the manual revocation survives the later import');
select throws_ok($$ select public.admin_commit_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
    '[{"row": 2, "email": "ada.example@example.test", "full_name": "Ada Example", "status": "Registered"}]', '{}',
    public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
      '[{"row": 2, "email": "ada.example@example.test", "full_name": "Ada Example", "status": "Registered"}]', '{}') ->> 'token',
    pg_temp.k('test:idem:5'), null, '{}', '{2}', '{}') $$,
  '22023', null, 'only proposed revocations can be approved (the whole import is rolled back)');
select is((select count(*)::int from public.registration_import_batches where idempotency_key = pg_temp.k('test:idem:5')), 0,
  'a rejected import leaves no batch behind');
select lives_ok($$ select public.admin_set_registrant_access(r.id, r.updated_at, 'reinstate', null)
  from public.conference_registrants r where r.normalized_email = 'ada.example@example.test' $$,
  'an administrator explicitly reinstates access');
select is((select registration_status from public.conference_registrants where normalized_email = 'ada.example@example.test'), 'eligible',
  'explicit reinstatement restores eligibility');

-- Missing records are never revoked; other positive sources block revocation proposals.
select is((select registration_status from public.conference_registrants where id = pg_temp.k('test-registrant:att2')), 'eligible',
  'a registration missing from the export stays eligible');
insert into t select 'preview4', public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE workshop'),
  '[{"row": 1, "email": "firstlast@example.test", "full_name": null, "status": "Registered"}]', '{}');
select lives_ok($$ select public.admin_commit_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE workshop'),
    '[{"row": 1, "email": "firstlast@example.test", "full_name": null, "status": "Registered"}]', '{}',
    (select value ->> 'token' from t where key = 'preview4'), pg_temp.k('test:idem:6'), null, '{}', '{}', '{}') $$,
  'a second source observes the same registration');
select is((public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'),
    '[{"row": 1, "email": "firstlast@example.test", "full_name": null, "status": "Canceled"}]', '{}') #>> '{rows,0,reason}'),
  'positive_in_other_source', 'a negative status is held for review while another source still lists the registration');
select is((select count(*)::int from public.registration_source_observations o join public.conference_registrants r on r.id = o.registrant_id
           where r.normalized_email = 'firstlast@example.test'), 2, 'appearances in several sources are tracked without duplicates');

-- Files without a status column need an explicit eligibility confirmation.
select is((public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE workshop'),
    '[{"row": 1, "email": "nostatus@example.test", "full_name": null, "status": null}]', '{}') #>> '{rows,0,action}'),
  'review', 'a row without a status grants nothing by default');
select is((public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE workshop'),
    '[{"row": 1, "email": "nostatus@example.test", "full_name": null, "status": null}]', '{"assume_eligible": true}') #>> '{rows,0,action}'),
  'new', 'with the explicit confirmation the row becomes a new registration');

-- Manual registrations and email corrections.
select lives_ok($$ select public.admin_add_registrant(pg_temp.k('conf:oes2027'), 'Volunteer.Person@Example.test', 'Volunteer Person') $$,
  'an administrator adds an approved attendee manually');
select throws_ok($$ select public.admin_add_registrant(pg_temp.k('conf:oes2027'), 'volunteer.person@example.test', null) $$,
  '23505', null, 'the same email cannot be added twice');
select lives_ok($$ select public.admin_update_registrant(r.id, r.updated_at, 'volunteer.corrected@example.test', 'Volunteer Person')
  from public.conference_registrants r where r.normalized_email = 'volunteer.person@example.test' $$,
  'an unclaimed registration email can be corrected');
select throws_ok($$ select public.admin_update_registrant(r.id, r.updated_at, 'firstlast@example.test', null)
  from public.conference_registrants r where r.normalized_email = 'volunteer.corrected@example.test' $$,
  '23505', null, 'a correction cannot collide with another registration');
select throws_ok($$ select public.admin_update_registrant(r.id, r.updated_at, 'someone.else@example.test', null)
  from public.conference_registrants r where r.id = pg_temp.k('test-registrant:att') $$,
  '23514', null, 'a claimed registration email cannot be changed (no account transfer)');
select throws_ok($$ select public.admin_update_registrant(r.id, r.updated_at - interval '1 second', 'x2@example.test', null)
  from public.conference_registrants r where r.normalized_email = 'volunteer.corrected@example.test' $$,
  '40001', null, 'stale registration edits are rejected');
select throws_ok($$ update public.conference_registrants set registration_status = 'eligible' where id = pg_temp.k('test-registrant:rev') $$,
  '42501', null, 'eligibility cannot be changed by direct table writes');

-- Reinstatement never reactivates a revoked membership.
select lives_ok($$ select public.admin_set_registrant_access(r.id, r.updated_at, 'revoke', 'other')
  from public.conference_registrants r where r.id = pg_temp.k('test-registrant:mrev') $$, 'revoke a registration with a revoked membership');
select is((select public.admin_set_registrant_access(r.id, r.updated_at, 'reinstate', null) ->> 'membership'
  from public.conference_registrants r where r.id = pg_temp.k('test-registrant:mrev')), 'revoked',
  'reinstatement reports that the revoked membership stays revoked');
select is((select status from public.conference_memberships where user_id = pg_temp.k('test-user:mrev')), 'revoked',
  'the membership was not reactivated');

-- Isolation and audit safety.
reset role;
select pg_temp.act_as('admin2', 'aal2');
select is_empty($$ select 1 from public.registration_sources where conference_id = pg_temp.k('conf:oes2027') $$,
  'another conference''s administrator cannot read these sources');
select throws_ok($$ select public.admin_preview_registration_import(pg_temp.k('conf:oes2027'), pg_temp.src('DSE main registration'), '[]', '{}') $$,
  '42501', null, 'another conference''s administrator cannot import here');
reset role;
select is_empty($$ select 1 from public.registration_import_batches where counts::text ~* '@' or coalesce(file_label, '') ~ '[/<>]' $$,
  'import history holds counts and a sanitized label only');
select is_empty($$ select 1 from public.audit_log where safe_metadata::text ~* '(@|Ada|Volunteer)' $$,
  'audit metadata contains no names or email addresses');
select isnt_empty($$ select 1 from public.audit_log where action = 'registration_import.completed' $$, 'imports are audited');

select * from finish();
rollback;
