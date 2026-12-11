# Owner decision register

All remaining nontechnical decisions in one place (Phase 015A, 2026-12-11). Each needs a decision by the project owner, and some also need the institution. **The owner's intended independent ownership of the platform does not by itself establish institutional authorization**: where the conference, its participants' data or university resources are involved, the institution's reviews still apply until the owner confirms otherwise in writing.

"Before preparation" = needed before private production preparation (PRODUCTION_ACTIVATION_RUNBOOK.md). "Before onboarding" = needed before attendees are invited (PUBLIC_LAUNCH_CHECKLIST.md).

| # | Decision | Needed | Status | Notes and recommendation |
|---|---|---|---|---|
| D1 | Exact conference dates (and program sign-off) | Dates: before onboarding (preparation can start with "to be announced") | Open; June 2027 planned | Enter only official dates; the development dates are fictional |
| D2 | When actual conference preparation begins (Phase 015B start) | Before preparation | Open | Suggest about 3 months before the event, aligned with any paid plan start |
| D3 | Production domain | Before preparation | Open | `meetcairn.app` was the planned platform domain; an OES-specific name is possible. Affects Turnstile, `ALLOWED_ORIGINS`, Site URL, sender domain |
| D4 | Billing ownership and spending approval | Before preparation (if paid plans used then); before onboarding at the latest | Open; nothing purchased | Proposal: Supabase Pro from preparation to 2 weeks after the event, Resend Pro for the event month (INFRASTRUCTURE_OPERATIONS.md). Recheck prices first. Who pays (owner or institution) and procurement route |
| D5 | Authorized organizers and administrators | Before preparation | Open | Names, which need administrator rights, who may grant creation authority; at least two administrators |
| D6 | Confirmed DSE status mappings | Before onboarding | Open | Which DSE statuses mean eligible, pending, canceled (REGISTRATION_IMPORTS.md) |
| D7 | Participant data-handling authorization | Before any real participant import (onboarding) | Open | Who authorizes using DSE registration data in this app, under which agreement; institutional privacy review (PRIVACY_DATA_INVENTORY.md) |
| D8 | Privacy notice | Before onboarding | Open | Text approved by the institution or the owner's legal adviser; published in the app |
| D9 | Retention and deletion policy | Before onboarding | Open | How long registrations, profiles, agendas, audit events and backups are kept after the event; no automatic deletion exists |
| D10 | Directory closure timing | Before onboarding | Open | When the attendee directory closes after the event (CONFERENCE_LIFECYCLE.md section 3) |
| D11 | Backup retention and destination | Before preparation (destination); before onboarding (schedule) | Open | Approved encrypted destination; proposal: 7 daily and 4 weekly dumps, deleted 30 days after the event unless policy says otherwise (BACKUP_AND_RECOVERY.md) |
| D12 | Malware-scanning residual risk | Before preparation (organizers upload files then) | Open | Accept structural validation without scanning (SECURITY_REVIEW.md), or limit uploads to images and use links for PDFs. No paid service without approval |
| D13 | Administrator inactivity enforcement | Before onboarding | Open | Accept the interface-only 30-minute lock plus the server-enforced 8-hour MFA age, or request a server-side inactivity limit (a future change needing a specification) |
| D14 | Experienced screen-reader testing | Before onboarding | Open | Who performs it (an experienced TalkBack or VoiceOver user, and NVDA or Narrator for administration) and when (ACCESSIBILITY_REVIEW.md) |
| D15 | Institutional reviews (hosting, privacy, accessibility, security, procurement) | Hosting and security before preparation if institutional data or accounts are used; all before onboarding | Open | Technical work is not compliance (CLAUDE.md) |
| D16 | Search indexing of the production site | Before onboarding | Open; default noindex | `DEPLOY_ALLOW_INDEXING` |

Record each decision with its date and who made it; update this table and DECISIONS.md if a decision changes the implementation.
