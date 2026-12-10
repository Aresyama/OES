import { useCallback, useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { TextInput } from '../components/ui/TextInput'
import { authErrorCopy, type AuthErrorKind } from './authErrors'
import { useCaptcha } from './CaptchaChallenge'
import { isValidCode, isValidEmail, normalizeEmail } from './email'
import { useRequiredLiveAuth } from './LiveAuthContext'

export const RESEND_COOLDOWN_SECONDS = 60

export const signInCopy = {
  emailTitle: 'Sign in to MeetCairn',
  emailDescription:
    "Enter the email address you used to register for this conference. We'll send you a verification code so you can sign in without a password.",
  emailLabel: 'Email address',
  sendCode: 'Send verification code',
  noPassword: 'You do not need a Google account or password.',
  invalidEmail: 'Enter a valid email address, like name@example.com.',
  codeTitle: 'Check your email',
  codeDescription: 'Enter the six-digit verification code sent to your email address.',
  codeLabel: 'Verification code',
  invalidCodeFormat: 'Enter the six-digit code from the email.',
  verify: 'Verify and sign in',
  resend: 'Resend code',
  changeEmail: 'Change email address',
  requested: 'Verification code requested. Email delivery can take a minute.',
  delivery: "If your verification code doesn't arrive, check your spam or junk folder, confirm your email address and try again.",
} as const

type Step = 'email' | 'code'

export interface SignInFlow {
  step: Step
  title: string
  description: ReactNode
  body: ReactNode
  footer: ReactNode
  reset: () => void
}

function useCountdown(): [number, (seconds: number) => void] {
  const [until, setUntil] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until === null) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [until])
  const remaining = until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000))
  return [
    remaining,
    (seconds) => {
      setNow(Date.now())
      setUntil(Date.now() + seconds * 1000)
    },
  ]
}

/**
 * Email one-time-code sign-in (Supabase signInWithOtp / verifyOtp). The
 * frontend cooldown is a courtesy; Supabase enforces the real limits.
 * Verification codes are never stored.
 */
export function useSignInFlow({ onAuthenticated }: { onAuthenticated: () => void }): SignInFlow {
  const auth = useRequiredLiveAuth()
  const formId = useId()
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<AuthErrorKind | null>(null)
  const [busy, setBusy] = useState(false)
  const [requested, setRequested] = useState(false)
  const [cooldown, startCooldown] = useCountdown()
  const captcha = useCaptcha()

  const reset = useCallback(() => {
    setStep('email')
    setCode('')
    setFieldError(null)
    setServerError(null)
    setRequested(false)
  }, [])

  const sendCode = async () => {
    if (busy) return
    setServerError(null)
    if (!isValidEmail(email)) {
      setFieldError(signInCopy.invalidEmail)
      return
    }
    setFieldError(null)
    if (captcha.enabled && !captcha.token) {
      setServerError('captcha')
      return
    }
    setBusy(true)
    // Each security-check token works once; a new challenge starts immediately.
    const result = await auth.requestCode(normalizeEmail(email), captcha.consume())
    setBusy(false)
    if (result.ok) {
      setEmail(normalizeEmail(email))
      setStep('code')
      setCode('')
      setRequested(true)
      startCooldown(RESEND_COOLDOWN_SECONDS)
    } else {
      setServerError(result.error)
      if (result.error === 'rate-limited' || result.error === 'email-rate-limited') startCooldown(RESEND_COOLDOWN_SECONDS)
    }
  }

  const verify = async () => {
    if (busy) return
    setServerError(null)
    if (!isValidCode(code)) {
      setFieldError(signInCopy.invalidCodeFormat)
      return
    }
    setFieldError(null)
    setBusy(true)
    const result = await auth.verifyCode(email, code)
    setBusy(false)
    if (result.ok) {
      setCode('')
      onAuthenticated()
    } else {
      setServerError(result.error)
    }
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void (step === 'email' ? sendCode() : verify())
  }

  const errorAlert = serverError && (
    <Alert tone="error" live>
      {authErrorCopy[serverError]}
    </Alert>
  )

  if (step === 'email') {
    return {
      step,
      title: signInCopy.emailTitle,
      description: signInCopy.emailDescription,
      reset,
      body: (
        <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
          <TextInput
            label={signInCopy.emailLabel}
            type="email"
            name="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            autoFocus
            value={email}
            error={fieldError ?? undefined}
            onChange={(event) => setEmail(event.target.value)}
          />
          <p className="text-meta">{signInCopy.noPassword}</p>
          {captcha.element}
          {errorAlert}
        </form>
      ),
      footer: (
        <Button
          type="submit"
          form={formId}
          loading={busy}
          disabled={(cooldown > 0 && (serverError === 'rate-limited' || serverError === 'email-rate-limited')) || (captcha.enabled && !captcha.token)}
        >
          {signInCopy.sendCode}
        </Button>
      ),
    }
  }

  return {
    step,
    title: signInCopy.codeTitle,
    description: signInCopy.codeDescription,
    reset,
    body: (
      <form id={formId} noValidate onSubmit={onSubmit} className="flex flex-col gap-3">
        {requested && (
          <Alert tone="info" live>
            {signInCopy.requested} <span className="font-semibold break-all">{email}</span>
          </Alert>
        )}
        <TextInput
          label={signInCopy.codeLabel}
          name="one-time-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          required
          autoFocus
          value={code}
          error={fieldError ?? undefined}
          onChange={(event) => setCode(event.target.value)}
          className="font-mono text-lg tracking-[0.3em]"
        />
        {errorAlert}
        <p className="text-meta">{signInCopy.delivery}</p>
        {cooldown === 0 && captcha.element}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={cooldown > 0 || busy || (captcha.enabled && !captcha.token)}
            onClick={() => void sendCode()}
          >
            {cooldown > 0 ? `${signInCopy.resend} (${cooldown}s)` : signInCopy.resend}
          </Button>
          <Button variant="secondary" size="sm" disabled={busy} onClick={reset}>
            {signInCopy.changeEmail}
          </Button>
        </div>
      </form>
    ),
    footer: (
      <Button type="submit" form={formId} loading={busy}>
        {signInCopy.verify}
      </Button>
    ),
  }
}
