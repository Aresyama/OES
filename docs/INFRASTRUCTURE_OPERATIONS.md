# Infrastructure operations (Phase 014)

Prices and limits checked 2026-12-10 from the providers' pages linked below; check again before any purchase. No service was purchased or upgraded in Phase 014.

## Services
| Service | Use | Current plan | Relevant limits |
|---|---|---|---|
| Supabase (development `njrhqkhmeipbuqptesyx`, production `azmszfrkufuforbgnpjn`) | Database, Auth, Storage, Edge Function | Free | 500 MB database, 1 GB Storage, 5 GB egress, 50,000 MAU, 500,000 Edge Function calls, 2 active projects, **paused after 1 week of low activity**, no downloadable backups ([pricing](https://supabase.com/pricing)) |
| Cloudflare Pages (`oes-dev`) | Static hosting | Free | 500 builds per month, 1 concurrent build, 20,000 files, 25 MiB per file, 100 `_headers` rules ([limits](https://developers.cloudflare.com/pages/platform/limits/)) |
| Cloudflare Access | Protects the development site | Zero Trust Free | Owner-managed policy |
| Cloudflare Turnstile | Sign-in bot protection (optional) | Free | |
| Resend | Verification email via SMTP | Free | 100 emails per UTC day, 3,000 per month ([quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits)) |

## Pausing and resuming Supabase
- Free projects with too little database activity over 7 days are paused. Supabase emails the owner about a week before and again when paused ([project pausing](https://supabase.com/docs/guides/platform/free-project-pausing)).
- **Resume:** Dashboard > organization > project > **Resume project**, confirm. Data and configuration return; allow several minutes. Possible for 90 days after the pause; after that only the backup file and Storage objects can be downloaded.
- **No keep-alive:** the project does not use scheduled pings or fake traffic to avoid pausing. That would work around the provider's policy, and the right answer for an event is a paid plan during the active season (below). Development may pause between work sessions; resume it before testing or demonstrating.
- **While paused,** the static site still loads; data requests fail and pages say "Conference services are temporarily unavailable. Please try again shortly." Saved offline information is used only when requests fail at the network level (DECISIONS 113); if the paused project answers with an HTTP error, saved information is not shown. How a paused project answers was not observable from this environment; check it on development the next time it pauses.
- **After resuming:** open the site, sign in, check one administration page; run `ALL_SUITES.sql` if migrations were applied around the pause. Signed file links are regenerated on demand.
- Production (`azmszfrkufuforbgnpjn`) is currently paused and must stay untouched until Phase 015 approval.

## Seasonal plan (proposal for owner decision)
| Period | Supabase production | Resend | Approximate cost |
|---|---|---|---|
| Off-season (no conference within 3 months) | Free; may pause; take a logical backup before expected pauses | Free | US$0 |
| Preparation (about 3 months before) through 2 weeks after the event | **Pro** (US$25 per month including US$10 compute credit covering Micro; never paused; daily backups for 7 days; support) | Free until invitations go out | US$25 per month |
| Event month | Pro | **Pro** (US$20 per month, 50,000 emails, no daily cap) for opening-day sign-ins | US$45 for the month |
| After the event | Back to Free once data export and retention decisions are done (a downgrade can pause the project later) | Free | US$0 |

Typical cost for one conference season: about US$100 to US$120 (4 months of Supabase Pro plus 1 month of Resend Pro). Point-in-time recovery (about US$100 per month and Small compute) is not recommended at this scale; daily backups plus logical dumps during the event month give a one-day recovery point. Development stays on Free. These are recommendations; purchases need owner and university procurement approval.

## Edge Function operations
- `validate-conference-asset` deploys from the dashboard (or `supabase functions deploy validate-conference-asset --no-verify-jwt` from the owner's computer). Secret: `ALLOWED_ORIGINS` (comma-separated site origins). The Supabase URL, publishable and secret keys are provided by the platform.
- If the function is missing or failing, uploads stop at "could not be checked" and files stay unpublished; existing files keep working.
- Logs: Dashboard > Edge Functions > validate-conference-asset > Logs (no file contents are logged).

## Monitoring during the event
- Supabase Dashboard > Reports (API requests, Auth, database CPU), Auth logs for 429 responses.
- Resend dashboard: sent and bounced counts against the plan.
- Cloudflare Pages: deployment status. A frozen build (no deployments) during the event days is recommended.
