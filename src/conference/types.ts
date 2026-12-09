/** Hex color string, e.g. "#173C34". */
export type HexColor = `#${string}`

export interface ConferenceBranding {
  primaryColor: HexColor
  secondaryColor: HexColor
  accentColor: HexColor
  subtleColor: HexColor
  backgroundColor: HexColor
  /** Logo image URL, or null until an official asset is provided. */
  logoUrl: string | null
}

export interface OrganizerContact {
  name: string | null
  email: string | null
  phone: string | null
  websiteUrl: string | null
}

/**
 * Conference-specific configuration. Values not yet known are null and must be
 * rendered as "to be announced" rather than invented.
 */
export interface ConferenceConfig {
  id: string
  slug: string
  name: string
  shortName: string
  year: number
  location: string
  /** ISO date (YYYY-MM-DD) in the conference time zone, or null if unannounced. */
  startDate: string | null
  endDate: string | null
  /** IANA time zone, e.g. "America/Los_Angeles". */
  timeZone: string
  branding: ConferenceBranding
  registrationUrl: string | null
  /** Additional labeled external registration links (optional). */
  registrationLinks?: ReadonlyArray<{ label: string; url: string }>
  organizerContact: OrganizerContact | null
  /** Official post-event evaluation link, or null until configured. */
  evaluationUrl: string | null
  welcomeMessage: string | null
  /** True while branding and content are temporary placeholders. */
  isPlaceholderContent: boolean
}
