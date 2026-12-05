import { Navigate, type RouteObject } from 'react-router'
import { ConferenceLayout } from '../components/layout/ConferenceLayout'
import { appConfig } from '../config/appConfig'
import { appMode } from '../config/appMode'
import { personalFeaturesConnected } from '../config/features'
import { conferencePath, type ConferenceSection } from '../conference/paths'
import { AdminPage } from '../pages/admin/AdminPage'
import { AdminPlaceholderPage } from '../pages/admin/AdminPlaceholderPage'
import { AttendeeDetailPage } from '../pages/attendee/AttendeeDetailPage'
import { AttendeesPage } from '../pages/attendee/AttendeesPage'
import { FeatureUnavailablePage } from '../pages/attendee/FeatureUnavailablePage'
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
          { path: 'my-agenda', element: personalFeaturesConnected ? <MyAgendaPage /> : <FeatureUnavailablePage feature="agenda" /> },
          { path: 'attendees', element: personalFeaturesConnected ? <AttendeesPage /> : <FeatureUnavailablePage feature="attendees" /> },
          {
            path: 'attendees/:attendeeId',
            element: personalFeaturesConnected ? <AttendeeDetailPage /> : <FeatureUnavailablePage feature="attendees" />,
          },
          { path: 'more', element: <MorePage /> },
          { path: 'profile', element: personalFeaturesConnected ? <ProfilePage /> : <FeatureUnavailablePage feature="profile" /> },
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
      // Live: real sign-in, assignment check and MFA. Prototype: inert placeholder.
      { path: '/admin/*', element: appMode === 'live' ? <AdminPage /> : <AdminPlaceholderPage /> },
      { path: '*', element: <RootNotFoundPage /> },
    ],
  },
]
