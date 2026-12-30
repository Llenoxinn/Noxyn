/** The words of the course page: when a note was touched and when the classes meet. */
import type { ScheduleSlot } from '../../api/types'
import { formatManila } from '../../lib/dates'
import { daysFrom } from '../../lib/tags'
import { DAYS } from '../tasks/sheet'

/** "10 min ago", "2 h ago", "yesterday", "Sat", "1 Mar". */
export function noteWhen(at: string, now: Date): string {
  const days = daysFrom(at, now)
  if (days >= 0) {
    const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(at)) / 60_000))
    return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`
  }
  if (days === -1) return 'yesterday'
  return formatManila(at, days > -7 ? 'EEE' : 'd MMM')
}

/** Monday = 0, as the week is read. */
const fromMonday = (day: number) => (day + 6) % 7

export function byWeek<T extends Pick<ScheduleSlot, 'dayOfWeek' | 'startTime'>>(slots: T[]): T[] {
  return [...slots].sort((a, b) => fromMonday(a.dayOfWeek) - fromMonday(b.dayOfWeek) || a.startTime.localeCompare(b.startTime))
}

export const dayName = (dayOfWeek: number) => DAYS[fromMonday(dayOfWeek)]

/** "Tue 15:00, Fri 15:00". */
export function classTimes(slots: Pick<ScheduleSlot, 'dayOfWeek' | 'startTime'>[]): string {
  return byWeek(slots)
    .map((s) => `${dayName(s.dayOfWeek)} ${s.startTime}`)
    .join(', ')
}
