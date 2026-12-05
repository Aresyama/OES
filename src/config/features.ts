import { prototypeEnabled } from '../prototype/prototypeConfig'

/**
 * Personal features (agenda, directory, attendee profile) are connected to the
 * database in later phases (007 and 008). Until then they exist only in
 * prototype mode; live mode shows an honest "not available yet" state and
 * never mixes live accounts with simulated private data.
 */
export const personalFeaturesConnected = prototypeEnabled
