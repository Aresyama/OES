import { useUnsavedWork } from '../../pwa/unsavedWork'
import { FileText, ImageOff, Upload } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { assetPath, signAssetPaths } from '../../lib/assetUrls'
import { useAdminSession } from '../context'
import { classifyAdminError } from '../errors'
import { acceptFor, kindLabels, type AssetKind } from '../fileChecks'
import { uploadAsset } from '../uploads'

interface AssetFieldProps {
  label: string
  kind: AssetKind
  conferenceId: string
  /** Asset id, or '' for none. */
  value: string
  onChange: (assetId: string) => void
  hint?: string
}

/**
 * Upload, preview, replace and remove a conference file. A new upload only
 * becomes visible to attendees after the surrounding form is saved; until then
 * the published file stays in place.
 */
export function AssetField({ label, kind, conferenceId, value, onChange, hint }: AssetFieldProps) {
  const { api } = useAdminSession()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  useUnsavedWork(busy)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ assetId: string; url: string | null } | null>(null)

  useEffect(() => {
    if (!value) return
    let active = true
    void signAssetPaths(api.client, [assetPath(conferenceId, value)]).then((urls) => {
      if (active) setPreview({ assetId: value, url: urls.get(assetPath(conferenceId, value)) ?? null })
    })
    return () => {
      active = false
    }
  }, [api.client, conferenceId, value])

  const url = value && preview?.assetId === value ? preview.url : null

  const choose = async (file: File | undefined) => {
    if (!file || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = await uploadAsset(api.client, conferenceId, kind, file)
      if (result.ok) onChange(result.asset.id)
      else setError(result.cause ? `${result.message} ${classifyAdminError(result.cause).message}` : result.message)
    } catch (cause) {
      setError(classifyAdminError(cause).message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <fieldset className="flex flex-col gap-2 rounded-card border border-border p-3">
      <legend className="px-1 text-label">{label}</legend>
      {hint && <p className="text-meta">{hint}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {value ? (
          kind === 'document' ? (
            <p className="flex items-center gap-2 text-body">
              <FileText aria-hidden="true" size={20} />
              {url ? (
                <a href={url} target="_blank" rel="noreferrer noopener" className="font-semibold text-brand underline underline-offset-4">
                  Open the uploaded PDF
                </a>
              ) : (
                'PDF uploaded'
              )}
            </p>
          ) : url ? (
            <img src={url} alt={`Current ${kindLabels[kind]}`} className="size-20 rounded-button border border-border object-contain" />
          ) : (
            <p className="text-meta">Image uploaded (preview unavailable)</p>
          )
        ) : (
          <p className="flex items-center gap-2 text-meta">
            <ImageOff aria-hidden="true" size={18} /> No file
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          ref={input}
          id={id}
          type="file"
          accept={acceptFor(kind)}
          className="sr-only"
          onChange={(event) => void choose(event.target.files?.[0])}
          aria-label={`${value ? 'Replace' : 'Upload'} ${kindLabels[kind]}`}
        />
        <Button variant="secondary" size="sm" icon={<Upload aria-hidden="true" size={16} />} loading={busy} onClick={() => input.current?.click()}>
          {value ? 'Replace file' : 'Upload file'}
        </Button>
        {value && !busy && (
          <Button variant="ghost" size="sm" onClick={() => onChange('')}>
            Remove file
          </Button>
        )}
      </div>
      <p className="text-meta">
        {kind === 'document' ? 'PDF, up to 25 MB.' : 'PNG, JPEG or WebP, up to 5 MB and 8000 pixels.'} Changes take effect when you save.
      </p>
      {busy && <p role="status" className="text-meta">Uploading and checking the file…</p>}
      {error && (
        <Alert tone="error" live>
          {error}
        </Alert>
      )}
    </fieldset>
  )
}
