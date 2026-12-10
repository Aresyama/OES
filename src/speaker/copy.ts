/** Speaker-account interface copy (event-neutral). */
export const speakerSectionCopy = {
  heading: "You're a speaker at this conference.",
  disclosureLabel: "Show that I'm a speaker in the attendee directory",
  disclosureText:
    "Other verified attendees will be able to see that you're a conference speaker and open your published speaker profile.",
  copied: 'Speaker information copied into your profile draft. Review it and choose Save changes to keep it.',
} as const

export const myPresentationsCopy = {
  title: 'My Presentations',
  notSpeakerTitle: 'No speaker profile linked to your account',
  notSpeakerText:
    'When conference organizers link your account to your speaker profile, your published presentations appear here. Contact the organizers if you are a speaker and expected to see them.',
  unpublishedTitle: 'Your speaker profile is not published yet',
  unpublishedText: 'Your presentations will appear here once the organizers publish your speaker profile.',
  noSessionsTitle: 'No published presentations yet',
  noSessionsText: 'Presentations assigned to you appear here once the organizers publish them.',
} as const
