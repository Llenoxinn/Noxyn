import type { ScheduleSlot, ScheduleSlotInput } from '../../api/types'

export interface SlotFormValues {
  courseCode: string
  dayOfWeek: string // "0".."6" as a select value
  startTime: string
  endTime: string
  room: string
  kind: ScheduleSlot['kind']
}

export type SlotFormErrors = Partial<Record<'courseCode' | 'dayOfWeek' | 'startTime' | 'endTime' | 'room' | 'kind', string>>

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

export const emptySlotForm: SlotFormValues = {
  courseCode: '',
  dayOfWeek: '1',
  startTime: '08:00',
  endTime: '09:30',
  room: '',
  kind: 'lecture',
}

export function slotToForm(slot: ScheduleSlot): SlotFormValues {
  return {
    courseCode: slot.courseCode,
    dayOfWeek: String(slot.dayOfWeek),
    startTime: slot.startTime,
    endTime: slot.endTime,
    room: slot.room ?? '',
    kind: slot.kind,
  }
}

/** Mirrors the API: course required, HH:mm times, end after start. */
export function validateSlot(values: SlotFormValues): SlotFormErrors {
  const errors: SlotFormErrors = {}
  if (!values.courseCode) errors.courseCode = 'Choose a course.'
  if (!TIME.test(values.startTime)) errors.startTime = 'Use a time like 08:00.'
  if (!TIME.test(values.endTime)) errors.endTime = 'Use a time like 09:30.'
  else if (!errors.startTime && values.endTime <= values.startTime) errors.endTime = 'End time must be after the start time.'
  return errors
}

export function formToInput(values: SlotFormValues): ScheduleSlotInput {
  return {
    courseCode: values.courseCode,
    dayOfWeek: Number(values.dayOfWeek) as ScheduleSlot['dayOfWeek'],
    startTime: values.startTime,
    endTime: values.endTime,
    room: values.room.trim() || null,
    kind: values.kind,
  }
}

/** ASP.NET returns PascalCase field names ("EndTime", "$.endTime"); map them to form fields. */
export function mapApiErrors(fieldErrors: Record<string, string>): SlotFormErrors & { form?: string } {
  const out: SlotFormErrors & { form?: string } = {}
  for (const [rawKey, message] of Object.entries(fieldErrors)) {
    const key = rawKey.replace(/^\$\./, '')
    const normal = key.charAt(0).toLowerCase() + key.slice(1)
    if (['courseCode', 'dayOfWeek', 'startTime', 'endTime', 'room', 'kind'].includes(normal)) {
      out[normal as keyof SlotFormErrors] = message
    } else {
      out.form = out.form ?? message
    }
  }
  return out
}

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
