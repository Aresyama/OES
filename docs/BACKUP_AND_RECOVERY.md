# Backup and recovery (Phase 014)

The database and Storage files are backed up **separately**: Supabase database backups contain only file metadata (`storage.objects` rows), never the file bytes, and restoring an old database backup does not bring back deleted files ([Supabase backups](https://supabase.com/docs/guides/platform/backups)).

## What exists today
| Item | Free plan (current) | Pro plan |
|---|---|---|
| Automatic database backups | None downloadable | Daily, kept 7 days, restore from the dashboard |
| Point-in-time recovery | No | Paid add-on (about US$100 per month for 7 days), needs Small compute |
| Storage files | No backup | No backup (Storage is not in database backups on any plan) |
| Paused project | Restorable from the dashboard for 90 days; afterwards the backup file and Storage objects can be downloaded | Not paused |

Source code, migrations, seed, Edge Function and email template are in Git and are the recovery source for everything except data.

## What must be protected
- **Database:** conferences and their content, registrants (names, emails), memberships, profiles, agendas, directory consent, speaker links, administrator assignments, audit events, `supabase_migrations.schema_migrations`.
- **Auth:** `auth.users` and MFA factors (inside the database dump when the `auth` schema is included; passwords are not used).
- **Storage:** bucket `conference-assets` (logos, speaker and sponsor images, PDFs).
- **Configuration not in Git:** Auth settings (rate limits, OTP, SMTP, CAPTCHA), Edge Function secrets, Cloudflare Pages environment variables, Cloudflare Access policy, Turnstile widget, Resend domain. Record them in the owner's operations notes (values, never secrets).

## Production procedure (owner, from Phase 015)
Run from the owner's computer with the Supabase CLI. Credentials stay on that computer; dumps contain personal data and must be stored encrypted (for example an encrypted university drive), never in GitHub, never emailed.
1. **Database (logical, daily during the event month, weekly otherwise):**
   ```
   supabase db dump --db-url "$PROD_DB_URL" -f roles.sql --role-only
   supabase db dump --db-url "$PROD_DB_URL" -f schema.sql
   supabase db dump --db-url "$PROD_DB_URL" -f data.sql --use-copy --data-only
   ```
   The connection string comes from the dashboard (Connect > Session pooler) and includes the database password; keep it in an environment variable, not in shell history or files.
2. **Storage:** download the bucket (dashboard, or `supabase storage cp -r ss:///conference-assets ./conference-assets --experimental` with an authorized CLI session). Organizers also keep their original files.
3. **Manifest (no credentials):** date, project reference, migration versions (`select version from supabase_migrations.schema_migrations`), dump file names and SHA-256 hashes, object count and total bytes.
4. **Retention:** keep the last 7 daily and 4 weekly dumps; delete dumps 30 days after the event unless the institution's retention policy says otherwise (no automatic deletion is built into the app).
5. If the project moves to Pro, daily backups also exist in the dashboard; the logical dumps remain the off-site copy.

## Restore procedure
- **Never restore over the development demonstration database or over production without a decision by the owner.** Restore into a new project or a local database first, check it, then decide.
- New project: create the project (owner approval: new cloud projects need it), apply `roles.sql`, `schema.sql`, `data.sql` with `psql` ([Supabase: backup and restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)), upload Storage files to the same paths, reconfigure Auth, Edge Function and secrets, run the database suites (`ALL_SUITES.sql`) and the advisors.
- Paused more than 90 days: download the backup and objects from the dashboard and restore locally ([restoring a downloaded backup](https://supabase.com/docs/guides/local-development/restoring-downloaded-backup)) or into a new project.

## Rehearsal (performed 2026-12-10, local, synthetic data)
`scripts/local-db/restore-rehearsal.sh` on PostgreSQL 16.15 in the development container (not Supabase, not the development project):
1. Built a database from all 21 migrations and the fictional seed, then added 40 synthetic `example.test` Auth users and registrations and 3 synthetic file metadata rows.
2. `pg_dump -Fc` (428 KB, 0.16 s), restored into a new empty database with `pg_restore` (0.47 s).
3. **Result:** all 33 tables in `public`, `private`, `auth`, `storage` and `supabase_migrations` have identical row counts and content checksums; migration history restored (21 versions); all 16 pgTAP suites pass against the restored database (693 assertions, 0 failures).
4. Both scratch databases and the dump were deleted afterwards.

Not rehearsed: a hosted restore (needs a new project, owner approval) and Storage file restore (no file bytes exist locally). Recommended in Phase 015 with the production project before real data arrives.

## Migration reproducibility
- The full chain rebuilds from an empty database (`scripts/local-db/rebuild.sh`), and matches the 21 versions recorded on the development project (20 before Phase 014, plus `20261210190000` once applied).
- `20261209180603_phase010_admin_content.sql` and `20261209185615_phase010_a_admin_content.sql` are empty placeholders recorded on development by mistake in Phase 010 (`select 1` and comments only). They have no schema effect and must stay, because the local file names must equal the versions Supabase recorded; deleting them would make `supabase db push` report a mismatch. Applying them to production is harmless. Squashing history before production is possible but would need a separate decision.
- Production will be provisioned from these migrations with owner approval (Phase 015); the development seed is never applied there.
