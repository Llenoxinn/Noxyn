import { useState } from 'react'
import type { FormEvent, ReactNode, SelectHTMLAttributes } from 'react'
import { ApiError } from '../../api/client'
import { useSemesterCourses, useCreateSlot, useUpdateSlot } from '../../api/hooks'
import type { ScheduleSlot } from '../../api/types'
import { Button } from '../../nx/Button'
import { Field } from '../../nx/Field'
import { ZigLine } from '../../nx/icons'
import { SettingsDialog } from './SettingsDialog'
import { DAY_NAMES, emptySlotForm, formToInput, mapApiErrors, slotToForm, validateSlot } from './scheduleForm'
import type { SlotFormErrors, SlotFormValues } from './scheduleForm'

const DATES_NOTE = 'slot-dates-note'
const FIELD_ORDER = ['courseCode', 'dayOfWeek', 'startTime', 'endTime', 'room', 'kind', 'startDate', 'endDate'] as const

function SelectField({ label, error, children, id, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className={error ? 'field s-bad' : 'field'}>
      <label className="fl" htmlFor={id}>
        <b>{label}</b>
      </label>
      <select id={id} className="inp" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...rest}>
        {children}
      </select>
      <span className="fu">
        <ZigLine />
      </span>
      {error && (
        <small className="fm" id={`${id}-error`}>
          {error}
        </small>
      )}
    </div>
  )
}

/** The status, message and descriptions a Field needs for one of the form's values. */
function said(error: string | undefined, id: string, note?: string) {
  return {
    id,
    status: error ? ('bad' as const) : undefined,
    message: error ? <span id={`${id}-error`}>{error}</span> : undefined,
    'aria-describedby': [error && `${id}-error`, note].filter(Boolean).join(' ') || undefined,
  }
}

function SlotForm({ slot, onDone, onDelete }: { slot: ScheduleSlot | null; onDone: () => void; onDelete?: () => void }) {
  const courses = useSemesterCourses()
  const create = useCreateSlot()
  const update = useUpdateSlot()
  const [values, setValues] = useState<SlotFormValues>(slot ? slotToForm(slot) : emptySlotForm)
  const [errors, setErrors] = useState<SlotFormErrors & { form?: string }>({})
  const saving = create.isPending || update.isPending

  const set = <K extends keyof SlotFormValues>(key: K, value: SlotFormValues[K]) => setValues((v) => ({ ...v, [key]: value }))

  function focusFirst(found: SlotFormErrors) {
    const first = FIELD_ORDER.find((f) => found[f])
    if (first) document.getElementById(`slot-${first}`)?.focus()
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const found = validateSlot(values)
    setErrors(found)
    if (Object.keys(found).length > 0) return focusFirst(found)
    try {
      const input = formToInput(values)
      if (slot) await update.mutateAsync({ id: slot.id, input })
      else await create.mutateAsync(input)
      onDone()
    } catch (error) {
      const mapped = error instanceof ApiError ? mapApiErrors(error.fieldErrors) : {}
      if (!Object.keys(mapped).length) mapped.form = 'Could not save the class. Is the API running?'
      setErrors(mapped)
      focusFirst(mapped)
    }
  }

  return (
    <form className="setform" onSubmit={submit} noValidate>
      <p className="mut">Repeats every week until the semester (or its last class) ends.</p>
      {errors.form && <p className="t-bad" role="alert">{errors.form}</p>}
      <SelectField id="slot-courseCode" label="Course" value={values.courseCode} error={errors.courseCode} onChange={(e) => set('courseCode', e.target.value)} data-autofocus>
        <option value="">Choose a course</option>
        {(courses.data ?? []).map((c) => (
          <option key={c.code} value={c.code}>{c.code}</option>
        ))}
      </SelectField>
      <SelectField id="slot-dayOfWeek" label="Day" value={values.dayOfWeek} error={errors.dayOfWeek} onChange={(e) => set('dayOfWeek', e.target.value)}>
        {DAY_NAMES.map((name, i) => (
          <option key={name} value={i}>{name}</option>
        ))}
      </SelectField>
      <div className="vars two">
        <Field label="Start" type="time" value={values.startTime} {...said(errors.startTime, 'slot-startTime')} onChange={(e) => set('startTime', e.target.value)} />
        <Field label="End" type="time" value={values.endTime} {...said(errors.endTime, 'slot-endTime')} onChange={(e) => set('endTime', e.target.value)} />
      </div>
      <Field label="Room" hint="Optional" value={values.room} {...said(errors.room, 'slot-room')} onChange={(e) => set('room', e.target.value)} />
      <SelectField id="slot-kind" label="Kind" value={values.kind} error={errors.kind} onChange={(e) => set('kind', e.target.value as SlotFormValues['kind'])}>
        <option value="lecture">Lecture</option>
        <option value="lab">Lab</option>
        <option value="other">Other</option>
      </SelectField>
      <div className="vars two">
        <Field label="First class" type="date" value={values.startDate} {...said(errors.startDate, 'slot-startDate', DATES_NOTE)} onChange={(e) => set('startDate', e.target.value)} />
        <Field label="Last class" type="date" value={values.endDate} {...said(errors.endDate, 'slot-endDate', DATES_NOTE)} onChange={(e) => set('endDate', e.target.value)} />
      </div>
      <p className="mut" id={DATES_NOTE}>Optional. Leave empty to use the semester's first and last day.</p>
      <div className="acts">
        <Button variant="pri" type="submit" disabled={saving}>{slot ? 'Save changes' : 'Add class'}</Button>
        {onDelete && (
          <button type="button" className="lnk bad" onClick={onDelete}>Delete class</button>
        )}
      </div>
    </form>
  )
}

/** Add (slot = null) or edit a weekly class slot. The form remounts on every open, so it starts fresh. */
export function ScheduleSheet({ open, slot, onClose, onDelete }: { open: boolean; slot: ScheduleSlot | null; onClose: () => void; onDelete?: () => void }) {
  if (!open) return null
  return (
    <SettingsDialog key={slot?.id ?? 'new'} title={slot ? `Edit ${slot.courseCode} class` : 'Add class to schedule'} onClose={onClose}>
      <SlotForm slot={slot} onDone={onClose} onDelete={onDelete} />
    </SettingsDialog>
  )
}
