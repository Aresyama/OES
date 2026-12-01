import { Navigate, type RouteObject } from 'react-router'
import { ConferenceLayout } from '../components/layout/ConferenceLayout'
import { appConfig } from '../config/appConfig'
import { conferencePath, type ConferenceSection } from '../conference/paths'
import { AdminPlaceholderPage } from '../pages/admin/AdminPlaceholderPage'
import { AttendeeDetailPage } from '../pages/attendee/AttendeeDetailPage'
import { AttendeesPage } from '../pages/attendee/AttendeesPage'
import { HomePage } from '../pages/attendee/HomePage'
import {
  AnnouncementDetailPage,
  AnnouncementsPage,
  HelpPage,
  InfoPage,
  ResourcesPage,
  SponsorsPage,
  VenueDetailPage,
  VenuesPage,
} from '../pages/attendee/InfoPages'
import { MorePage } from '../pages/attendee/MorePage'
import { MyAgendaPage } from '../pages/attendee/MyAgendaPage'
import { NotFoundPage } from '../pages/attendee/NotFoundPage'
import { ProfilePage } from '../pages/attendee/ProfilePage'
import { SchedulePage } from '../pages/attendee/SchedulePage'
import { SessionDetailPage } from '../pages/attendee/SessionDetailPage'
import { SpeakerDetailPage, SpeakersPage } from '../pages/attendee/SpeakerPages'
import { RootNotFoundPage } from '../pages/StandaloneNotFoundPage'
import { AppProviders } from '../state/AppProviders'

const demoSlug = appConfig.demoConferenceSlug

/** Phase 1 paths, redirected to the demonstration conference. */
const legacyRedirects: ReadonlyArray<[string, ConferenceSection]> = [
  ['schedule', 'schedule'],
  ['agenda', 'myAgenda'],
  ['attendees', 'attendees'],
  ['more', 'more'],
]

export const routes: RouteObject[] = [
  {
    element: <AppProviders />,
    children: [
      { path: '/', element: <Navigate to={conferencePath(demoSlug)} replace /> },
      ...legacyRedirects.map(([path, section]) => ({
        path: `/${path}`,
        element: <Navigate to={conferencePath(demoSlug, section)} replace />,
      })),
      {
        path: '/c/:conferenceSlug',
        element: <ConferenceLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'schedule', element: <SchedulePage /> },
          { path: 'sessions/:sessionId', element: <SessionDetailPage /> },
          { path: 'my-agenda', element: <MyAgendaPage /> },
          { path: 'attendees', element: <AttendeesPage /> },
          { path: 'attendees/:attendeeId', element: <AttendeeDetailPage /> },
          { path: 'more', element: <MorePage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: 'speakers', element: <SpeakersPage /> },
          { path: 'speakers/:speakerId', element: <SpeakerDetailPage /> },
          { path: 'venues', element: <VenuesPage /> },
          { path: 'venues/:venueId', element: <VenueDetailPage /> },
          { path: 'announcements', element: <AnnouncementsPage /> },
          { path: 'announcements/:announcementId', element: <AnnouncementDetailPage /> },
          { path: 'info', element: <InfoPage /> },
          { path: 'sponsors', element: <SponsorsPage /> },
          { path: 'resources', element: <ResourcesPage /> },
          { path: 'help', element: <HelpPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      { path: '/admin/*', element: <AdminPlaceholderPage /> },
      { path: '*', element: <RootNotFoundPage /> },
    ],
  },
]
