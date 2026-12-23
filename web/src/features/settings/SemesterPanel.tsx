import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { useSaveSemester, useSchedule, useSemester } from '../../api/hooks'
import type { Semester } from '../../api/types'
import { useToast } from '../../components/ui'
import { Sound } from '../../lib/sound'
import { Button } from '../../nx/Button'
import { Field } from '../../nx/Field'
import { useNow } from '../../shell/useNow'
import { classHours, semesterSpan, writeDate } from './format'

/** The semester: its weeks, name, first and last day. Classes without their own dates run between them. */
export function SemesterPanel() {
  const semester = useSemester()
  if (semester.isPending) return null
  if (semester.isError) return <p role="alert">Could not load the semester. Is the API running?</p>
  // Remount when the saved semester changes (e.g. after a restore), so the fields never hold stale values.
  return <SemesterForm key={`${semester.data.startDate}|${semester.data.endDate}|${semester.data.name}`} saved={semester.data} />
}

type Errors = { name?: string; startDate?: string; endDate?: string }

const bad = (error?: string) => ({ status: error ? ('bad' as const) : undefined, message: error ? <span role="alert">{error}</span> : undefined })

/** Each API error under its own field ("$.startDate" is startDate). One that names no field goes under the last day. */
function underFields(e: ApiError): Errors {
  const out: Errors = {}
  for (const [key, message] of Object.entries(e.fieldErrors)) {
    const field = key.replace(/^\$\./, '').toLowerCase()
    out[field === 'name' ? 'name' : field === 'startdate' ? 'startDate' : 'endDate'] ??= message
  }
  return Object.keys(out).length > 0 ? out : { endDate: e.message }
}

/** Reads as "Tue 19 Jan 2027" at rest, as the design draws it, and is the browser's date picker while focused. */
function DateField({ label, hint, value, error, onChange }: { label: string; hint?: string; value: string; error?: string; onChange: (value: string) => void }) {
  const [editing, setEditing] = useState(false)
  return (
    <Field
      label={label}
      hint={hint}
      type={editing ? 'date' : 'text'}
      value={editing || !value ? value : writeDate(value, 'EEE d MMM yyyy')}
      {...bad(error)}
      onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)}
      onChange={(e) => {
        if (e.target.type === 'date') onChange(e.target.value)
      }}
    />
  )
}

function SemesterForm({ saved }: { saved: Semester }) {
  const save = useSaveSemester()
  const schedule = useSchedule()
  const now = useNow()
  const { toast } = useToast()
  const [name, setName] = useState(saved.name ?? '')
  const [start, setStart] = useState(saved.startDate ?? '')
  const [end, setEnd] = useState(saved.endDate ?? '')
  const [errors, setErrors] = useState<Errors>({})

  const span = semesterSpan(saved, now)
  const length = semesterSpan({ startDate: start || null, endDate: end || null }, now)?.total
  const weeks = length ? `${length} week${length === 1 ? '' : 's'}` : null

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (start && end && end < start) return setErrors({ endDate: 'The last day must be on or after the first.' })
    try {
      // The PUT replaces the whole semester: always send all three.
      await save.mutateAsync({ startDate: start || null, endDate: end || null, name: name.trim() || null })
      Sound.play('done')
      const slots = Array.isArray(schedule.data) ? schedule.data : []
      const sub = [weeks, slots.length > 0 ? `${classHours(slots)} of class a week` : null].filter(Boolean).join(', ')
      toast({ message: 'Semester saved', sub: sub || undefined })
    } catch (e) {
      setErrors(e instanceof ApiError ? underFields(e) : { endDate: 'Could not save. Is the API running?' })
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Semester">
      {span && (
        <ol className="weeks sem" aria-label={span.week >= 1 && span.week <= span.total ? `Week ${span.week} of ${span.total}` : `${span.total} weeks`}>
          {Array.from({ length: span.total }, (_, i) => (
            <li key={i} className={i + 1 < span.week ? 'past' : i + 1 === span.week ? 'now' : ''}>
              <i />
              <b>{i + 1}</b>
            </li>
          ))}
        </ol>
      )}
      <div className="vars three">
        <Field label="Name" hint="optional, shown on posters" maxLength={80} value={name} {...bad(errors.name)} onChange={(e) => { setName(e.target.value); setErrors({}) }} />
        <DateField label="Starts" value={start} error={errors.startDate} onChange={(v) => { setStart(v); setErrors({}) }} />
        <DateField label="Ends" hint={weeks ?? undefined} value={end} error={errors.endDate} onChange={(v) => { setEnd(v); setErrors({}) }} />
      </div>
      <div className="acts">
        <Button variant="sec" type="submit" disabled={save.isPending}>Save semester</Button>
        <small>Classes and repeating tasks stop on the last day.</small>
      </div>
    </form>
  )
}
