/**
 * Temporary attendee page copy supplied by the Phase 002 specification.
 * Centralized here so it can move into per-conference content data later.
 */
export const pageCopy = {
  home: {
    welcomeHeading: 'Welcome',
    detailsHeading: 'Event details',
    scheduleAction: 'View schedule',
    registrationPending: 'Registration link coming soon',
  },
  schedule: {
    title: 'Schedule',
    description: 'Explore the summit schedule and discover sessions, presentations and activities.',
    emptyTitle: 'Schedule not yet published',
    emptyDescription: 'Sessions, presentations and activities will appear here once the program is announced.',
  },
  myAgenda: {
    title: 'My Agenda',
    emptyTitle: 'Your summit, your schedule.',
    emptyDescription: 'Add sessions from the conference schedule to create your personal agenda.',
    emptyAction: 'Explore schedule',
  },
  attendees: {
    title: 'Attendees',
    description: 'Connect with conference attendees who choose to participate in the directory.',
    emptyTitle: 'Directory not available yet',
    emptyDescription:
      'The attendee directory has not been built yet. When it launches, listing will be optional and off by default.',
  },
  more: {
    title: 'More',
    description: 'Conference information, resources and account options.',
    notice: 'These sections are planned and not available yet.',
  },
} as const
