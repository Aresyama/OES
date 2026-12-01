/**
 * Event-neutral attendee interface copy. Conference-specific wording (names,
 * welcome messages, descriptions) comes from conference data instead.
 */
export const pageCopy = {
  home: {
    welcomeHeading: 'Welcome',
    detailsHeading: 'Event details',
    scheduleAction: 'Explore schedule',
    registrationPending: 'Registration link coming soon',
  },
  schedule: {
    title: 'Schedule',
    description: 'Explore the conference schedule and discover sessions, presentations and activities.',
    emptyTitle: 'Schedule not yet published',
    emptyDescription: 'Sessions, presentations and activities will appear here once the program is announced.',
  },
  myAgenda: {
    title: 'My Agenda',
    emptyTitle: 'Your conference, your schedule.',
    emptyDescription: 'Add sessions from the conference schedule to create your personal agenda.',
    emptyAction: 'Explore schedule',
    conflictWarning:
      'This session overlaps with another session in your agenda. You can still add it and decide which session to attend later.',
  },
  attendees: {
    title: 'Attendees',
    intro: 'Discover and connect with conference participants who have chosen to share their professional profiles.',
    privacy: 'Participation in the attendee directory is optional. You control whether your own profile appears here.',
    guestTitle: 'Directory available to verified attendees',
    guestDescription:
      'The attendee directory will be available only to signed-in attendees whose conference registration has been verified. In this prototype, use the demo sign-in to preview it.',
  },
  profile: {
    consentLabel: 'Include my profile in the attendee directory',
    consentDescription:
      'Other eligible conference attendees will be able to view the professional information you choose to share. You can remove your profile from the directory at any time.',
  },
  more: {
    title: 'More',
    description: 'Conference information, resources and account options.',
  },
} as const
