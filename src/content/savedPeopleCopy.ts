import { NOTE_MAX_LENGTH } from '../directory/savedContactsApi'

/** Saved People and private note wording (Phase 015A.1). */
export const savedCopy = {
  saved: (name: string) => `Saved ${name} to Saved People.`,
  removed: (name: string) => `Removed ${name} from Saved People.`,
  saveFailed: "We couldn't save this person. Please check your connection and try again.",
  removeFailed: "We couldn't remove this person. Please try again.",
  unavailable: 'This person is no longer available in the attendee directory.',
  self: "You can't save your own profile.",
  conflict: 'Your note was changed on another device. Review the latest version and try again.',
} as const

export const removeSavedCopy = {
  title: 'Remove saved person?',
  text: 'This will also delete your private note about this person.',
  keep: 'Keep person',
  remove: 'Remove person',
} as const

export const noteCopy = {
  label: 'My private note',
  help: 'Only you can view this note in the app. Use it to remember conversations, potential collaborations or follow-up plans.',
  caution: 'Do not include sensitive personal information, passwords or confidential information.',
  saved: 'Private note saved.',
  deleted: 'Private note deleted.',
  failed: "We couldn't save your note. Your text is still here. Please check your connection and try again.",
  conflict:
    'This note was changed on another device. Your text is still here. The latest saved version is shown below; choose Save note again to replace it with your text.',
  unavailable: 'This person is no longer available in the attendee directory, so the note cannot be saved.',
  denied: 'Saved People is not available right now, so the note cannot be saved.',
  tooLong: (n: number) => `Your note is ${n.toLocaleString('en-US')} characters. Shorten it to ${NOTE_MAX_LENGTH.toLocaleString('en-US')} or fewer.`,
  unsavedLeave: 'Your private note has not been saved. If you leave this page, your changes will be lost.',
  deleteTitle: 'Delete private note?',
  deleteText: 'Your note is deleted. The person stays in your Saved People.',
} as const
