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
    urgentNote:
      'Urgent notices appear here when the app is open and up to date. This app is not an emergency alert service; always follow instructions from conference staff and emergency officials.',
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
    intro: 'Connect with conference participants who have chosen to share their professional profiles.',
    privacy: 'Participation in the directory is optional. You control whether your own profile appears here.',
    guestTitle: 'Directory available to verified attendees',
    guestDescription:
      'The attendee directory is available to signed-in attendees whose conference registration has been verified.',
    guestPrototype: 'In this prototype, use the demo sign-in to preview it.',
    signInPrompt: 'Sign in to view the attendee directory.',
    ineligibleTitle: 'Directory available to verified attendees',
    ineligibleText:
      "We couldn't match this account to a conference registration. Sign in with the email address you used to register to view the attendee directory.",
    revokedTitle: 'Directory access is no longer available',
    revokedText:
      'This account no longer has verified access to this conference, so the attendee directory is not available. You can still manage your own profile in My Profile.',
    closedTitle: 'The attendee directory is currently closed for this conference.',
    closedText: 'Your schedule, saved agenda and conference resources are still available. You can manage your own profile and directory choice in My Profile.',
    errorTitle: "We couldn't load the attendee directory",
    errorText: 'Please check your connection and try again.',
    refreshErrorTitle: "We couldn't refresh the attendee directory",
    noneTitle: 'No attendees have joined the directory yet',
    noneText: 'Profiles appear here when attendees choose to share them.',
    noMatchTitle: 'No matching attendees',
    noMatchText: 'Try a different name, organization, title or interest.',
    searchPlaceholder: 'Name, organization, title or interest',
    clearFilters: 'Clear filters',
    unavailableTitle: 'Profile not available',
    unavailableText: 'This profile is not available in the attendee directory.',
    loadProfileError: "We couldn't load this profile",
  },
  savedPeople: {
    title: 'Saved People',
    privacy:
      'Saved people and notes are private to you. Saving someone does not notify them. If someone leaves the attendee directory, their saved entry and any associated note will be removed.',
    emptyTitle: 'Keep track of the people you meet.',
    emptyText: "Star attendees you'd like to remember or reconnect with. Your saved people and notes are private.",
    errorTitle: "We couldn't load your saved people",
    searchPlaceholder: 'Name, organization, title, interest or your note',
  },
  profile: {
    title: 'My profile',
    consentLabel: 'Include my profile in the attendee directory',
    consentDescription:
      'Other verified conference attendees will be able to view the professional information you choose to share. You can remove your profile from the directory at any time.',
    emailConsentLabel: 'Share my contact email with other verified attendees',
    emailConsentDescription:
      'Your contact email will appear in your attendee directory profile. Your sign-in email remains private unless you independently choose to enter that address here.',
    private: 'Your profile is private.',
    visible: 'Your profile is visible to verified conference attendees.',
    noProfile: "You haven't created a conference profile. A profile is optional: your agenda works without one.",
    saved: 'Your profile has been updated.',
    created: 'Your profile has been created. It is private until you choose to include it in the attendee directory.',
    saveFailed: "We couldn't save your changes. Please try again.",
    unsaved: 'You have unsaved changes.',
    unsavedLeaveText: 'Your profile changes have not been saved. If you leave this page, they will be discarded.',
    emailChangeNotice:
      'Changing or removing your contact email turns off email sharing. After saving, you can choose to share the new address.',
    emailSharingEnded: 'Email sharing is now off because your contact email changed. Turn it on again in Directory settings to share the new address.',
    published: 'Your profile is now included in the attendee directory.',
    withdrawn: 'Your profile has been removed from the attendee directory.',
    emailShared: 'Your contact email is now shared in your directory profile.',
    emailHidden: 'Your contact email is no longer shared.',
    consentFailed: "We couldn't update your directory settings. Please try again.",
    removed: 'Your conference profile has been removed.',
    removeFailed: "We couldn't remove your profile. Please try again.",
    restrictedTitle: 'Your conference registration is no longer verified',
    restrictedText:
      "You can't edit or publish your profile, but you can remove it from the directory or delete it.",
    signInTitle: 'Sign in to manage your profile.',
    signInText: 'Your profile and directory settings are available to signed-in attendees.',
    ineligibleText:
      'Profiles are available to attendees whose conference registration has been verified. Sign in with the email address you used to register.',
    loadFailed: "We couldn't load your profile",
  },
  onboarding: {
    title: 'Make the most of your conference.',
    text: "Build your personal agenda and, if you'd like, connect with fellow conference attendees.",
    schedule: 'Explore the schedule',
    profile: 'Set up my profile',
    later: 'Not now',
  },
  more: {
    title: 'More',
    description: 'Conference information, resources and account options.',
  },
} as const
