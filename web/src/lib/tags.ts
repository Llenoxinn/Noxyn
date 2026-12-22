import { formatManila, manilaDateKey } from './dates'

/** The word at the end of a task row, as the prototype's tag(): plain words, only late gets a flag. */
export interface TagWordData {
  kind: 'late' | 'soon' | 'time' | 'done'
  text: string
}

const DAY = 24 * 60 * 60 * 1000

/** Whole Manila calendar days from `now` to `at`: 0 today, -1 yesterday. */
export function daysFrom(at: string | Date, now: Date): number {
  return Math.round((Date.parse(manilaDateKey(at)) - Date.parse(manilaDateKey(now))) / DAY)
}

/** "today", "yesterday", "3 days late" or "Tue 9". */
export function dayLabel(days: number, now: Date): string {
  if (days === 0) return 'today'
  if (days === -1) return 'yesterday'
  if (days < 0) return `${-days} days late`
  return formatManila(new Date(now.getTime() + days * DAY), 'EEE d')
}

export function tagOf(task: { dueAt: string | null; completedAt: string | null }, now: Date): TagWordData | null {
  if (task.completedAt) return { kind: 'done', text: 'done' }
  if (!task.dueAt) return null
  const days = daysFrom(task.dueAt, now)
  if (days < 0) return { kind: 'late', text: dayLabel(days, now) }
  const time = formatManila(task.dueAt, 'HH:mm')
  if (days > 0) return { kind: 'time', text: `${dayLabel(days, now)}, ${time}` }
  // Under two hours left today, or the hour has already gone.
  return { kind: Date.parse(task.dueAt) - now.getTime() < 2 * 60 * 60 * 1000 ? 'soon' : 'time', text: time }
}
