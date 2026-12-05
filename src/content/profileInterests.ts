/**
 * Suggested professional interests per conference, keyed by conference slug.
 * Content configuration, not a taxonomy: attendees can also add their own.
 * Conferences without an entry get no suggestions.
 */
const suggestionsBySlug: Readonly<Record<string, readonly string[]>> = {
  oes2027: [
    'Outdoor recreation',
    'Economic development',
    'Trails and infrastructure',
    'Conservation',
    'Land stewardship',
    'Sustainable tourism',
    'Destination management',
    'Outdoor access',
    'Community development',
    'Workforce development',
    'Education',
    'Public lands',
    'Outdoor industry',
    'Entrepreneurship',
    'Funding and investment',
    'Partnerships',
    'Policy and advocacy',
  ],
}

export function interestSuggestions(conferenceSlug: string): readonly string[] {
  return suggestionsBySlug[conferenceSlug.toLowerCase()] ?? []
}
