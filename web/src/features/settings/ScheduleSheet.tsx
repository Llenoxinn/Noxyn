import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { useSemesterCourses, useCreateSlot, useUpdateSlot } from '../../api/hooks'
import type { ScheduleSlot } from '../../api/types'
import { Button, Input, Select, Sheet } from '../../components/ui'
import { DAY_NAMES, emptySlotForm, formToInput, mapApiErrors, slotToForm, validateSlot } from './scheduleForm'
import type { SlotFormErrors, SlotFormValues } from './scheduleForm'

const DATES_NOTE = 'slot-dates-note'
const FIELD_ORDER = ['courseCode', 'dayOfWeek', 'startTime', 'endTime', 'room', 'kind', 'startDate', 'endDate'] as const

function SlotForm({ slot, onDone }: { slot: ScheduleSlot | null; onDone: () => void }) {
  const courses = useSemesterCourses()
  const create = useCreateSlot()
  const update = useUpdateSlot()
  const [values, setValues] = useState<SlotFormValues>(slot ? slotToForm(slot) : emptySlotForm)
  const [errors, setErrors] = useState<SlotFormErrors & { form?: string }>({})
  const saving = create.isPending || update.isPending

  // The note under the date fields describes both; keep each field's own error linked too.
  const describedBy = (field: 'startDate' | 'endDate') => [errors[field] && `slot-${field}-error`, DATES_NOTE].filter(Boolean).join(' ')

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
    <form id="slot-form" className="set-form" onSubmit={submit} noValidate>
      {errors.form && <p className="ui-field__error" role="alert">{errors.form}</p>}
      <Select id="slot-courseCode" label="Course" value={values.courseCode} error={errors.courseCode} onChange={(e) => set('courseCode', e.target.value)} data-autofocus>
        <option value="">Choose a course</option>
        {(courses.data ?? []).map((c) => (
          <option key={c.code} value={c.code}>{c.code}</option>
        ))}
      </Select>
      <Select id="slot-dayOfWeek" label="Day" value={values.dayOfWeek} error={errors.dayOfWeek} onChange={(e) => set('dayOfWeek', e.target.value)}>
        {DAY_NAMES.map((name, i) => (
          <option key={name} value={i}>{name}</option>
        ))}
      </Select>
      <div className="set-form__row">
        <Input id="slot-startTime" label="Start" type="time" value={values.startTime} error={errors.startTime} onChange={(e) => set('startTime', e.target.value)} />
        <Input id="slot-endTime" label="End" type="time" value={values.endTime} error={errors.endTime} onChange={(e) => set('endTime', e.target.value)} />
      </div>
      <Input id="slot-room" label="Room" value={values.room} error={errors.room} hint="Optional" onChange={(e) => set('room', e.target.value)} />
      <Select id="slot-kind" label="Kind" value={values.kind} error={errors.kind} onChange={(e) => set('kind', e.target.value as SlotFormValues['kind'])}>
        <option value="lecture">Lecture</option>
        <option value="lab">Lab</option>
        <option value="other">Other</option>
      </Select>
      <div className="set-form__row">
        <Input id="slot-startDate" label="First class" type="date" value={values.startDate} error={errors.startDate} aria-describedby={describedBy('startDate')} onChange={(e) => set('startDate', e.target.value)} />
        <Input id="slot-endDate" label="Last class" type="date" value={values.endDate} error={errors.endDate} aria-describedby={describedBy('endDate')} onChange={(e) => set('endDate', e.target.value)} />
      </div>
      <p className="set-muted" id={DATES_NOTE}>Optional. Leave empty to use the semester's first and last day.</p>
      <div className="set-form__actions">
        <Button type="submit" variant="primary" loading={saving}>{slot ? 'Save changes' : 'Add class'}</Button>
      </div>
    </form>
  )
}

/** Add (slot = null) or edit a weekly class slot. The form remounts on every open, so it starts fresh. */
export function ScheduleSheet({ open, slot, onClose }: { open: boolean; slot: ScheduleSlot | null; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={slot ? `Edit ${slot.courseCode} class` : 'Add class to schedule'} description="Repeats every week until the semester (or its last class) ends.">
      {open && <SlotForm key={slot?.id ?? 'new'} slot={slot} onDone={onClose} />}
    </Sheet>
  )
}
