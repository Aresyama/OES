-- Phase 007: canceled sessions cannot be newly added to a personal agenda.
-- Existing entries are untouched: owners keep reading and removing them.
alter policy "Eligible owners add published sessions to their agenda"
  on public.agenda_entries
  with check (
    user_id = (select auth.uid())
    and private.is_eligible_attendee(conference_id)
    and exists (
      select 1 from public.sessions s
      where s.id = agenda_entries.session_id
        and s.conference_id = agenda_entries.conference_id
        and s.status = 'published'
        and s.schedule_status <> 'canceled'
    )
  );

comment on policy "Eligible owners add published sessions to their agenda" on public.agenda_entries is
  'Insert requires current eligibility and a published, non-canceled session of the same conference (Phase 007).';
