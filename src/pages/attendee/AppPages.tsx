import { CloudDownload, MonitorSmartphone, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { useConference } from '../../conference/context'
import { conferencePath } from '../../conference/paths'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useSavedAtLabel } from '../../hooks/useSavedAtLabel'
import { useOffline } from '../../offline/context'
import { OFFLINE_MAX_AGE_DAYS } from '../../offline/policy'
import { detectInstallPlatform, installInstructions, type InstallPlatform } from '../../pwa/installPlatform'
import { isStandalone, promptInstall, usePwaState } from '../../pwa/pwaState'
import { useAnnounce, useContentStatus } from '../../state/contexts'
import { BackLink } from './shared'

const platformOrder: readonly InstallPlatform[] = ['ios-safari', 'android', 'desktop-chromium', 'desktop-safari', 'other']

/** Installation is optional; this page never interrupts normal use. */
export function InstallPage() {
  const conference = useConference()
  const announce = useAnnounce()
  const pwa = usePwaState()
  const [outcome, setOutcome] = useState<'accepted' | 'dismissed' | null>(null)
  useDocumentTitle('Install the conference app', conference.shortName)
  const standalone = isStandalone()
  const platform = detectInstallPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0)
  const primary = installInstructions[platform]
  const others = platformOrder.filter((p) => p !== platform && !(platform === 'ios-other' && p === 'ios-safari'))

  const install = async () => {
    const result = await promptInstall()
    if (result === 'unavailable') return
    setOutcome(result)
    announce(result === 'accepted' ? 'The conference app is being installed.' : 'Installation canceled.')
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink to={conferencePath(conference.slug, 'more')} label="Back to More" />
      <PageHeader
        title="Install the conference app"
        description="Keep the conference schedule and information easy to access from your home screen. No app store download is required."
      />
      {standalone || pwa.installedNow ? (
        <Alert tone="success" title="You're using the installed app">
          You can open it from your home screen, dock or app list. To remove it, use your device's usual way of removing apps.
        </Alert>
      ) : (
        <>
          {pwa.canPromptInstall && (
            <Card className="flex flex-col gap-3">
              <p className="text-body">Your browser can install the app directly.</p>
              <div>
                <Button icon={<MonitorSmartphone aria-hidden="true" size={18} />} onClick={() => void install()}>
                  Install app
                </Button>
              </div>
            </Card>
          )}
          {outcome === 'dismissed' && <Alert tone="info" live>Installation was canceled. You can keep using the conference app in your browser.</Alert>}
          <section aria-labelledby="install-this-device" className="flex flex-col gap-3">
            <SectionHeader id="install-this-device" title={primary.heading} description="Instructions for this browser." />
            <Card>
              <ol className="ml-5 flex list-decimal flex-col gap-2 text-body">
                {primary.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {primary.note && <p className="mt-3 text-meta">{primary.note}</p>}
            </Card>
          </section>
          <details className="rounded-card border border-border bg-surface p-4">
            <summary className="min-h-11 cursor-pointer content-center text-card-heading">Instructions for other devices</summary>
            <div className="mt-3 flex flex-col gap-4">
              {others.map((p) => (
                <div key={p}>
                  <h3 className="text-card-heading">{installInstructions[p].heading}</h3>
                  <ol className="mt-1 ml-5 flex list-decimal flex-col gap-1 text-body">
                    {installInstructions[p].steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </details>
        </>
      )}
      <section aria-labelledby="install-notes" className="flex flex-col gap-2">
        <SectionHeader id="install-notes" title="Good to know" level={2} />
        <ul className="ml-5 flex list-disc flex-col gap-2 text-body">
          <li>Installing is optional. The conference app works the same way in your browser.</li>
          <li>
            The installed app may ask you to sign in again. On iPhone and iPad it keeps its own sign-in, separate from Safari.
          </li>
          <li>
            The app icon is set when you install it. Changing the conference logo later does not change the icon on devices where the
            app is already installed.
          </li>
          <li>To use the schedule without a connection, also save the conference information for offline use.</li>
        </ul>
      </section>
    </div>
  )
}

/** Save, refresh and remove public conference information on this device. */
export function OfflinePage() {
  const conference = useConference()
  const offline = useOffline()
  const { offlineSavedAt } = useContentStatus()
  const announce = useAnnounce()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [done, setDone] = useState<'saved' | 'removed' | null>(null)
  const savedLabel = useSavedAtLabel(offline.savedAt)
  useDocumentTitle('Offline access', conference.shortName)

  const save = async () => {
    setDone(null)
    const ok = await offline.save()
    if (ok) {
      setDone('saved')
      announce('Conference information saved for offline use.')
    }
  }
  const remove = async () => {
    await offline.remove()
    setConfirmRemove(false)
    setDone('removed')
    announce('Saved conference information removed from this device.')
  }

  const saved = offline.status === 'saved'
  return (
    <div className="flex flex-col gap-6">
      <BackLink to={conferencePath(conference.slug, 'more')} label="Back to More" />
      <PageHeader
        title="Save conference information for offline use"
        description="Keep the public conference information on this device so you can browse it without an internet connection."
      />

      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-section-heading">Status on this device</h2>
          {saved ? <Badge tone="success">Ready offline</Badge> : <Badge tone="neutral">Not saved</Badge>}
        </div>
        {offline.status === 'checking' && <p className="text-body">Checking this device…</p>}
        {saved && <p className="text-body">Saved on {savedLabel}.</p>}
        {offline.status === 'none' && <p className="text-body">Conference information is not saved on this device.</p>}
        {offline.status === 'expired' && (
          <p className="text-body">
            The saved copy from {savedLabel} is more than {OFFLINE_MAX_AGE_DAYS} days old and is no longer shown. Refresh it while you
            are connected.
          </p>
        )}
        {offline.status === 'unsupported' && (
          <Alert tone="warning">This browser does not allow saving information on this device (for example in private browsing).</Alert>
        )}
        {done === 'saved' && <Alert tone="success" live>Saved. You can now browse this conference's public information offline.</Alert>}
        {done === 'removed' && <Alert tone="success" live>Removed. Your account and everything else are unchanged.</Alert>}
        {offline.error && (
          <Alert tone="error" live>
            {offline.error === 'offline'
              ? 'You appear to be offline. Connect to the internet and try again.'
              : offline.error === 'storage'
                ? 'There is not enough storage available on this device, or the browser blocked it. Nothing was changed.'
                : offline.error === 'unavailable'
                  ? 'This conference is no longer available, so nothing was saved.'
                  : 'The information could not be saved. Any copy saved earlier is unchanged. Try again.'}
          </Alert>
        )}
        {offlineSavedAt ? (
          <p className="text-meta">Saving and refreshing need an internet connection.</p>
        ) : (
          offline.status !== 'unsupported' &&
          offline.status !== 'checking' && (
            <div className="flex flex-wrap gap-2">
              <Button
                icon={saved || offline.status === 'expired' ? <RotateCw aria-hidden="true" size={18} /> : <CloudDownload aria-hidden="true" size={18} />}
                loading={offline.busy}
                onClick={() => void save()}
              >
                {offline.busy ? 'Saving…' : saved || offline.status === 'expired' ? 'Refresh saved information' : 'Save for offline use'}
              </Button>
              {(saved || offline.status === 'expired') && (
                <Button variant="secondary" icon={<Trash2 aria-hidden="true" size={18} />} onClick={() => setConfirmRemove(true)}>
                  Remove saved information
                </Button>
              )}
            </div>
          )
        )}
        {confirmRemove && (
          <div className="flex flex-col gap-2 rounded-card border border-border p-3">
            <p className="text-body">Remove the saved conference information from this device? Your account is not affected.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" onClick={() => void remove()}>
                Remove
              </Button>
              <Button variant="secondary" onClick={() => setConfirmRemove(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>

      <section aria-labelledby="offline-included" className="flex flex-col gap-2">
        <SectionHeader id="offline-included" title="What is saved" />
        <p className="text-body">
          Published conference details, days, sessions, session types and tracks, speaker biographies, venues and rooms, special
          instructions, conference information, sponsors, resource descriptions and the most recent announcements.
        </p>
      </section>
      <section aria-labelledby="offline-excluded" className="flex flex-col gap-2">
        <SectionHeader id="offline-excluded" title="What is never saved" />
        <p className="text-body">
          Your agenda, your profile, the attendee directory, your account and sign-in details, and anything only organizers can see.
          Photos, logos and uploaded documents are not saved either; download documents separately while you are online if you need them.
          To keep your personal agenda available offline, export it to your calendar from My Agenda.
        </p>
      </section>
      <section aria-labelledby="offline-limits" className="flex flex-col gap-2">
        <SectionHeader id="offline-limits" title="Limits" />
        <ul className="ml-5 flex list-disc flex-col gap-2 text-body">
          <li>
            Saved information can be out of date. Session times, locations and announcements may change, and changes reach this device
            only when it reconnects. Follow organizer instructions for current updates.
          </li>
          <li>While you are online, the saved copy is refreshed automatically after the app loads new information.</li>
          <li>Saved information older than {OFFLINE_MAX_AGE_DAYS} days is not shown until it is refreshed online.</li>
          <li>Maps, directions and external websites need a connection.</li>
          <li>Your browser may remove saved information when the device is low on storage.</li>
          <li>This app is not an emergency alert service.</li>
        </ul>
      </section>
    </div>
  )
}
