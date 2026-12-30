import { CalendarPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import { useSemesterCourses } from '../../api/hooks'
import { Badge, Button, Checkbox, Select } from '../../components/ui'
import { formatManila } from '../../lib/dates'
import { useIcsImport, useIcsPreview } from './importApi'
import type { ImportChange, ImportItem, ImportPreview, ImportStatus } from './importApi'
import './import.css'

const STATUS: Record<ImportStatus, { label: string; tone: 'accent' | 'warning' | 'neutral' }> = {
  new: { label: 'New', tone: 'accent' },
  updated: { label: 'Will update', tone: 'warning' },
  kept: { label: 'Your edit stays', tone: 'neutral' },
  unchanged: { label: 'Already imported', tone: 'neutral' },
  removed: { label: 'You deleted this', tone: 'neutral' },
}
const FIELDS = { title: 'Title', details: 'Details', dueAt: 'Due' }

const when = (iso: string) => formatManila(iso, 'EEE, MMM d yyyy, h:mm a')
const canImport = (item: ImportItem) => item.status === 'new' || item.status === 'updated'

function message(error: unknown): string {
  if (error instanceof ApiError) return Object.values(error.fieldErrors)[0] ?? error.message
  return 'Could not read the file. Is the API running?'
}

function ChangeLine({ change }: { change: ImportChange }) {
  const show = (value: string | null) => (value === null ? 'nothing' : change.field === 'dueAt' ? when(value) : value)
  return (
    <li>
      {FIELDS[change.field]}:{' '}
      {change.kept ? (
        <>you have “{show(change.current)}”, the file says “{show(change.incoming)}”. Yours stays.</>
      ) : (
        <>“{show(change.current)}” becomes “{show(change.incoming)}”.</>
      )}
    </li>
  )
}

/** Pick an .ics file you exported yourself, see what it would do, then import the chosen items as tasks. */
export function IcsImportPanel({ now }: { now?: Date }) {
  const input = useRef<HTMLInputElement>(null)
  const openButton = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLParagraphElement>(null)
  const courses = useSemesterCourses()
  const preview = useIcsPreview()
  const run = useIcsImport()
  const [file, setFile] = useState<{ name: string; text: string; preview: ImportPreview } | null>(null)
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [course, setCourse] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const wasOpen = useRef(false)

  // The button and the preview swap in place, so keyboard focus moves with them.
  useEffect(() => {
    if (file) heading.current?.focus()
    else if (wasOpen.current) openButton.current?.focus()
    wasOpen.current = file !== null
  }, [file])

  async function pick(picked: File | undefined) {
    if (!picked) return
    setError(null)
    setDone(null)
    try {
      const text = await picked.text()
      const result = await preview.mutateAsync(text)
      const today = (now ?? new Date()).getTime()
      // Events already in the past start unticked, so an old calendar does not fill the overdue list.
      setChosen(new Set(result.items.filter((i) => i.status === 'updated' || (i.status === 'new' && Date.parse(i.dueAt) >= today)).map((i) => i.externalId)))
      setCourse(Object.fromEntries(result.items.map((i) => [i.externalId, i.courseCode ?? ''])))
      setFile({ name: picked.name, text, preview: result })
    } catch (e) {
      setError(message(e))
    }
  }

  function toggle(id: string, on: boolean) {
    setChosen((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function confirm() {
    if (!file) return
    setError(null)
    try {
      const items = [...chosen].map((externalId) => ({ externalId, courseCode: course[externalId] || null }))
      const result = await run.mutateAsync({ text: file.text, items })
      setDone(`Added ${result.created} ${result.created === 1 ? 'task' : 'tasks'} and updated ${result.updated}.`)
      setFile(null)
    } catch (e) {
      setError(message(e))
    }
  }

  return (
    <div className="ics">
      <input
        ref={input}
        type="file"
        accept=".ics,text/calendar"
        aria-label="Calendar file"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void pick(e.target.files?.[0])
          e.target.value = '' // so picking the same file again still fires
        }}
      />
      {!file && (
        <Button ref={openButton} icon={<CalendarPlus size={16} />} loading={preview.isPending} onClick={() => input.current?.click()}>
          Choose a calendar file
        </Button>
      )}

      {file && (
        <div className="ics__preview" role="group" aria-label="Import preview">
          <p ref={heading} tabIndex={-1}>
            <strong>{file.name}</strong>: {file.preview.items.length} {file.preview.items.length === 1 ? 'event' : 'events'}. Nothing is saved yet.
          </p>
          {file.preview.items.length > 0 && (
            <ul className="ics__list">
              {file.preview.items.map((item) => (
                <li key={item.externalId} className="ics__item">
                  <div className="ics__head">
                    {canImport(item) ? (
                      <Checkbox label={item.title} checked={chosen.has(item.externalId)} onChange={(e) => toggle(item.externalId, e.target.checked)} />
                    ) : (
                      <span>{item.title}</span>
                    )}
                    <Badge tone={STATUS[item.status].tone}>{STATUS[item.status].label}</Badge>
                  </div>
                  <p className="ics__muted">
                    {when(item.dueAt)}
                    {item.allDay && ' (all day)'}
                    {item.repeats && '. This event repeats; only its first date is imported.'}
                  </p>
                  {item.changes.length > 0 && (
                    <ul className="ics__changes">
                      {item.changes.map((c) => <ChangeLine key={c.field} change={c} />)}
                    </ul>
                  )}
                  {item.status === 'new' && (
                    <Select
                      label="Course"
                      aria-label={`Course for ${item.title}`}
                      value={course[item.externalId] ?? ''}
                      onChange={(e) => setCourse((c) => ({ ...c, [item.externalId]: e.target.value }))}
                    >
                      <option value="">No course</option>
                      {(Array.isArray(courses.data) ? courses.data : []).map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                    </Select>
                  )}
                </li>
              ))}
            </ul>
          )}
          {file.preview.skipped.length > 0 && (
            <details>
              <summary>{file.preview.skipped.length} skipped</summary>
              <ul className="ics__changes">{file.preview.skipped.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </details>
          )}
          <div className="ics__actions">
            <Button variant="primary" loading={run.isPending} disabled={chosen.size === 0} onClick={confirm}>
              Import {chosen.size} {chosen.size === 1 ? 'item' : 'items'}
            </Button>
            <Button variant="ghost" disabled={run.isPending} onClick={() => setFile(null)}>Cancel</Button>
          </div>
        </div>
      )}
      <p role="alert" className="ics__error">{error}</p>
      <p role="status" className="ics__muted">{done}</p>
    </div>
  )
}
