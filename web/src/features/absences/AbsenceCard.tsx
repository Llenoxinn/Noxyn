import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { useClassSchedule } from '../../api/hooks'
import type { ScheduleSlot } from '../../api/types'
import { Badge, Button, IconButton, Input, useToast } from '../../components/ui'
import { formatManila, todayKey } from '../../lib/dates'
import { useFocusAfterRemoval } from '../../lib/focus'
import { roundHours, runsOn } from '../../lib/schedule'
import { useAbsences, useAddAbsence, useDeleteAbsence, useSaveAbsenceLimit } from './absencesApi'
import type { Absence, AbsenceSummary } from './absencesApi'
import './absences.css'

const TONE = { ok: 'success', near: 'warning', over: 'danger', unknown: 'neutral' } as const
const LABEL = { ok: 'Within the limit', near: 'One more passes it', over: 'Over the limit', unknown: 'No limit yet' }

/** Noon Manila on a "yyyy-MM-dd" date, so formatting never slips to another day. */
const day = (date: string) => formatManila(`${date}T12:00:00+08:00`, 'EEE, MMM d')

function slotHours(slot: ScheduleSlot): number {
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  return roundHours((minutes(slot.endTime) - minutes(slot.startTime)) / 60)
}

/** The server's messages by field. `fallback` is the field that shows anything else, such as no connection. */
function fieldErrors(error: unknown, fallback: string): Record<string, string> {
  if (!(error instanceof ApiError)) return { [fallback]: 'Could not save. Is the API running?' }
  return Object.keys(error.fieldErrors).length > 0 ? error.fieldErrors : { [fallback]: error.message }
}

/** A course's missed classes and how many hours are left before its limit. */
export function AbsenceCard({ courseCode }: { courseCode: string }) {
  const absences = useAbsences()
  const summary = Array.isArray(absences.data) ? absences.data.find((s) => s.courseCode === courseCode) : undefined
  const heading = useFocusAfterRemoval(summary?.absences.length ?? 0)
  return (
    <section role="region" aria-labelledby="course-absences">
      <header className="sec">
        <h2 id="course-absences" ref={heading} tabIndex={-1}>Absences</h2>
        <span />
        {summary && <Badge tone={TONE[summary.status]}>{LABEL[summary.status]}</Badge>}
      </header>
      {absences.isError && <p className="abs-muted" role="alert">Could not load absences.</p>}
      {summary && <AbsenceBody summary={summary} />}
    </section>
  )
}

function AbsenceBody({ summary }: { summary: AbsenceSummary }) {
  const remove = useDeleteAbsence()
  const add = useAddAbsence()
  const { toast } = useToast()

  async function onDelete({ id, ...absence }: Absence) {
    try {
      await remove.mutateAsync(id)
      toast({
        message: `Removed the absence on ${day(absence.date)}`,
        action: {
          label: 'Undo',
          onClick: () => add.mutate(absence, { onError: () => toast({ message: 'Could not bring it back', tone: 'danger' }) }),
        },
      })
    } catch {
      toast({ message: 'Could not remove it', tone: 'danger' })
    }
  }

  return (
    <>
      {summary.limitHours === null ? (
        <p className="abs-muted">
          {summary.usedHours} h missed. To see a limit, set the class times and semester dates in <Link to="/settings">Settings</Link>, or type the class hours below.
        </p>
      ) : (
        <p className="abs-total">
          <strong>{summary.usedHours} of {summary.limitHours} h</strong>{' '}
          <span className="abs-muted">
            {summary.remainingHours! < 0 ? `${-summary.remainingHours!} h over` : `${summary.remainingHours} h left`} · {summary.percent}% of {summary.classHours} class hours; check your syllabus
          </span>
        </p>
      )}
      <AddForm courseCode={summary.courseCode} />
      {summary.absences.length > 0 && (
        <ul className="course-list">
          {summary.absences.map((a) => (
            <li key={a.id} className="abs-item">
              <span>{day(a.date)} · {a.hours} h{a.note && <span className="abs-muted"> · {a.note}</span>}</span>
              <IconButton label={`Remove the absence on ${day(a.date)}`} icon={<Trash2 size={16} />} size="sm" onClick={() => void onDelete(a)} />
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary>Change the limit</summary>
        {/* Remount when the saved limit changes, so the fields never hold old values. */}
        <LimitForm key={`${summary.percent}|${summary.classHoursTyped && summary.classHours}`} summary={summary} />
      </details>
    </>
  )
}

function AddForm({ courseCode }: { courseCode: string }) {
  const schedule = useClassSchedule()
  const add = useAddAbsence()
  const { toast } = useToast()
  const [date, setDate] = useState(() => todayKey())
  const [typed, setTyped] = useState<string | null>(null) // null: follow the schedule
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const weekday = date ? new Date(`${date}T00:00:00Z`).getUTCDay() : -1
  const meetings = (Array.isArray(schedule.data) ? schedule.data : []).filter((s) => s.courseCode === courseCode && s.dayOfWeek === weekday && runsOn(s, date))
  const hours = typed ?? (meetings.length > 0 ? String(slotHours(meetings[0])) : '')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!date) return setErrors({ date: 'Choose a date.' })
    if (!(Number(hours) > 0)) return setErrors({ hours: 'Enter how many hours you missed.' })
    try {
      await add.mutateAsync({ courseCode, date, hours: Number(hours), note: note.trim() || null })
      toast({ message: `Absence logged for ${day(date)}` })
      setTyped(null)
      setNote('')
      setErrors({})
    } catch (e) {
      setErrors(fieldErrors(e, 'hours'))
    }
  }

  return (
    <form className="abs-form" onSubmit={submit} noValidate aria-label="Log an absence">
      <Input label="Date missed" type="date" value={date} error={errors.date} onChange={(e) => { setDate(e.target.value); setTyped(null); setErrors({}) }} />
      <Input
        label="Hours"
        type="number"
        inputMode="decimal"
        min={0}
        step={0.25}
        value={hours}
        error={errors.hours}
        hint={meetings.length > 0 ? `Class that day: ${meetings.map((m) => `${m.startTime} to ${m.endTime}`).join(', ')}` : 'No class on that day in your schedule'}
        onChange={(e) => { setTyped(e.target.value); setErrors({}) }}
      />
      <Input label="Note (optional)" value={note} maxLength={200} error={errors.note} onChange={(e) => setNote(e.target.value)} />
      <Button type="submit" loading={add.isPending}>Log absence</Button>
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
    <form className="abs-form" onSubmit={submit} noValidate aria-label="Absence limit">
      <Input label="Limit (% of class hours)" type="number" inputMode="decimal" min={0} max={100} value={percent} error={errors.percent} onChange={(e) => setPercent(e.target.value)} />
      <Input label="Class hours this semester" type="number" inputMode="decimal" min={0} value={classHours} error={errors.classHours} hint="Leave empty to count them from your schedule" onChange={(e) => setClassHours(e.target.value)} />
      <Button type="submit" loading={save.isPending}>Save limit</Button>
    </form>
  )
}
