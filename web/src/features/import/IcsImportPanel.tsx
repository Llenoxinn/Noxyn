import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { ApiError } from '../../api/client'
import { useSemesterCourses } from '../../api/hooks'
import { courseToken } from '../../design/themes'
import { formatManila } from '../../lib/dates'
import { Button } from '../../nx/Button'
import { TickIcon } from '../../nx/icons'
import { CourseMark } from '../../nx/Mark'
import { useIcsImport, useIcsPreview } from './importApi'
import type { ImportChange, ImportItem, ImportPreview, ImportStatus } from './importApi'
import { doing } from './importWords'
import './import.css'

const STATUS: Record<ImportStatus, string> = {
  new: 'new',
  updated: 'will change',
  kept: 'your edit stays',
  unchanged: 'already in Tasks',
  removed: 'you deleted this',
}
const FIELDS = { title: 'Title', details: 'Details', dueAt: 'Due' }

const when = (iso: string) => formatManila(iso, 'EEE d MMM yyyy, HH:mm')
const canImport = (item: ImportItem) => item.status === 'new' || item.status === 'updated'

function message(error: unknown): string {
  if (error instanceof ApiError) return Object.values(error.fieldErrors)[0] ?? error.message
  return 'Could not read the file. Is the API running?'
}

function ChangeLine({ change }: { change: ImportChange }) {
  const show = (value: string | null) => (value === null ? 'nothing' : change.field === 'dueAt' ? when(value) : value)
  return (
    <p className="diff">
      {FIELDS[change.field]}:{' '}
      {change.kept ? (
        <>
          the file says {show(change.incoming)}. You set {show(change.current)}, so yours stays.
        </>
      ) : (
        <>
          <s>{show(change.current)}</s> becomes <b>{show(change.incoming)}</b>
        </>
      )}
    </p>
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

  const list = Array.isArray(courses.data) ? courses.data : []
  return (
    <>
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
        <Button ref={openButton} variant="sec" disabled={preview.isPending} onClick={() => input.current?.click()}>
          Choose a calendar file
        </Button>
      )}

      {file && (
        <div className="rest" role="group" aria-label="Import preview">
          <p ref={heading} tabIndex={-1}>
            <b>{file.name}</b>
            <small>
              {file.preview.items.length} {file.preview.items.length === 1 ? 'event' : 'events'} found. Nothing is saved yet.
            </small>
          </p>
          {file.preview.items.length > 0 && (
            <ul className="ics">
              {file.preview.items.map((item) => (
                <li key={item.externalId}>
                  {canImport(item) ? (
                    <input type="checkbox" aria-label={item.title} checked={chosen.has(item.externalId)} onChange={(e) => toggle(item.externalId, e.target.checked)} />
                  ) : (
                    <span className="had">{item.status === 'unchanged' && <TickIcon />}</span>
                  )}
                  <div>
                    <b>{item.title}</b>
                    <small>
                      {when(item.dueAt)}
                      {item.allDay && ', all day'}
                      {item.repeats && '. It repeats; only its first date is added.'}
                    </small>
                    {item.changes.map((c) => (
                      <ChangeLine key={c.field} change={c} />
                    ))}
                    {item.status === 'new' && (
                      <div className="mks" role="group" aria-label={`Course for ${item.title}`}>
                        {['', ...list.map((c) => c.code)].map((code) => {
                          const on = (course[item.externalId] ?? '') === code
                          const id = courseToken(code)
                          return (
                            <button
                              key={code}
                              type="button"
                              aria-pressed={on}
                              aria-label={code || undefined}
                              title={code || undefined}
                              style={id ? ({ '--c': `var(--${id})` } as CSSProperties) : undefined}
                              onClick={() => setCourse((c) => ({ ...c, [item.externalId]: code }))}
                            >
                              <CourseMark code={code} size={14} />
                              {code === '' ? 'No course' : (on || !id) && code}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  <span className={`st ${item.status}`}>{STATUS[item.status]}</span>
                </li>
              ))}
            </ul>
          )}
          {file.preview.skipped.length > 0 && (
            <details className="icskip">
              <summary>{file.preview.skipped.length} skipped</summary>
              <ul>
                {file.preview.skipped.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="acts">
            <Button variant="pri" disabled={run.isPending || chosen.size === 0} onClick={() => void confirm()}>
              {doing(file.preview.items, chosen)}
            </Button>
            <Button variant="sec" disabled={run.isPending} onClick={() => setFile(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      <p role="alert" className="icserr">
        {error}
      </p>
      <p role="status" className="mut">
        {done}
      </p>
    </>
  )
}
