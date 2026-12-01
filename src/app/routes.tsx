import { Navigate, type RouteObject } from 'react-router'
import { ConferenceLayout } from '../components/layout/ConferenceLayout'
import { appConfig } from '../config/appConfig'
import { conferencePath, type ConferenceSection } from '../conference/paths'
import { AdminPlaceholderPage } from '../pages/admin/AdminPlaceholderPage'
import { AttendeesPage } from '../pages/attendee/AttendeesPage'
import { HomePage } from '../pages/attendee/HomePage'
import { MorePage } from '../pages/attendee/MorePage'
import { MyAgendaPage } from '../pages/attendee/MyAgendaPage'
import { NotFoundPage } from '../pages/attendee/NotFoundPage'
import { SchedulePage } from '../pages/attendee/SchedulePage'
import { RootNotFoundPage } from '../pages/StandaloneNotFoundPage'

const demoSlug = appConfig.demoConferenceSlug

/** Phase 1 paths, redirected to the demonstration conference. */
const legacyRedirects: ReadonlyArray<[string, ConferenceSection]> = [
  ['schedule', 'schedule'],
  ['agenda', 'myAgenda'],
  ['attendees', 'attendees'],
  ['more', 'more'],
]

export const routes: RouteObject[] = [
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
      { path: 'my-agenda', element: <MyAgendaPage /> },
      { path: 'attendees', element: <AttendeesPage /> },
      { path: 'more', element: <MorePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  { path: '/admin/*', element: <AdminPlaceholderPage /> },
  { path: '*', element: <RootNotFoundPage /> },
]
