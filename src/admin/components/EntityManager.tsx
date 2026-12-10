import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useFlash } from '../useFlash'
import { useState, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { SearchInput } from '../../components/ui/SearchInput'
import { EmptyState } from '../../components/ui/States'
import type { ManagedTable } from '../api'
import { useAdminConference, useAdminLoad, useAdminSession } from '../context'
import { classifyAdminError, CONFLICT_MESSAGE } from '../errors'
import { ConfirmDialog, ErrorAlert, Flash, LoadGate, PublicationBadge } from './common'
import { fromFormValues, toFormValues, type FieldDef, type FormValues } from '../forms'
import { RecordForm } from './RecordForm'

export interface BaseRow {
  id: string
  updated_at: string
  status?: string
}

export interface EntityConfig<T extends BaseRow> {
  table: ManagedTable
  singular: string
  plural: string
  order: string
  fields: readonly FieldDef[] | ((rows: T[]) => readonly FieldDef[])
  defaults?: FormValues
  label: (row: T) => string
  meta?: (row: T) => ReactNode
  /** Draft/published workflow on a `status` column. */
  publishable?: boolean
  validate?: (values: FormValues) => Record<string, string>
  /** Prepares a row for the form (for values shown differently, such as local times). */
  toForm?: (row: T) => Record<string, unknown>
  /** Adjusts database values before saving; return a string to reject with that message. */
  transform?: (values: Record<string, unknown>, row: T | null) => Record<string, unknown> | string
  /** Explains what publishing does, shown in the confirmation. */
  publishNote?: string
  emptyText?: string
  sort?: (a: T, b: T) => number
  /** Extra text matched by the list search (the label is always matched). */
  searchText?: (row: T) => string
  /** Related management shown below the form when editing an existing record (outside the form). */
  editorExtra?: (row: T) => ReactNode
}

type Editing<T> = { mode: 'create' } | { mode: 'edit'; row: T; keep?: FormValues | null }

/**
 * List, create, edit, publish, unpublish and delete records of one content
 * type. Every change is confirmed by the database before the list changes;
 * a concurrent edit by another organizer shows a conflict instead of
 * overwriting it.
 */
export function EntityManager<T extends BaseRow>({ config, intro }: { config: EntityConfig<T>; intro?: ReactNode }) {
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const state = useAdminLoad(() => api.listRows<T>(config.table, conference.id, config.order), [api, conference.id, config.table])
  const [editing, setEditing] = useState<Editing<T> | null>(null)
  const [flash, setFlash] = useFlash()
  const [pending, setPending] = useState<{ row: T; action: 'publish' | 'unpublish' | 'delete' } | null>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [conflictNotice, setConflictNotice] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const rows = state.data ? (config.sort ? [...state.data].sort(config.sort) : state.data) : []
  const q = query.trim().toLowerCase()
  const visible = q ? rows.filter((row) => `${config.label(row)} ${config.searchText?.(row) ?? ''}`.toLowerCase().includes(q)) : rows
  const fields = typeof config.fields === 'function' ? config.fields(rows) : config.fields

  const save = async (values: FormValues): Promise<string | null> => {
    const base = fromFormValues(fields, values)
    const data = config.transform ? config.transform(base, editing?.mode === 'edit' ? editing.row : null) : base
    if (typeof data === 'string') return data
    try {
      if (editing?.mode === 'edit') {
        const result = await api.updateRow<T>(config.table, editing.row.id, editing.row.updated_at, data)
        if (result.status === 'conflict') {
          await state.reload()
          const latest = (await api.listRows<T>(config.table, conference.id, config.order)).find((r) => r.id === editing.row.id)
          if (!latest) {
            setEditing(null)
            setConflictNotice('This item was removed by another organizer.')
            return null
          }
          setEditing({ mode: 'edit', row: latest, keep: values })
          setConflictNotice(CONFLICT_MESSAGE)
          return CONFLICT_MESSAGE
        }
        state.setData((list) => list.map((r) => (r.id === result.row!.id ? result.row! : r)))
        setFlash(`${config.singular} saved.`)
      } else {
        const row = await api.insertRow<T>(config.table, { ...data, conference_id: conference.id })
        state.setData((list) => [...list, row])
        setFlash(`${config.singular} created${config.publishable ? ' as a draft' : ''}.`)
      }
      setEditing(null)
      setConflictNotice(null)
      return null
    } catch (error) {
      return classifyAdminError(error).message
    }
  }

  const runAction = async () => {
    if (!pending || busy) return
    setBusy(true)
    setActionError(null)
    try {
      if (pending.action === 'delete') {
        await api.deleteRow(config.table, pending.row.id)
        state.setData((list) => list.filter((r) => r.id !== pending.row.id))
        setFlash(`${config.singular} deleted.`)
      } else {
        const status = pending.action === 'publish' ? 'published' : 'draft'
        const result = await api.updateRow<T>(config.table, pending.row.id, pending.row.updated_at, { status })
        if (result.status === 'conflict') {
          await state.reload()
          setActionError(CONFLICT_MESSAGE)
          return
        }
        state.setData((list) => list.map((r) => (r.id === result.row!.id ? result.row! : r)))
        setFlash(`${config.singular} ${status === 'published' ? 'published' : 'moved to draft'}.`)
      }
      setPending(null)
    } catch (error) {
      setActionError(classifyAdminError(error).message)
    } finally {
      setBusy(false)
    }
  }

  if (editing) {
    const row = editing.mode === 'edit' ? editing.row : null
    return (
      <div className="flex flex-col gap-3">
        {conflictNotice && <ErrorAlert error={conflictNotice} />}
        <RecordForm
          key={row ? `${row.id}:${row.updated_at}` : 'new'}
          title={row ? `Edit ${config.singular.toLowerCase()}: ${config.label(row)}` : `New ${config.singular.toLowerCase()}`}
          fields={fields}
          initial={toFormValues(fields, row ? (config.toForm ? config.toForm(row) : (row as unknown as Record<string, unknown>)) : null, config.defaults)}
          keepValues={editing.mode === 'edit' ? editing.keep : null}
          conferenceId={conference.id}
          validate={config.validate}
          submitLabel={row ? 'Save changes' : `Create ${config.singular.toLowerCase()}`}
          onSubmit={save}
          onCancel={() => {
            setEditing(null)
            setConflictNotice(null)
          }}
        />
        {row && config.editorExtra?.(row)}
      </div>
    )
  }

  const verb = pending?.action
  return (
    <div className="flex flex-col gap-4">
      {intro}
      <Flash message={flash} />
      <div>
        <Button icon={<Plus aria-hidden="true" size={18} />} onClick={() => setEditing({ mode: 'create' })}>
          Add {config.singular.toLowerCase()}
        </Button>
      </div>
      <LoadGate state={state} label={config.plural.toLowerCase()}>
        {() =>
          rows.length === 0 ? (
            <EmptyState title={`No ${config.plural.toLowerCase()} yet`} description={config.emptyText} />
          ) : (
            <>
            <div className="flex flex-col gap-1 sm:max-w-sm">
              <SearchInput label={`Search ${config.plural.toLowerCase()}`} hideLabel={false} value={query} onChange={(e) => setQuery(e.target.value)} />
              <p role="status" className="text-meta">
                {visible.length} of {rows.length} {config.plural.toLowerCase()}
              </p>
            </div>
            <ul className="flex flex-col gap-2" aria-label={config.plural}>
              {visible.map((row) => (
                <li key={row.id} className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-card-heading break-words">{config.label(row)}</p>
                    <div className="flex flex-wrap items-center gap-2 text-meta">
                      {config.publishable && row.status && <PublicationBadge status={row.status} />}
                      {config.meta?.(row)}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" icon={<Pencil aria-hidden="true" size={16} />} onClick={() => setEditing({ mode: 'edit', row })}>
                      Edit <span className="sr-only">{config.label(row)}</span>
                    </Button>
                    {config.publishable && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setActionError(null)
                          setPending({ row, action: row.status === 'published' ? 'unpublish' : 'publish' })
                        }}
                      >
                        {row.status === 'published' ? 'Unpublish' : 'Publish'}
                        {' '}<span className="sr-only">{config.label(row)}</span>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 aria-hidden="true" size={16} />}
                      onClick={() => {
                        setActionError(null)
                        setPending({ row, action: 'delete' })
                      }}
                    >
                      Delete <span className="sr-only">{config.label(row)}</span>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            </>
          )
        }
      </LoadGate>
      <ConfirmDialog
        open={pending !== null}
        title={
          verb === 'delete'
            ? `Delete this ${config.singular.toLowerCase()}?`
            : verb === 'publish'
              ? `Publish this ${config.singular.toLowerCase()}?`
              : `Unpublish this ${config.singular.toLowerCase()}?`
        }
        description={
          pending
            ? verb === 'delete'
              ? `"${config.label(pending.row)}" will be permanently deleted. Items that are still in use cannot be deleted.`
              : verb === 'publish'
                ? `"${config.label(pending.row)}" will become visible in the attendee app. ${config.publishNote ?? ''}`
                : `"${config.label(pending.row)}" will be hidden from the attendee app.`
            : ''
        }
        confirmLabel={verb === 'delete' ? 'Delete' : verb === 'publish' ? 'Publish' : 'Unpublish'}
        tone={verb === 'delete' ? 'danger' : 'default'}
        busy={busy}
        error={actionError}
        onConfirm={() => void runAction()}
        onCancel={() => setPending(null)}
      />
    </div>
  )
}
