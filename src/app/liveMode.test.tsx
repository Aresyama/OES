import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_USER, prototypeEnabled } from '../prototype/prototypeConfig'
import { demoSessionKey } from '../state/agendaStorage'
import { setStoredValue } from '../state/localStore'
import { createFakeClient, fakeSession, type FakeOptions } from '../test/fakeSupabase'
import { liveTables } from '../test/liveFixtures'
import { axeViolations, renderRoute } from '../test/renderRoute'

// This file runs the real route tree in LIVE mode with a stand-in Supabase client.
const state = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../config/appMode', () => ({ appMode: 'live', sampleDataNotice: true, resolveAppMode: () => 'live' }))
vi.mock('../lib/supabase', () => ({
  getSupabaseClient: () => state.client,
  isSupabaseConfigured: () => Boolean(state.client),
}))

function useFake(options: FakeOptions = {}) {
  const fake = createFakeClient({ tables: liveTables, ...options })
  state.client = fake.client
  return fake
}

const adminRows = [{ conference_id: 'conf-1', conferences: { id: 'conf-1', slug: 'oes2027', name: 'Outdoor Economy Summit 2027', status: 'published' } }]

async function signInThroughDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Account' }))
  const dialog = await screen.findByRole('dialog', { name: 'Account' })
  await user.click(within(dialog).getByRole('button', { name: 'Sign in' }))
  await user.type(await screen.findByLabelText(/^Email address/), 'attendee@example.test')
  await user.click(screen.getByRole('button', { name: 'Send verification code' }))
  await user.type(await screen.findByLabelText(/^Verification code/), '123456')
  await user.click(screen.getByRole('button', { name: 'Verify and sign in' }))
}

beforeEach(() => {
  state.client = null
})

describe('live mode', () => {
  it('shows uploaded speaker photographs through signed URLs', async () => {
    const speaker = { ...(liveTables.speakers[0] as object), photo_asset_id: 'asset-1' }
    useFake({ tables: { ...liveTables, speakers: [speaker] } })
    const { container } = renderRoute('/c/oes2027/speakers/spk-1')
    await screen.findByRole('heading', { name: 'Morgan Reed' })
    await waitFor(() => expect(container.querySelector('img[src*="conf-1/asset-1"]')).not.toBeNull())
  })

  it('disables prototype mode entirely', () => {
    expect(prototypeEnabled).toBe(false)
  })

  it('fails safely when Supabase is not configured', async () => {
    renderRoute('/c/oes2027')
    expect(await screen.findByRole('heading', { name: 'This site is not available right now' })).toBeInTheDocument()
    expect(screen.queryByText(/Prototype preview/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Demo sign-in/)).not.toBeInTheDocument()
  })

  it('renders conference content from Supabase with the development data label', async () => {
    useFake()
    renderRoute('/c/oes2027')
    expect(await screen.findByText('Welcome to the live development conference.')).toBeInTheDocument()
    expect(screen.getByText('Development site · Fictional sample conference data')).toBeInTheDocument()
    expect(screen.queryByText(/Prototype preview/)).not.toBeInTheDocument()
    expect(screen.getByText(/Build your personal agenda/)).toBeInTheDocument()
  })

  it('shows live sessions with agenda controls', async () => {
    useFake()
    renderRoute('/c/oes2027/schedule?day=day-1')
    expect(await screen.findByText('The Future of the Outdoor Economy (live)')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Add to My Agenda/ }).length).toBeGreaterThan(0)
  })

  it('asks guests to sign in for the directory and profile and never shows simulated attendees', async () => {
    useFake({ session: null })
    const first = renderRoute('/c/oes2027/attendees')
    expect(await screen.findByRole('heading', { name: 'Directory available to verified attendees' })).toBeInTheDocument()
    expect(screen.queryByText(/demo sign-in/)).not.toBeInTheDocument()
    expect(screen.queryByText('Riley Bennett')).not.toBeInTheDocument()
    first.unmount()
    renderRoute('/c/oes2027/profile')
    expect(await screen.findByRole('heading', { name: 'Sign in to manage your profile.' })).toBeInTheDocument()
    expect(screen.queryByText(/Sam Carter/)).not.toBeInTheDocument()
  })

  it('shows not found for an unknown or unpublished conference', async () => {
    useFake({ tables: { ...liveTables, conferences: [] } })
    renderRoute('/c/hidden2028')
    expect(await screen.findByRole('heading', { name: /not found/i })).toBeInTheDocument()
  })

  it('reports content failures without falling back to sample content', async () => {
    useFake({ tableErrors: { sessions: true } })
    renderRoute('/c/oes2027')
    expect(await screen.findByText('Conference services are temporarily unavailable')).toBeInTheDocument()
    expect(screen.getByText('Conference services are temporarily unavailable. Please try again shortly.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
    expect(screen.queryByText(/Sam Carter/)).not.toBeInTheDocument()
  })

  it('gives connection advice instead when the device is offline (Phase 014)', async () => {
    useFake({ tableErrors: { sessions: true } })
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      renderRoute('/c/oes2027')
      expect(await screen.findByText('Connect to the internet and try again.')).toBeInTheDocument()
      expect(screen.queryByText(/temporarily unavailable/)).not.toBeInTheDocument()
    } finally {
      onLine.mockRestore()
    }
  })

  it('ignores prototype browser data: a stored demo session grants nothing', async () => {
    useFake()
    setStoredValue(demoSessionKey, { userId: DEMO_USER.id })
    renderRoute('/c/oes2027')
    expect(await screen.findByRole('button', { name: 'Account' })).toBeInTheDocument()
    expect(screen.queryByText(DEMO_USER.displayName)).not.toBeInTheDocument()
  })

  it('signs in with an email code and verifies an eligible registration', async () => {
    const fake = useFake({ rpcResult: 'verified' })
    const user = userEvent.setup()
    renderRoute('/c/oes2027')
    await signInThroughDialog(user)
    expect(await screen.findByRole('heading', { name: 'Make the most of your conference.' })).toBeInTheDocument()
    expect(screen.getByText('Your conference registration has been verified.')).toBeInTheDocument()
    expect(fake.raw.rpc).toHaveBeenCalledWith('verify_conference_membership', { p_conference_id: 'conf-1' })
    expect(await axeViolations()).toEqual([])
  })

  it('treats an unmatched registration as a normal state with recovery options', async () => {
    const fake = useFake({ rpcResult: 'not_matched' })
    const user = userEvent.setup()
    renderRoute('/c/oes2027')
    await signInThroughDialog(user)
    const dialog = await screen.findByRole('dialog', { name: "We couldn't match your conference registration." })
    expect(within(dialog).getByText(/sign in using the email address you used to register/)).toBeInTheDocument()
    expect(within(dialog).getByText(/may not have been imported yet/)).toBeInTheDocument()
    for (const name of ['Try again', 'Use a different email address', 'Continue browsing']) {
      expect(within(dialog).getByRole('button', { name })).toBeInTheDocument()
    }
    expect(within(dialog).getByRole('link', { name: 'View registration information' })).toHaveAttribute('href', '/c/oes2027/info')

    await user.click(within(dialog).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(fake.raw.rpc).toHaveBeenCalledTimes(2))

    await user.click(within(dialog).getByRole('button', { name: 'Use a different email address' }))
    expect(await screen.findByRole('heading', { name: 'Sign in to MeetCairn' })).toBeInTheDocument()
    expect(fake.raw.auth.signOut).toHaveBeenCalled()
  })

  it('shows the owner their email, access status, admin entry point and sign-out', async () => {
    const fake = useFake({ session: fakeSession('user-1', 'owner@example.test'), rpcResult: 'not_matched', tables: { ...liveTables, conference_admins: adminRows } })
    const user = userEvent.setup()
    renderRoute('/c/oes2027')
    await user.click(await screen.findByRole('button', { name: /^Account: signed in/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Account' })
    expect(within(dialog).getByText('owner@example.test')).toBeInTheDocument()
    await waitFor(() => expect(within(dialog).getByText('Registration not matched')).toBeInTheDocument())
    expect(within(dialog).getByRole('link', { name: 'Open administrator sign-in' })).toHaveAttribute('href', '/admin')
    await user.click(within(dialog).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(fake.raw.auth.signOut).toHaveBeenCalledWith({ scope: 'local' }))
    expect(await screen.findByRole('button', { name: 'Account' })).toBeInTheDocument()
  })
})

describe('live administrator access', () => {
  it('requires sign-in', async () => {
    useFake()
    renderRoute('/admin')
    expect(await screen.findByRole('heading', { name: 'Sign-in required' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sign in to MeetCairn' })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })

  it('denies signed-in accounts without an assignment', async () => {
    useFake({ session: fakeSession(), tables: { ...liveTables, conference_admins: [] } })
    renderRoute('/admin')
    expect(await screen.findByRole('heading', { name: 'Access denied' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Administration' })).not.toBeInTheDocument()
  })

  it('requires additional verification at aal1 and enrolls an authenticator', async () => {
    const fake = useFake({
      session: fakeSession(),
      aal: 'aal1',
      tables: { ...liveTables, conference_admins: adminRows },
      factors: [
        { id: 'old-unverified', factor_type: 'totp', status: 'unverified' },
        { id: 'phone', factor_type: 'phone', status: 'unverified' },
      ],
    })
    const user = userEvent.setup()
    renderRoute('/admin')
    expect(await screen.findByRole('heading', { name: 'Additional verification required' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Overview' })).not.toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Set up authenticator app' }))
    // Interrupted setup recovery removes only the unverified authenticator factor.
    expect(fake.raw.auth.mfa.unenroll).toHaveBeenCalledTimes(1)
    expect(fake.raw.auth.mfa.unenroll).toHaveBeenCalledWith({ factorId: 'old-unverified' })
    expect(await screen.findByRole('img', { name: /QR code/ })).toBeInTheDocument()
    expect(screen.getByText('SETUPKEY123')).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])

    await user.type(screen.getByLabelText(/^Authenticator code/), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify' }))
    expect(fake.raw.auth.mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'factor-new', code: '123456' })
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.queryByText('SETUPKEY123')).not.toBeInTheDocument()
  })

  it('challenges an existing factor and reports a wrong code without granting access', async () => {
    const fake = useFake({
      session: fakeSession(),
      aal: 'aal1',
      tables: { ...liveTables, conference_admins: adminRows },
      factors: [{ id: 'verified-1', factor_type: 'totp', status: 'verified' }],
    })
    fake.raw.auth.mfa.challengeAndVerify.mockResolvedValueOnce({
      data: {},
      error: { status: 422, code: 'mfa_verification_failed' },
    })
    const user = userEvent.setup()
    renderRoute('/admin')
    expect(await screen.findByText('Enter the six-digit code from your authenticator app to continue.')).toBeInTheDocument()
    expect(fake.raw.auth.mfa.enroll).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText(/^Authenticator code/), '000000')
    await user.click(screen.getByRole('button', { name: 'Verify' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That code is incorrect or has expired.')
    expect(screen.getByRole('heading', { name: 'Additional verification required' })).toBeInTheDocument()
    expect(fake.raw.auth.mfa.unenroll).not.toHaveBeenCalled()
  })

  it('opens the assigned conference for an administrator at aal2', async () => {
    useFake({ session: fakeSession(), aal: 'aal2', tables: { ...liveTables, conference_admins: adminRows } })
    renderRoute('/admin')
    expect(await screen.findByRole('heading', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getAllByText('Outdoor Economy Summit 2027').length).toBeGreaterThan(0)
    expect(screen.getByRole('navigation', { name: 'Administration' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Publication readiness' })).toBeInTheDocument()
    expect(await axeViolations()).toEqual([])
  })
})
