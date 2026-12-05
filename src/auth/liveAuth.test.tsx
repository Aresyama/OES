import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFakeClient, fakeSession } from '../test/fakeSupabase'
import { axeViolations } from '../test/renderRoute'
import { useLiveAuth } from './LiveAuthContext'
import { LiveAuthProvider } from './LiveAuthProvider'
import { signInCopy, useSignInFlow } from './SignInFlow'

function Status() {
  const auth = useLiveAuth()
  return (
    <p data-testid="status">
      {auth?.status}:{auth?.user?.id ?? 'none'}:{auth?.aal ?? 'none'}
    </p>
  )
}

function Flow({ onAuthenticated }: { onAuthenticated: () => void }) {
  const flow = useSignInFlow({ onAuthenticated })
  return (
    <section aria-labelledby="flow-title">
      <h2 id="flow-title">{flow.title}</h2>
      <div>{flow.description}</div>
      {flow.body}
      {flow.footer}
    </section>
  )
}

function SignOut() {
  const auth = useLiveAuth()
  return (
    <button type="button" onClick={() => void auth?.signOut()}>
      Test sign out
    </button>
  )
}

function setup(options: Parameters<typeof createFakeClient>[0] = {}) {
  const fake = createFakeClient(options)
  const onAuthenticated = vi.fn()
  render(
    <LiveAuthProvider client={fake.client}>
      <main>
        <Status />
        <Flow onAuthenticated={onAuthenticated} />
        <SignOut />
      </main>
    </LiveAuthProvider>,
  )
  return { fake, onAuthenticated, user: userEvent.setup() }
}

const status = () => screen.getByTestId('status').textContent

async function requestCode(user: ReturnType<typeof userEvent.setup>, email = 'Person@Example.TEST ') {
  await user.type(screen.getByLabelText(/^Email address/), email)
  await user.click(screen.getByRole('button', { name: signInCopy.sendCode }))
  await screen.findByRole('heading', { name: signInCopy.codeTitle })
}

afterEach(() => vi.useRealTimers())

describe('live authentication', () => {
  it('initializes, then shows the guest sign-in form with the specified copy', async () => {
    setup()
    await waitFor(() => expect(status()).toBe('signed-out:none:none'))
    expect(screen.getByRole('heading', { name: 'Sign in to MeetCairn' })).toBeInTheDocument()
    expect(screen.getByText(signInCopy.emailDescription)).toBeInTheDocument()
    expect(screen.getByText('You do not need a Google account or password.')).toBeInTheDocument()
    const input = screen.getByLabelText(/^Email address/)
    expect(input).toHaveAttribute('type', 'email')
    expect(input).toHaveAttribute('autocomplete', 'email')
    expect(input).toHaveAttribute('inputmode', 'email')
    expect(await axeViolations()).toEqual([])
  })

  it('restores an existing session and initializes the minimal account record', async () => {
    const { fake } = setup({ session: fakeSession('user-9'), aal: 'aal1' })
    await waitFor(() => expect(status()).toBe('signed-in:user-9:aal1'))
    const index = fake.raw.from.mock.calls.findIndex((call) => call[0] === 'user_profiles')
    const builder = fake.raw.from.mock.results[index]?.value as { upsert: ReturnType<typeof vi.fn>; then: ReturnType<typeof vi.fn> }
    expect(builder.upsert).toHaveBeenCalledWith({ user_id: 'user-9' }, { onConflict: 'user_id', ignoreDuplicates: true })
    // The request is actually sent (supabase-js builders are lazy until then()).
    await waitFor(() => expect(builder.then).toHaveBeenCalled())
  })

  it('validates the email before requesting a code', async () => {
    const { fake, user } = setup()
    await user.type(screen.getByLabelText(/^Email address/), 'not-an-email')
    await user.click(screen.getByRole('button', { name: signInCopy.sendCode }))
    expect(await screen.findByText(signInCopy.invalidEmail)).toBeInTheDocument()
    expect(screen.getByLabelText(/^Email address/)).toHaveAttribute('aria-invalid', 'true')
    expect(fake.raw.auth.signInWithOtp).not.toHaveBeenCalled()
  })

  it('requests a code with a conservatively normalized email and shows the code step', async () => {
    const { fake, user } = setup()
    await requestCode(user, '  Jane.Doe+Summit@Example.ORG ')
    expect(fake.raw.auth.signInWithOtp).toHaveBeenCalledTimes(1)
    expect(fake.raw.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'jane.doe+summit@example.org',
      options: { shouldCreateUser: true },
    })
    expect(screen.getByText(signInCopy.codeDescription)).toBeInTheDocument()
    expect(screen.getByText(/Verification code requested/)).toBeInTheDocument()
    expect(screen.getByText(signInCopy.delivery)).toBeInTheDocument()
    const code = screen.getByLabelText(/^Verification code/)
    expect(code).toHaveAttribute('autocomplete', 'one-time-code')
    expect(code).toHaveAttribute('inputmode', 'numeric')
    expect(await axeViolations()).toEqual([])
  })

  it('prevents duplicate code requests while one is in flight', async () => {
    const { fake } = setup()
    let release: () => void = () => {}
    fake.raw.auth.signInWithOtp.mockImplementationOnce(
      () => new Promise((resolve) => (release = () => resolve({ data: { user: null, session: null }, error: null }))),
    )
    fireEvent.change(screen.getByLabelText(/^Email address/), { target: { value: 'person@example.test' } })
    const send = screen.getByRole('button', { name: signInCopy.sendCode })
    fireEvent.click(send)
    fireEvent.click(send)
    fireEvent.click(send)
    expect(fake.raw.auth.signInWithOtp).toHaveBeenCalledTimes(1)
    await act(async () => release())
  })

  it('shows the rate-limit message from the server', async () => {
    const { fake, user } = setup()
    fake.raw.auth.signInWithOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { status: 429, code: 'over_email_send_rate_limit', message: 'raw server text' },
    })
    await user.type(screen.getByLabelText(/^Email address/), 'person@example.test')
    await user.click(screen.getByRole('button', { name: signInCopy.sendCode }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many verification requests have been made. Please wait before requesting another code.',
    )
    expect(screen.queryByText('raw server text')).not.toBeInTheDocument()
  })

  it('shows the network message when the service cannot be reached', async () => {
    const { fake, user } = setup()
    fake.raw.auth.signInWithOtp.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await user.type(screen.getByLabelText(/^Email address/), 'person@example.test')
    await user.click(screen.getByRole('button', { name: signInCopy.sendCode }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "We couldn't connect to the sign-in service. Check your internet connection and try again.",
    )
  })

  it('rejects malformed codes locally and invalid or expired codes from the server', async () => {
    const { fake, user, onAuthenticated } = setup()
    await requestCode(user)
    await user.type(screen.getByLabelText(/^Verification code/), '12a')
    await user.click(screen.getByRole('button', { name: signInCopy.verify }))
    expect(await screen.findByText(signInCopy.invalidCodeFormat)).toBeInTheDocument()
    expect(fake.raw.auth.verifyOtp).not.toHaveBeenCalled()

    fake.raw.auth.verifyOtp.mockResolvedValueOnce({
      data: { session: null, user: null } as never,
      error: { status: 403, code: 'otp_expired', message: 'Token has expired or is invalid' },
    })
    await user.clear(screen.getByLabelText(/^Verification code/))
    await user.type(screen.getByLabelText(/^Verification code/), '123 456')
    await user.click(screen.getByRole('button', { name: signInCopy.verify }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That verification code is invalid or has expired. Please try again or request a new code.',
    )
    expect(fake.raw.auth.verifyOtp).toHaveBeenCalledWith({ email: 'person@example.test', token: '123456', type: 'email' })
    expect(onAuthenticated).not.toHaveBeenCalled()
  })

  it('verifies a code and establishes the session', async () => {
    const { user, onAuthenticated } = setup()
    await requestCode(user)
    await user.type(screen.getByLabelText(/^Verification code/), '654321')
    await user.click(screen.getByRole('button', { name: signInCopy.verify }))
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(status()).toBe('signed-in:user-1:aal1'))
  })

  it('enforces a resend cooldown and allows resending after it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { fake } = setup()
    fireEvent.change(screen.getByLabelText(/^Email address/), { target: { value: 'person@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: signInCopy.sendCode }))
    const resend = await screen.findByRole('button', { name: /Resend code \(60s\)/ })
    expect(resend).toBeDisabled()
    // First tick lets React register the countdown interval, then wait out the cooldown.
    await act(async () => {
      vi.advanceTimersByTime(1_000)
    })
    await act(async () => {
      vi.advanceTimersByTime(60_000)
    })
    const ready = await screen.findByRole('button', { name: 'Resend code' })
    expect(ready).toBeEnabled()
    fireEvent.click(ready)
    await waitFor(() => expect(fake.raw.auth.signInWithOtp).toHaveBeenCalledTimes(2))
  })

  it('lets the person change the email address', async () => {
    const { user } = setup()
    await requestCode(user)
    await user.click(screen.getByRole('button', { name: signInCopy.changeEmail }))
    expect(await screen.findByRole('heading', { name: signInCopy.emailTitle })).toBeInTheDocument()
  })

  it('signs out and follows identity changes from other tabs', async () => {
    const { fake, user } = setup({ session: fakeSession('user-a') })
    await waitFor(() => expect(status()).toBe('signed-in:user-a:aal1'))
    act(() => fake.setSession(fakeSession('user-b', 'other@example.test')))
    await waitFor(() => expect(status()).toBe('signed-in:user-b:aal1'))
    await user.click(screen.getByRole('button', { name: 'Test sign out' }))
    await waitFor(() => expect(status()).toBe('signed-out:none:none'))
    expect(fake.raw.auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
  })
})
