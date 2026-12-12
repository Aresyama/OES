# Privacy data inventory (Phase 014, updated Phase 015A.1)

What personal data the app processes, where it lives, who can see it and how it ends. Prepared for the university's privacy review; it is not a privacy notice or a legal assessment. No automatic deletion is built in (decisions below are for the owner and the institution).

## Data in Supabase (region: confirm in the dashboard under Project Settings)
| Data | Table | Source | Who can read | Purpose | How it ends |
|---|---|---|---|---|---|
| Sign-in email, account id, sign-in times, MFA factors (administrators) | `auth.users`, `auth.mfa_factors` (Supabase Auth) | The person | The person; trusted operators | Passwordless sign-in | Account deletion by a trusted operator |
| Name (optional) | `user_profiles` | The person | The person | Account display | Deleted with the account or by the person |
| Registration email, name, registration id, status, source time, revocation reason | `conference_registrants` | Organizer import (DSE export) or manual entry | Assigned administrators (aal2) | Eligibility for attendee features | Revocation keeps the row; deletion by trusted operator |
| Membership (account ↔ registration) | `conference_memberships` | Created when the person verifies | The person; administrators | Access control | Revocation; cascade with conference |
| Import history, per-source status observations | `registration_import_batches`, `registration_source_observations` | Imports | Administrators | Reconciliation and audit | With conference |
| Attendee profile (name, organization, title, biography, interests, website, LinkedIn, optional public email, directory consent and time) | `attendee_profiles` | The person, optional | The person; other eligible attendees only when opted in (`attendee_directory` view); administrators do not read profiles | Optional directory | The person can withdraw consent or delete the profile; revoked attendees can still delete |
| Saved People: which directory listings an attendee saved, and their optional private note (plain text, 1,000 characters) with its version and times | `saved_contacts` | The person, optional | The person only, through functions (administrators cannot read it at any level; the saved person is not told and cannot find out; no audit record) | Remembering people met at the conference | The person removes entries or notes, or clears them all (Your conference data, also after access ends); deleted automatically when the saved person leaves the directory, deletes their profile or account, or their registration or membership is revoked; cascade with the owner's account and the conference. Never copied to the next conference |
| Personal agenda | `agenda_entries` | The person | The person only (administrators cannot read agendas; suite 16) | My Agenda | The person removes entries; cascade |
| Speaker records (name, title, organization, biography, photo, links) | `speakers` | Organizers | Public when published | Program | Organizers edit or unpublish |
| Speaker ↔ account link and directory disclosure consent | `speaker_accounts` | Administrators link; the speaker consents to disclosure | Through functions only | My Presentations, Speaker badge | Unlinked by administrators |
| Administrator and creator assignments | `conference_admins`, `conference_creators` | Trusted operators | Through functions | Authorization | Removed by trusted operators |
| Audit events (actor id, action, entity id, minimal metadata, time) | `audit_log` | System | Administrators of that conference | Accountability | Retained with conference (no automatic deletion) |
| Uploaded files (logos, speaker and sponsor photos, PDFs) with metadata (label, size, type, dimensions, checksum, validation result) | Storage `conference-assets`, `conference_assets` | Organizers | Administrators; public only when used by published content, through 15-minute signed links | Branding and program | Organizers remove unused files |

Supabase also keeps service logs (API, Auth) with IP addresses and user agents for its own retention period; see Supabase's terms and DPA.

## Data on the person's device
| Data | Where | Notes |
|---|---|---|
| Supabase session (access and refresh tokens, user id, email) | `localStorage` key `sb-<project>-auth-token` | Removed on sign-out. Shared devices: sign out (OFFLINE.md, "Shared devices") |
| Saved public conference information | IndexedDB `conferenceapp:offline:live` | Public content only (no personal data, no file links); removable from More > App and offline use; expires after 7 days of use |
| Service worker cache | Cache Storage `conferenceapp-shell-*` | App files only |
| Administrator last-activity time | `localStorage` `conferenceapp:admin:last-activity` | A timestamp only, for the inactivity lock |
| Chunk reload marker | `sessionStorage` `conferenceapp:chunk-reload` | No personal data |
| Profile drafts | Component memory only | Not persisted |
| Saved People and private notes, note drafts | Component memory only | Never in localStorage, sessionStorage, IndexedDB, caches or the offline snapshot; cleared on sign-out, account or conference switch, lost access or a failed refresh (browser check, Phase 015A.1) |

Private directory data, saved people and notes are never cached offline.

## Third parties (processors)
| Service | Personal data it receives | Purpose |
|---|---|---|
| Supabase (Supabase Inc., hosting on AWS) | Everything in the database and Storage | Backend |
| Resend | Recipient email address and the verification code email | Sending sign-in codes; click and open tracking off |
| Cloudflare Pages | IP address and request metadata | Hosting static files |
| Cloudflare Access (development only) | Reviewer email for one-time PIN | Protects the development site |
| Cloudflare Turnstile (when enabled) | Browser signals and IP address during the challenge | Bot protection on sign-in |
| DSE (registration system, outside the app) | Source of registration exports | Organizers download exports; the app reads them in the browser and sends only email, name, status and time |

No analytics, advertising, fonts from third-party hosts, or tracking pixels are used. Fonts are self-hosted.

## Not collected
Payments, tickets, passwords, phone numbers, precise location, messages, social graph, demographic or health data.

## Decisions for the owner and the institution
1. Retention period after each conference for registrants, memberships, profiles, agendas, saved people and notes, audit events and files, and who performs deletion (no automatic deletion exists).
2. Privacy notice text and where it appears (sign-in screen, Help page).
3. Data subject requests: who handles access and deletion requests (Account > My data shows a person's own data; deletion of the account is a trusted-operator action).
4. Processor agreements (Supabase, Resend, Cloudflare) through university procurement.
5. Whether attendee profiles may include photos in future (profile photos are disabled today).
