import { useId, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { useClassSchedule } from '../../api/hooks'
import type { ScheduleSlot } from '../../api/types'
import { useToast } from '../../components/ui'
import { formatManila, todayKey } from '../../lib/dates'
import { useFocusAfterRemoval } from '../../lib/focus'
import { roundHours, runsOn } from '../../lib/schedule'
import { Button } from '../../nx/Button'
import { Field } from '../../nx/Field'
import { SecHead } from '../../nx/SecHead'
import { useAbsences, useAddAbsence, useDeleteAbsence, useSaveAbsenceLimit } from './absencesApi'
import type { Absence, AbsenceSummary } from './absencesApi'
import { chairs, leftWords } from './chairs'
import './absences.css'

/** Noon Manila on a "yyyy-MM-dd" date, so formatting never slips to another day. */
const day = (date: string) => formatManila(`${date}T12:00:00+08:00`, 'EEE d MMM')

function slotHours(slot: ScheduleSlot): number {
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  return roundHours((minutes(slot.endTime) - minutes(slot.startTime)) / 60)
}

/** The server's messages by field. `fallback` is the field that shows anything else, such as no connection. */
function fieldErrors(error: unknown, fallback: string): Record<string, string> {
  if (!(error instanceof ApiError)) return { [fallback]: 'Could not save. Is the API running?' }
  return Object.keys(error.fieldErrors).length > 0 ? error.fieldErrors : { [fallback]: error.message }
}

/** A field's error, or nothing. */
const said = (error: string | undefined) => (error ? { status: 'bad' as const, message: error } : {})

/** The course's own meetings. */
const meetingsOf = (data: ScheduleSlot[] | undefined, courseCode: string) => (Array.isArray(data) ? data : []).filter((s) => s.courseCode === courseCode)

/** absences/: a chair for each hour you may miss, and an empty one for each hour you did. */
export function AbsenceCard({ courseCode }: { courseCode: string }) {
  const absences = useAbsences()
  const summary = Array.isArray(absences.data) ? absences.data.find((s) => s.courseCode === courseCode) : undefined
  const heading = useFocusAfterRemoval(summary?.absences.length ?? 0)
  const [limitOpen, setLimitOpen] = useState(false)
  return (
    <section aria-label="Absences">
      <SecHead name="absences/" ref={heading} note={summary && summary.limitHours !== null && `limit ${summary.limitHours} h, ${summary.percent}% of ${summary.classHours} class hours`}>
        {summary && (
          <button type="button" className="lnk" aria-expanded={limitOpen} onClick={() => setLimitOpen(!limitOpen)}>
            Change the limit
          </button>
        )}
      </SecHead>
      {absences.isError && (
        <p className="mut" role="alert">
          Could not load absences.
        </p>
      )}
      {/* Remount when the saved limit changes, so the fields never hold old values. */}
      {summary && limitOpen && <LimitForm key={`${summary.percent}|${summary.classHoursTyped && summary.classHours}`} summary={summary} />}
      {summary && <AbsenceBody summary={summary} />}
    </section>
  )
}

function Chair({ gone }: { gone: boolean }) {
  return (
    <svg className={gone ? 'gone' : undefined} viewBox="0 0 5 7" shapeRendering="crispEdges" aria-hidden="true">
      {gone ? <path d="M.1.1h.8v3h3.8v3.8h-.8v-3H.9v3H.1z" fill="none" stroke="currentColor" strokeWidth=".22" /> : <path d="M0 0h1v3h4v4H4V4H1v3H0z" fill="currentColor" />}
    </svg>
  )
}

function AbsenceBody({ summary }: { summary: AbsenceSummary }) {
  const schedule = useClassSchedule()
  const remove = useDeleteAbsence()
  const add = useAddAbsence()
  const { toast } = useToast()

  async function onDelete({ id, ...absence }: Absence) {
    try {
      await remove.mutateAsync(id)
      toast({
        message: 'Absence removed',
        sub: day(absence.date),
        action: {
          label: 'Undo',
          onClick: () => add.mutate(absence, { onError: () => toast({ message: 'Could not bring it back', tone: 'danger' }) }),
        },
      })
    } catch {
      toast({ message: 'Could not remove it', tone: 'danger' })
    }
  }

  const { limitHours, usedHours } = summary
  const meetings = meetingsOf(schedule.data, summary.courseCode).map(slotHours)
  const { total, gone } = chairs(limitHours ?? 0, usedHours)
  const words = leftWords(summary, meetings.length > 0 ? Math.max(...meetings) : null)
  return (
    <>
      {limitHours === null ? (
        <p className="mut absleft">
          {usedHours} h missed. To see a limit, set the class times and semester dates in <Link to="/settings">Settings</Link>, or type the class hours under “Change the limit”.
        </p>
      ) : (
        <>
          <div className="chairs" role="img" aria-label={`${usedHours} of ${limitHours} hours missed`}>
            {Array.from({ length: total }, (_, i) => (
              <Chair key={i} gone={i >= total - gone} />
            ))}
          </div>
          <p className={summary.status === 'over' ? 'absleft over' : 'absleft'}>
            <b>{words.big}</b> <span className="mut">{words.rest}</span>
          </p>
        </>
      )}
      <AddForm courseCode={summary.courseCode} />
      {summary.absences.length > 0 && (
        <ul className="abslist">
          {summary.absences.map((a) => (
            <li key={a.id}>
              <span>
                <b>{day(a.date)}</b> <small>{[`${a.hours} h`, a.note].filter(Boolean).join(', ')}</small>
              </span>
              <button type="button" className="lnk" aria-label={`Remove the absence on ${day(a.date)}`} onClick={() => void onDelete(a)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function AddForm({ courseCode }: { courseCode: string }) {
  const schedule = useClassSchedule()
  const add = useAddAbsence()
  const { toast } = useToast()
  const classNote = useId()
  const [date, setDate] = useState(() => todayKey())
  const [typed, setTyped] = useState<string | null>(null) // null: follow the schedule
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const weekday = date ? new Date(`${date}T00:00:00Z`).getUTCDay() : -1
  const meetings = meetingsOf(schedule.data, courseCode).filter((s) => s.dayOfWeek === weekday && runsOn(s, date))
  const hours = typed ?? (meetings.length > 0 ? String(slotHours(meetings[0])) : '')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (add.isPending) return
    if (!date) return setErrors({ date: 'Choose a date.' })
    if (!(Number(hours) > 0)) return setErrors({ hours: 'Enter how many hours you missed.' })
    try {
      await add.mutateAsync({ courseCode, date, hours: Number(hours), note: note.trim() || null })
      toast({ message: 'Absence logged', sub: day(date) })
      setTyped(null)
      setNote('')
      setErrors({})
    } catch (e) {
      setErrors(fieldErrors(e, 'hours'))
    }
  }

  return (
    <form className="absform" onSubmit={submit} noValidate aria-label="Log an absence">
      <Field
        label="Date missed"
        type="date"
        value={date}
        {...said(errors.date)}
        onChange={(e) => {
          setDate(e.target.value)
          setTyped(null)
          setErrors({})
        }}
      />
      <Field
        label="Hours"
        aria-describedby={classNote}
        type="number"
        inputMode="decimal"
        min={0}
        step={0.25}
        value={hours}
        {...said(errors.hours)}
        onChange={(e) => {
          setTyped(e.target.value)
          setErrors({})
        }}
      />
      <Field label="Note" hint="optional" placeholder="sick, late, storm" value={note} maxLength={200} {...said(errors.note)} onChange={(e) => setNote(e.target.value)} />
      <Button variant="sec" type="submit">
        Log it
      </Button>
      <small id={classNote}>{meetings.length > 0 ? `Class that day: ${meetings.map((m) => `${m.startTime} to ${m.endTime}`).join(', ')}` : 'No class on that day in your schedule'}</small>
    </form>
  )
}

function LimitForm({ summary }: { summary: AbsenceSummary }) {
  const save = useSaveAbsenceLimit()
  const { toast } = useToast()
  const [percent, setPercent] = useState(String(summary.percent))
  const [classHours, setClassHours] = useState(summary.classHoursTyped ? String(summary.classHours) : '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
    if (percent.trim() === '') return setErrors({ percent: 'Enter a percentage.' })
    try {
      await save.mutateAsync({ courseCode: summary.courseCode, percent: Number(percent), classHours: classHours.trim() === '' ? null : Number(classHours) })
      setErrors({})
      toast({ message: 'Limit saved' })
    } catch (e) {
      setErrors(fieldErrors(e, 'percent'))
    }
  }

  return (
    <form className="absform limit" onSubmit={submit} noValidate aria-label="Absence limit">
      <Field label="Limit" hint="% of class hours, see your syllabus" type="number" inputMode="decimal" min={0} max={100} value={percent} {...said(errors.percent)} onChange={(e) => setPercent(e.target.value)} />
      <Field label="Class hours this semester" hint="empty: from your schedule" type="number" inputMode="decimal" min={0} value={classHours} {...said(errors.classHours)} onChange={(e) => setClassHours(e.target.value)} />
      <Button variant="sec" type="submit">
        Save limit
      </Button>
    </form>
  )
}
