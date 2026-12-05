import { prototypeEnabled } from '../prototype/prototypeConfig'

/**
 * Feature availability by mode. The personal agenda is connected in both
 * modes: prototype mode keeps the simulated demo agenda in this browser, live
 * mode stores it in Supabase (`agenda_entries`, Phase 007). The attendee
 * directory and profiles are connected in Phase 008; until then live mode
 * shows "Not available yet" and never mixes real accounts with simulated data.
 */
export const agendaConnected = true
export const directoryAndProfileConnected = prototypeEnabled
