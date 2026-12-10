import { useEffect, useId, useState, type FormEvent } from 'react'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LoadingState } from '../components/ui/States'
import { TextInput } from '../components/ui/TextInput'
import { mfaCopy } from './authCopy'
import { authErrorCopy, classifyAuthError } from './authErrors'
import { isValidCode, normalizeCode } from './email'
import { useRequiredLiveAuth } from './LiveAuthContext'


type Factor = { id: string; factor_type: string; status: string }

function errorText(error: unknown): string {
  const kind = classifyAuthError(error)
  if (kind === 'invalid-code') return mfaCopy.invalidCode
  if (kind === 'rate-limited') return mfaCopy.rateLimited
  if (kind === 'network' || kind === 'offline') return mfaCopy.network
  if (kind === 'unavailable') return authErrorCopy.unavailable
  return mfaCopy.unknown
}

function CodeForm({ onVerify, busy, error }: { onVerify: (code: string) => void; busy: boolean; error: string | null }) {
  const formId = useId()
  const [code, setCode] = useState('')
  const [formatError, setFormatError] = useState<string | null>(null)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!isValidCode(code)) {
      setFormatError(mfaCopy.invalidFormat)
      return
    }
    setFormatError(null)
    onVerify(normalizeCode(code))
    setCode('')
  }
  return (
    <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-3">
      <TextInput
        label={mfaCopy.codeLabel}
        name="totp"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        required
        autoFocus
        value={code}
        error={formatError ?? undefined}
        onChange={(event) => setCode(event.target.value)}
        className="font-mono text-lg tracking-[0.3em]"
      />
      {error && (
        <Alert tone="error" live>
          {error}
        </Alert>
      )}
      <div>
        <Button type="submit" loading={busy}>
          {mfaCopy.verify}
        </Button>
      </div>
    </form>
  )
}

/**
 * Authenticator-app (TOTP) MFA using the official Supabase MFA APIs. Setup
 * secrets and QR codes live only in component state while enrollment is on
 * screen; they are never stored or logged. Verified factors are never
 * removed here, and there is no bypass.
 */
export function AdminMfa({ onVerified }: { onVerified?: () => void } = {}) {
  const auth = useRequiredLiveAuth()
  const mfa = auth.client.auth.mfa
  const [factors, setFactors] = useState<Factor[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [enrollment, setEnrollment] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    mfa
      .listFactors()
      .then(({ data, error: listError }) => {
        if (!active) return
        if (listError || !data) setLoadError(true)
        else setFactors((data.all ?? []) as Factor[])
      })
      .catch(() => active && setLoadError(true))
    return () => {
      active = false
    }
  }, [mfa, attempt])

  const retryLoad = () => {
    setLoadError(false)
    setAttempt((n) => n + 1)
  }

  const verified = factors?.find((f) => f.factor_type === 'totp' && f.status === 'verified') ?? null

  const verify = async (factorId: string, code: string) => {
    setBusy(true)
    setError(null)
    const { error: verifyError } = await mfa.challengeAndVerify({ factorId, code })
    setBusy(false)
    if (verifyError) {
      setError(errorText(verifyError))
      return
    }
    setEnrollment(null)
    await auth.refreshAssurance()
    onVerified?.()
  }

  const startEnrollment = async () => {
    setBusy(true)
    setError(null)
    // Recover from an interrupted setup: remove only UNVERIFIED authenticator factors.
    for (const f of factors ?? []) {
      if (f.factor_type === 'totp' && f.status === 'unverified') await mfa.unenroll({ factorId: f.id })
    }
    const { data, error: enrollError } = await mfa.enroll({ factorType: 'totp', friendlyName: 'MeetCairn administrator' })
    setBusy(false)
    if (enrollError || !data) {
      setError(errorText(enrollError))
      return
    }
    setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
  }

  if (loadError) {
    return (
      <Alert tone="error" title="Authenticator settings could not be loaded">
        <p>{mfaCopy.network}</p>
        <Button variant="secondary" size="sm" className="mt-2" onClick={retryLoad}>
          Try again
        </Button>
      </Alert>
    )
  }
  if (!factors) return <LoadingState label="Loading authenticator settings" />

  if (verified) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-body">{mfaCopy.challengeIntro}</p>
        <CodeForm busy={busy} error={error} onVerify={(code) => void verify(verified.id, code)} />
      </div>
    )
  }

  if (enrollment) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-body">{mfaCopy.scanQr}</p>
        <img
          src={enrollment.qr}
          alt="QR code for adding MeetCairn administrator sign-in to an authenticator app"
          width={200}
          height={200}
          className="self-start rounded-card border border-border bg-white p-2"
        />
        <div className="flex flex-col gap-1">
          <p className="text-meta">{mfaCopy.manualSetup}</p>
          <code className="self-start rounded-button bg-brand-subtle px-2 py-1 font-mono text-body break-all select-all">
            {enrollment.secret}
          </code>
        </div>
        <CodeForm busy={busy} error={error} onVerify={(code) => void verify(enrollment.id, code)} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-body">{mfaCopy.enrollIntro}</p>
      {error && (
        <Alert tone="error" live>
          {error}
        </Alert>
      )}
      <div>
        <Button loading={busy} onClick={() => void startEnrollment()}>
          {mfaCopy.startEnroll}
        </Button>
      </div>
    </div>
  )
}
