/**
 * FICTIONAL PROTOTYPE CONTENT for the oes2027 demonstration.
 * None of these dates, sessions, venues, speakers, attendees, sponsors or
 * announcements represent confirmed Outdoor Economy Summit 2027 information.
 */
import type {
  AttendeeProfile,
  ConferenceContent,
  Session,
  SessionSpeaker,
} from '../data/types'
import { prototypeSessionTypes, type PrototypeSessionTypeId } from '../data/sessionTypes'
import { toZonedIso } from '../lib/time'

const C = 'mock-oes2027'
const TZ = 'America/Los_Angeles'

const days = [
  { id: 'd1', conferenceId: C, date: '2027-10-05', title: 'Connect and Explore', order: 1 },
  { id: 'd2', conferenceId: C, date: '2027-10-06', title: 'Learn and Collaborate', order: 2 },
  { id: 'd3', conferenceId: C, date: '2027-10-07', title: 'Build and Act', order: 3 },
]
const dayDate = new Map(days.map((d) => [d.id, d.date]))

const tracks = [
  { id: 'trk-econ', name: 'Economic Development' },
  { id: 'trk-rec', name: 'Outdoor Recreation' },
  { id: 'trk-cons', name: 'Conservation and Stewardship' },
  { id: 'trk-comm', name: 'Community and Access' },
  { id: 'trk-tour', name: 'Tourism and Destination Management' },
  { id: 'trk-work', name: 'Workforce Development' },
  { id: 'trk-gen', name: 'General Programming' },
].map((t, i) => ({ ...t, conferenceId: C, order: i + 1 }))

const venues = [
  {
    id: 'ven-center',
    name: 'Summit Conference Center',
    description:
      'The primary demonstration conference venue, hosting keynote presentations, breakout sessions, networking activities and conference registration.',
  },
  {
    id: 'ven-outdoor',
    name: 'Outdoor Learning Site',
    description: 'A demonstration location representing outdoor learning and experiential conference programming.',
  },
  {
    id: 'ven-reception',
    name: 'Networking Reception Venue',
    description: 'A demonstration location representing an evening networking event.',
  },
].map((v, i) => ({
  ...v,
  conferenceId: C,
  address: null,
  city: null,
  region: null,
  postalCode: null,
  country: null,
  latitude: null,
  longitude: null,
  mapUrl: null,
  accessibilityNotes: null,
  parkingNotes: null,
  isIllustrative: true,
  order: i + 1,
}))

const rooms = [
  { id: 'rm-main', venueId: 'ven-center', name: 'Main Hall' },
  { id: 'rm-redwood', venueId: 'ven-center', name: 'Redwood Room' },
  { id: 'rm-coastal', venueId: 'ven-center', name: 'Coastal Room' },
  { id: 'rm-community', venueId: 'ven-center', name: 'Community Room' },
  { id: 'rm-lobby', venueId: 'ven-center', name: 'Conference Lobby' },
  { id: 'rm-field', venueId: 'ven-outdoor', name: 'Field Meeting Area' },
  { id: 'rm-workshop', venueId: 'ven-outdoor', name: 'Outdoor Workshop Area' },
  { id: 'rm-reception', venueId: 'ven-reception', name: 'Reception Area' },
].map((r, i) => ({ ...r, description: null, accessibilityNotes: null, order: i + 1 }))

const speakers = [
  {
    id: 'spk-morgan-reed',
    name: 'Morgan Reed',
    title: 'Director of Regional Economic Initiatives',
    organization: 'Redwood Regional Development Collaborative',
    bio: 'Morgan works with communities and regional partners to develop strategies that support resilient local economies. Their professional interests include outdoor recreation investment, community development and cross-sector collaboration.',
  },
  {
    id: 'spk-alex-rivera',
    name: 'Alex Rivera',
    title: 'Community Development Strategist',
    organization: 'North Coast Community Futures',
    bio: 'Alex supports community-driven economic development initiatives, with an emphasis on practical implementation, infrastructure investment and collaborative planning.',
  },
  {
    id: 'spk-jordan-ellis',
    name: 'Jordan Ellis',
    title: 'Director of Outdoor Access Programs',
    organization: 'Open Outdoors Collaborative',
    bio: 'Jordan develops programs that reduce barriers to outdoor recreation and strengthen community participation. Their work focuses on inclusive programming, partnerships and equitable access.',
  },
  {
    id: 'spk-taylor-brooks',
    name: 'Taylor Brooks',
    title: 'Recreation and Stewardship Specialist',
    organization: 'Western Landscapes Partnership',
    bio: 'Taylor works at the intersection of outdoor recreation, conservation and public land stewardship, supporting collaborative approaches to recreation planning and resource management.',
  },
  {
    id: 'spk-casey-morgan',
    name: 'Casey Morgan',
    title: 'Sustainable Tourism Advisor',
    organization: 'Coastal Destination Collaborative',
    bio: 'Casey advises communities and organizations on visitor management, sustainable tourism and destination development that reflects local priorities.',
  },
  {
    id: 'spk-avery-chen',
    name: 'Avery Chen',
    title: 'Workforce Development Program Manager',
    organization: 'Outdoor Careers Network',
    bio: 'Avery develops workforce initiatives that connect education, professional training and employment opportunities within the outdoor recreation sector.',
  },
].map((s) => ({ ...s, conferenceId: C, photoUrl: null, websiteUrl: null, linkedinUrl: null, featured: false }))

type SessionSeed = [
  id: string,
  day: string,
  start: string,
  end: string,
  title: string,
  type: PrototypeSessionTypeId,
  track: string,
  room: string,
  speakers: string[],
  description: string | null,
  notice?: string,
]

const seeds: SessionSeed[] = [
  // Day 1
  ['s-d1-registration', 'd1', '08:00', '09:00', 'Registration and Morning Coffee', 'registration', 'trk-gen', 'rm-lobby', [],
    'Check in, enjoy morning refreshments and begin connecting with fellow conference participants.'],
  ['s-d1-welcome', 'd1', '09:00', '09:30', 'Welcome to the Outdoor Economy Summit', 'presentation', 'trk-gen', 'rm-main', [],
    'An introduction to the summit, its goals and the opportunities for collaboration throughout the next three days.'],
  ['s-d1-keynote', 'd1', '09:30', '10:15', 'The Future of the Outdoor Economy', 'keynote', 'trk-econ', 'rm-main', ['spk-morgan-reed'],
    'Explore emerging opportunities for outdoor recreation to support resilient local economies, strengthen communities and create lasting environmental and social benefits.'],
  ['s-d1-break', 'd1', '10:15', '10:30', 'Morning Networking Break', 'break', 'trk-gen', 'rm-lobby', [], null],
  ['s-d1-resilient', 'd1', '10:30', '11:30', 'Building Resilient Outdoor Economies', 'panel', 'trk-econ', 'rm-redwood', ['spk-morgan-reed', 'spk-alex-rivera'],
    'A discussion of how communities can diversify their economies and build durable partnerships through outdoor recreation.'],
  ['s-d1-access', 'd1', '10:30', '11:30', 'Expanding Equitable Access to the Outdoors', 'workshop', 'trk-comm', 'rm-coastal', ['spk-jordan-ellis'],
    'Identify practical strategies for reducing participation barriers and creating more inclusive outdoor recreation opportunities.'],
  ['s-d1-partnerships', 'd1', '10:30', '11:30', 'Recreation and Conservation Partnerships', 'presentation', 'trk-cons', 'rm-community', ['spk-taylor-brooks'],
    'Examine collaborative approaches that balance recreation demand, ecological stewardship and long-term resource protection.'],
  ['s-d1-lunch', 'd1', '11:45', '13:00', 'Networking Lunch', 'meal', 'trk-gen', 'rm-main', [], null],
  ['s-d1-destination', 'd1', '13:00', '14:00', 'Destination Development Without Losing Community Identity', 'panel', 'trk-tour', 'rm-redwood', ['spk-casey-morgan', 'spk-alex-rivera'],
    'Discuss how destinations can welcome visitors while maintaining community character, local priorities and environmental values.'],
  ['s-d1-workforce', 'd1', '13:00', '14:00', 'The Outdoor Industry Workforce', 'presentation', 'trk-work', 'rm-coastal', ['spk-avery-chen'],
    'Explore workforce needs, career pathways and partnerships supporting the growing outdoor recreation sector.'],
  ['s-d1-lab', 'd1', '14:15', '15:30', 'Community Collaboration Lab', 'workshop', 'trk-comm', 'rm-community', ['spk-jordan-ellis', 'spk-morgan-reed'],
    'Participate in a facilitated workshop focused on developing collaborative solutions to shared community challenges.'],
  ['s-d1-reflection', 'd1', '15:45', '16:30', 'Day One Reflection and Discussion', 'networking', 'trk-gen', 'rm-main', [],
    'Share insights, identify common challenges and connect with potential collaborators.'],
  ['s-d1-reception', 'd1', '17:30', '19:00', 'Welcome Networking Reception', 'networking', 'trk-gen', 'rm-reception', [],
    "An informal opportunity to meet other conference participants and continue conversations from the day's programming."],
  // Day 2
  ['s-d2-coffee', 'd2', '08:00', '09:00', 'Coffee and Community Connections', 'networking', 'trk-gen', 'rm-lobby', [], null],
  ['s-d2-keynote', 'd2', '09:00', '10:00', 'Investing in Outdoor Recreation Infrastructure', 'keynote', 'trk-econ', 'rm-main', ['spk-alex-rivera'],
    'Examine the role of infrastructure investment, partnerships and strategic planning in building sustainable outdoor recreation economies.'],
  ['s-d2-trails', 'd2', '10:15', '11:15', 'Trail Systems as Community Assets', 'presentation', 'trk-rec', 'rm-redwood', ['spk-taylor-brooks'],
    'Explore how trail networks contribute to community health, economic activity and regional connectivity.'],
  ['s-d2-visitor', 'd2', '10:15', '11:15', 'Visitor Management and Sustainable Tourism', 'workshop', 'trk-tour', 'rm-coastal', ['spk-casey-morgan'],
    'Develop approaches for managing visitation while protecting natural resources and supporting positive community outcomes.'],
  ['s-d2-next-workforce', 'd2', '10:15', '11:15', 'Developing the Next Outdoor Workforce', 'panel', 'trk-work', 'rm-community', ['spk-avery-chen', 'spk-jordan-ellis'],
    'Discuss education, training and mentorship opportunities that prepare individuals for careers in the outdoor sector.'],
  ['s-d2-lunch', 'd2', '11:30', '12:45', 'Networking Lunch', 'meal', 'trk-gen', 'rm-main', [], null],
  ['s-d2-field', 'd2', '13:00', '15:00', 'Outdoor Recreation Field Experience', 'field-experience', 'trk-rec', 'rm-field', ['spk-taylor-brooks', 'spk-casey-morgan'],
    'A demonstration of experiential conference programming focused on recreation infrastructure, stewardship and visitor experiences.',
    'Sample notice: participation details will be provided with confirmed event information.'],
  ['s-d2-funding', 'd2', '13:00', '14:00', 'Funding Strategies for Outdoor Recreation Projects', 'presentation', 'trk-econ', 'rm-redwood', ['spk-morgan-reed'],
    'Examine funding approaches, partnerships and resource development strategies for outdoor recreation initiatives.'],
  ['s-d2-impact', 'd2', '14:15', '15:00', 'Measuring Community Impact', 'workshop', 'trk-comm', 'rm-coastal', ['spk-alex-rivera'],
    'Explore practical methods for evaluating the community and economic outcomes of outdoor recreation investments.'],
  ['s-d2-roundtables', 'd2', '15:30', '16:30', 'Regional Partnership Roundtables', 'networking', 'trk-gen', 'rm-main', [],
    'Small-group discussions connecting participants with shared regional priorities and professional interests.'],
  // Day 3
  ['s-d3-coffee', 'd3', '08:00', '09:00', 'Morning Coffee and Networking', 'networking', 'trk-gen', 'rm-lobby', [], null],
  ['s-d3-keynote', 'd3', '09:00', '09:45', 'From Ideas to Implementation', 'keynote', 'trk-gen', 'rm-main', ['spk-jordan-ellis'],
    'Consider how conference conversations can become practical initiatives, meaningful partnerships and measurable community outcomes.'],
  ['s-d3-action-plan', 'd3', '10:00', '11:00', 'Creating an Outdoor Economy Action Plan', 'workshop', 'trk-econ', 'rm-redwood', ['spk-morgan-reed', 'spk-alex-rivera'],
    'Develop a practical framework for establishing priorities, identifying partners and moving outdoor economy initiatives forward.'],
  ['s-d3-stewardship', 'd3', '10:00', '11:00', 'Stewardship and Long-Term Sustainability', 'panel', 'trk-cons', 'rm-coastal', ['spk-taylor-brooks', 'spk-casey-morgan'],
    'Explore strategies for maintaining recreation infrastructure, supporting conservation and building long-term organizational capacity.'],
  ['s-d3-careers', 'd3', '10:00', '11:00', 'Career Pathways and Emerging Opportunities', 'presentation', 'trk-work', 'rm-community', ['spk-avery-chen'],
    'Review opportunities for career development, cross-sector collaboration and expanding participation in the outdoor economy.'],
  ['s-d3-closing-conversation', 'd3', '11:15', '12:00', 'Closing Community Conversation', 'closing', 'trk-gen', 'rm-main', [],
    'Reflect on key themes, identify opportunities for continued collaboration and share commitments for future action.'],
  ['s-d3-closing-remarks', 'd3', '12:00', '12:15', 'Conference Closing Remarks', 'closing', 'trk-gen', 'rm-main', [],
    'Closing reflections, acknowledgments and information about continuing engagement after the conference.'],
]

const sessions: Session[] = seeds.map(([id, dayId, start, end, title, typeId, trackId, roomId, , description, notice]) => {
  const date = dayDate.get(dayId)!
  return {
    id,
    conferenceId: C,
    dayId,
    title,
    description,
    typeId,
    trackId,
    roomId,
    startsAt: toZonedIso(date, start, TZ),
    endsAt: toZonedIso(date, end, TZ),
    notice: notice ?? null,
    scheduleStatus: 'scheduled' as const,
    featured: typeId === 'keynote',
  }
})

const sessionSpeakers: SessionSpeaker[] = seeds.flatMap(([id, , , , , , , , speakerIds]) =>
  speakerIds.map((speakerId, order) => ({ sessionId: id, speakerId, order })),
)

const announcements = [
  {
    id: 'ann-welcome',
    title: 'Welcome to the Summit',
    priority: 'information' as const,
    body: "We're excited to welcome you to the Outdoor Economy Summit. Explore the conference schedule, build your personal agenda and connect with participating attendees throughout the event.",
    publishedAt: '2026-11-16T09:00:00-08:00',
    expiresAt: null,
  },
  {
    id: 'ann-plan',
    title: 'Plan Your Conference Experience',
    priority: 'information' as const,
    body: "Use My Agenda to save sessions you're interested in attending. You can save overlapping sessions and make your final selections during the conference.",
    publishedAt: '2026-11-23T09:00:00-08:00',
    expiresAt: null,
  },
  {
    id: 'ann-field',
    title: 'Field Experience Information',
    priority: 'update' as const,
    body: 'Participants interested in outdoor field experiences should review the session details. Confirmed meeting locations and participation instructions will be available with the final conference schedule.',
    publishedAt: '2027-09-27T10:00:00-07:00',
    expiresAt: null,
  },
  {
    id: 'ann-urgent-demo',
    title: 'Demonstration Schedule Update',
    priority: 'urgent' as const,
    body: 'This is a sample urgent announcement demonstrating how important conference updates will appear in the application. It does not represent an actual schedule change.',
    publishedAt: '2027-10-06T07:30:00-07:00',
    expiresAt: '2027-10-06T18:00:00-07:00',
  },
].map((a) => ({ ...a, conferenceId: C }))

const resources = [
  { id: 'res-program', title: 'Conference Program', description: 'The full conference program will be available to download.', kind: 'document' as const },
  { id: 'res-presentations', title: 'Presentation Materials', description: 'Slides and handouts shared by presenters.', kind: 'document' as const },
  { id: 'res-evaluation', title: 'Conference Evaluation', description: 'Share feedback about your conference experience.', kind: 'evaluation' as const },
  { id: 'res-post', title: 'Post-Conference Resources', description: 'Recordings, summaries and follow-up materials.', kind: 'other' as const },
].map((r, i) => ({ ...r, conferenceId: C, status: 'coming-soon' as const, url: null, order: i + 1 }))

const sponsors = [
  { id: 'sp-conference-partner', name: 'Example Conference Partner', tier: 'Conference Partner' },
  { id: 'sp-community-partner', name: 'Example Community Partner', tier: 'Community Partner' },
  { id: 'sp-supporting', name: 'Example Supporting Organization', tier: 'Supporting Organization' },
].map((s, i) => ({
  ...s,
  conferenceId: C,
  description: 'Fictional placeholder organization used to demonstrate the sponsor layout.',
  logoUrl: null,
  websiteUrl: null,
  isPlaceholder: true,
  order: i + 1,
}))

const information = [
  {
    id: 'info-registration',
    title: 'Registration and Check-In',
    body: 'Conference registration and payment processing are handled separately from this application. Confirmed registration and check-in information will be provided by conference organizers.',
  },
  {
    id: 'info-parking',
    title: 'Parking and Transportation',
    body: 'Confirmed parking, transportation and arrival information will be available before the conference.',
  },
  {
    id: 'info-accessibility',
    title: 'Accessibility',
    body: 'Conference organizers will provide venue accessibility information and accommodation contact details before the event.',
  },
  { id: 'info-wifi', title: 'Wireless Internet', body: 'Conference Wi-Fi information will be provided when available.' },
  {
    id: 'info-outdoor',
    title: 'Outdoor Activities',
    body: 'Review individual outdoor activity descriptions for confirmed meeting locations, participation requirements and preparation instructions.',
  },
  { id: 'info-support', title: 'Conference Support', body: 'Organizer contact information will be provided before the conference.' },
].map((item, i) => ({ ...item, conferenceId: C, isPending: true, order: i + 1 }))

export const oes2027SampleContent: ConferenceContent = {
  conferenceId: C,
  isSample: true,
  welcomeMessage:
    'Welcome to the Outdoor Economy Summit. Explore three days of conversations, collaboration and hands-on learning focused on strengthening outdoor recreation economies, supporting thriving communities and connecting people to the outdoors.',
  days,
  sessionTypes: prototypeSessionTypes.map((t) => ({ ...t })),
  tracks,
  venues,
  rooms,
  speakers,
  sessions,
  sessionSpeakers,
  announcements,
  resources,
  sponsors,
  information,
}

type DirectorySeed = [first: string, last: string, organization: string, title: string, interests: string[], optIn?: boolean]

const directorySeeds: DirectorySeed[] = [
  ['Riley', 'Bennett', 'Regional Recreation Collaborative', 'Program Director', ['Outdoor Access', 'Community Development']],
  ['Cameron', 'Lee', 'Coastal Trails Partnership', 'Project Manager', ['Trails', 'Stewardship']],
  ['Devon', 'Parker', 'Community Futures Network', 'Economic Development Specialist', ['Economic Development', 'Partnerships']],
  ['Jamie', 'Torres', 'Outdoor Workforce Alliance', 'Training Coordinator', ['Workforce Development', 'Education']],
  ['Quinn', 'Foster', 'Sustainable Destinations Group', 'Tourism Specialist', ['Tourism', 'Visitor Management']],
  ['Drew', 'Sullivan', 'Open Spaces Initiative', 'Recreation Planner', ['Recreation Planning', 'Conservation']],
  ['Hayden', 'Kim', 'North Coast Community Collaborative', 'Community Engagement Manager', ['Community Access', 'Partnerships']],
  ['Reese', 'Mitchell', 'Recreation Innovation Network', 'Program Manager', ['Outdoor Recreation', 'Workforce Development']],
  ['Alex', 'Monroe', 'Regional Conservation Collaborative', 'Stewardship Coordinator', ['Conservation', 'Trails']],
  ['Rowan', 'Davis', 'Community Enterprise Partnership', 'Development Advisor', ['Economic Development', 'Tourism']],
  ['Skyler', 'James', 'Outdoor Education Collective', 'Education Coordinator', ['Education', 'Outdoor Access']],
  ['Casey', 'Nguyen', 'Regional Planning Network', 'Planning Specialist', ['Infrastructure', 'Community Development']],
  // Not opted in: must never appear in the directory (used by tests).
  ['Parker', 'Hollis', 'Private Example Organization', 'Analyst', ['Trails'], false],
  ['Morgan', 'Vale', 'Another Example Organization', 'Coordinator', ['Tourism'], false],
]

/** Fictional attendee profiles. Includes records that have not opted in. */
export const oes2027SampleAttendees: AttendeeProfile[] = directorySeeds.map(
  ([firstName, lastName, organization, title, interests, optIn = true]) => ({
    id: `att-${firstName}-${lastName}`.toLowerCase(),
    conferenceId: C,
    firstName,
    lastName,
    organization,
    title,
    bio: null,
    interests,
    websiteUrl: null,
    linkedinUrl: null,
    publicEmail: null,
    showPublicEmail: false,
    directoryOptIn: optIn,
  }),
)

/** Representative moments for the development-only time simulation control. */
export const oes2027PreviewMoments: ReadonlyArray<{ id: string; label: string; iso: string }> = [
  { id: 'before', label: 'Before: Sept 28, 2027, 9:00 AM', iso: '2027-09-28T09:00:00-07:00' },
  { id: 'day1', label: 'During: Day 1, 10:45 AM', iso: '2027-10-05T10:45:00-07:00' },
  { id: 'day2', label: 'During: Day 2, 1:30 PM', iso: '2027-10-06T13:30:00-07:00' },
  { id: 'day3', label: 'During: Day 3, 9:15 AM', iso: '2027-10-07T09:15:00-07:00' },
  { id: 'after', label: 'After: Oct 12, 2027, 9:00 AM', iso: '2027-10-12T09:00:00-07:00' },
]
