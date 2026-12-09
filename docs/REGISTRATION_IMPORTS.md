# Registration management and imports (Phase 010)

## Principles
- Registrations decide who may verify as an attendee. Imports and manual changes never create Auth users, attendee profiles, directory consent or administrator assignments.
- Review first: nothing changes until the organizer reviews a preview and confirms.
- Emails are stored exactly as written; matching ignores letter case only. Dots and plus suffixes are never removed.
- No automatic revocation for people missing from a file. Revocations and reinstatements proposed by a file apply only to rows the organizer approves.

## File handling (browser)
- `.xlsx` (bounded reader in `src/admin/import/xlsx.ts`: zip signature check, expanded-size limit, only workbook, relationships, shared strings and sheets; formulas read as stored values, flagged) or `.csv` (`csv.ts`). Password-protected and `.xls` files are rejected.
- Limits: 5 MB file, 25 MB expanded, 5,000 data rows, 30 columns, 50 sheets, 1,000-character cells.
- The `Event_Participants` sheet is preferred when present. Headings are detected (Full Name, Email, Registration date/time, Phone, Status) and can be changed. Unmapped columns, including phone, never leave the browser. Only `row, email, full_name, status, registered_at` are sent.
- Registration times are interpreted in the conference time zone; unreadable values are left out and counted.
- The file stays in component memory only and is dropped after import.

## Sources and status meanings
`registration_sources` keep per-source status meanings: eligible, revoke (proposes revocation) or ignore. Unknown or missing statuses go to review; they are never treated as eligible. Without a status column, rows go to review unless the organizer confirms that everyone listed is eligible.

## Preview and commit
- `admin_preview_registration_import` returns a token (fingerprint of rows, options, source and current registrations) and a per-row action: new, update, unchanged, duplicate, invalid, excluded, review, revoke, reinstate, ignored.
- `admin_commit_registration_import` takes a per-conference advisory lock, rejects a stale token (hint `stale_preview`), replays an earlier result for the same idempotency key, applies changes, records observations per source, stores counts in `registration_import_batches` and writes audit entries (counts only).

## Manual management
`admin_add_registrant`, `admin_update_registrant` (email of a claimed registration cannot be changed) and `admin_set_registrant_access` (revoke with a reason, or reinstate). Revoking ends verified attendee access immediately; profiles and agendas are kept.
