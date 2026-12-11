import type { ReactNode } from 'react'
import { Navigate, type RouteObject } from 'react-router'
import { ConferenceLayout } from '../components/layout/ConferenceLayout'
import { appConfig } from '../config/appConfig'
import { appMode } from '../config/appMode'
import { directoryConnected, profilesConnected } from '../config/features'
import { conferencePath, type ConferenceSection } from '../conference/paths'
import { AdminPlaceholderPage } from '../pages/admin/AdminPlaceholderPage'
import { AttendeeDetailPage } from '../pages/attendee/AttendeeDetailPage'
import { AttendeesPage } from '../pages/attendee/AttendeesPage'
import { FeatureUnavailablePage } from '../pages/attendee/FeatureUnavailablePage'
import { HomePage } from '../pages/attendee/HomePage'
import {
  AnnouncementDetailPage,
  AnnouncementsPage,
  HelpPage,
  PrivacyPage,
  InfoPage,
  ResourcesPage,
  SponsorsPage,
  VenueDetailPage,
  VenuesPage,
} from '../pages/attendee/InfoPages'
import { MorePage } from '../pages/attendee/MorePage'
import { InstallPage, OfflinePage } from '../pages/attendee/AppPages'
import { MyPresentationsPage } from '../pages/attendee/MyPresentationsPage'
import { OnlineRequired } from '../components/conference/OnlineRequired'
import { MyAgendaPage } from '../pages/attendee/MyAgendaPage'
import { NotFoundPage } from '../pages/attendee/NotFoundPage'
import { ProfilePage } from '../pages/attendee/ProfilePage'
import { SchedulePage } from '../pages/attendee/SchedulePage'
import { SessionDetailPage } from '../pages/attendee/SessionDetailPage'
import { SpeakerDetailPage, SpeakersPage } from '../pages/attendee/SpeakerPages'
import { RootNotFoundPage } from '../pages/StandaloneNotFoundPage'
import { AppProviders } from '../state/AppProviders'

const demoSlug = appConfig.demoConferenceSlug

/** Private features need a connection; saved offline information never covers them. */
const online = (feature: string, page: ReactNode) => <OnlineRequired feature={feature}>{page}</OnlineRequired>

/** Phase 1 paths, redirected to the demonstration conference. */
const legacyRedirects: ReadonlyArray<[string, ConferenceSection]> = [
  ['schedule', 'schedule'],
  ['agenda', 'myAgenda'],
  ['attendees', 'attendees'],
  ['more', 'more'],
]

type AdminPage = keyof typeof import('../pages/admin/adminPages')

/** Lazily loaded administration screen. */
const admin = (name: AdminPage) => ({
  lazy: async () => ({ Component: (await import('../pages/admin/adminPages'))[name] }),
})

const adminRoutes: RouteObject = {
  path: '/admin',
  ...admin('AdminRoot'),
  children: [
    { index: true, ...admin('AdminHomePage') },
    {
      path: 'c/:conferenceSlug',
      ...admin('AdminConferenceLayout'),
      children: [
        { index: true, ...admin('OverviewPage') },
        { path: 'settings', ...admin('SettingsPage') },
        { path: 'settings/create-next', ...admin('CreateNextConferencePage') },
        { path: 'preview', ...admin('DraftPreviewPage') },
        { path: 'schedule', ...admin('ScheduleAdminPage') },
        { path: 'schedule/:sessionId', ...admin('SessionEditorPage') },
        { path: 'program', ...admin('ProgramSetupPage') },
        { path: 'speakers', ...admin('SpeakersAdminPage') },
        { path: 'locations', ...admin('LocationsPage') },
        { path: 'announcements', ...admin('AnnouncementsAdminPage') },
        { path: 'resources', ...admin('ResourcesAdminPage') },
        { path: 'sponsors', ...admin('SponsorsAdminPage') },
        { path: 'info', ...admin('InfoAdminPage') },
        { path: 'files', ...admin('FilesPage') },
        { path: 'attendees', ...admin('AttendeesAdminPage') },
        { path: 'attendees/import', ...admin('ImportRegistrationsPage') },
        { path: 'attendees/history', ...admin('ImportHistoryPage') },
        { path: 'activity', ...admin('ActivityPage') },
        { path: '*', element: <Navigate to=".." replace /> },
      ],
    },
    { path: '*', element: <Navigate to="/admin" replace /> },
  ],
}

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
          { path: 'my-agenda', element: online('My Agenda', <MyAgendaPage />) },
          { path: 'attendees', element: directoryConnected ? online('Attendees', <AttendeesPage />) : <FeatureUnavailablePage feature="attendees" /> },
          {
            path: 'attendees/:attendeeId',
            element: directoryConnected ? online('Attendees', <AttendeeDetailPage />) : <FeatureUnavailablePage feature="attendees" />,
          },
          { path: 'more', element: <MorePage /> },
          { path: 'profile', element: profilesConnected ? online('My profile', <ProfilePage />) : <FeatureUnavailablePage feature="profile" /> },
          { path: 'my-presentations', element: online('My Presentations', <MyPresentationsPage />) },
          { path: 'install', element: <InstallPage /> },
          { path: 'offline', element: <OfflinePage /> },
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
          { path: 'privacy', element: <PrivacyPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      // Live: real sign-in, assignment check and MFA. Prototype: inert placeholder.
      appMode === 'live' ? adminRoutes : { path: '/admin/*', element: <AdminPlaceholderPage /> },
      // Live only: an account's own conference data, including ended or unavailable conferences.
      ...(appMode === 'live'
        ? [{ path: '/account/data', lazy: async () => ({ Component: (await import('../pages/account/AccountDataPage')).AccountDataPage }) }]
        : []),
      { path: '*', element: <RootNotFoundPage /> },
    ],
  },
]
