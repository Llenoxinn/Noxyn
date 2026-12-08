import { format } from 'date-fns'
import { formatInTimeZone, fromZonedTime, toZonedTime } from 'date-fns-tz'
import type { TaskItem } from '../api/types'

/** The API stores UTC; the UI always shows Asia/Manila (P6, UTC+8, no DST). */
export const MANILA = 'Asia/Manila'

type DateInput = Date | string | number

/**
 * A Date whose LOCAL fields (getHours, getDate...) read as Manila wall-clock time.
 * Use it for display math and date-fns calendar helpers only, never to store or send.
 */
export function toManila(value: DateInput): Date {
  return toZonedTime(value, MANILA)
}

/** The real instant (UTC) of 00:00 Manila on the Manila calendar day containing `value`. */
export function startOfManilaDay(value: DateInput): Date {
  const wall = toManila(value)
  wall.setHours(0, 0, 0, 0)
  return fromZonedTime(wall, MANILA)
}

/** Manila calendar day as "yyyy-MM-dd", handy as a map key. */
export function manilaDateKey(value: DateInput): string {
  return formatInTimeZone(value, MANILA, 'yyyy-MM-dd')
}

/** Format an instant in Manila time with a date-fns pattern, e.g. 'EEE d MMM, h:mm a'. */
export function formatManila(value: DateInput, pattern: string): string {
  return formatInTimeZone(value, MANILA, pattern)
}

/** UTC ISO string -> value for <input type="datetime-local"> (Manila wall time). */
export function toManilaInputValue(iso: string): string {
  return formatManila(iso, "yyyy-MM-dd'T'HH:mm")
}

/** <input type="datetime-local"> value (Manila wall time) -> UTC ISO string. */
export function fromManilaInputValue(local: string): string {
  return fromZonedTime(local, MANILA).toISOString()
}

/** Today's Manila date as "yyyy-MM-dd" given an instant. */
export function todayKey(now: DateInput = new Date()): string {
  return manilaDateKey(now)
}

export type DueGroupKey = 'overdue' | 'today' | 'week' | 'later' | 'none'

export interface DueGroup<T> {
  key: DueGroupKey
  label: string
  tasks: T[]
}

export const DUE_GROUP_LABELS: Record<DueGroupKey, string> = {
  overdue: 'Overdue',
  today: 'Today',
  week: 'This week',
  later: 'Later',
  none: 'No date',
}

/** Which bucket a due date falls in. "This week" = the next 7 Manila days after today. */
export function dueGroupKey(dueAt: string | null, now: DateInput = new Date()): DueGroupKey {
  if (!dueAt) return 'none'
  const todayStart = startOfManilaDay(now)
  const tomorrowStart = nextManilaDay(todayStart, 1)
  const weekEnd = nextManilaDay(todayStart, 8)
  const due = new Date(dueAt).getTime()
  if (due < todayStart.getTime()) return 'overdue'
  if (due < tomorrowStart.getTime()) return 'today'
  if (due < weekEnd.getTime()) return 'week'
  return 'later'
}

/** Start (UTC instant) of the Manila day `days` after the day starting at `dayStart`. Manila has no DST. */
function nextManilaDay(dayStart: Date, days: number): Date {
  return new Date(dayStart.getTime() + days * 24 * 60 * 60 * 1000)
}

/**
 * Groups tasks into Overdue / Today / This week / Later / No date, always in that order and
 * always all five (some may be empty, so callers can show per-section empty states).
 * Each group is sorted by dueAt. Callers decide which tasks to pass in (e.g. open only).
 */
export function groupTasksByDue<T extends Pick<TaskItem, 'dueAt'>>(
  tasks: T[],
  now: DateInput = new Date(),
): DueGroup<T>[] {
  const order: DueGroupKey[] = ['overdue', 'today', 'week', 'later', 'none']
  const groups = new Map<DueGroupKey, T[]>(order.map((key) => [key, []]))
  for (const task of tasks) groups.get(dueGroupKey(task.dueAt, now))!.push(task)
  return order.map((key) => ({
    key,
    label: DUE_GROUP_LABELS[key],
    tasks: groups.get(key)!.sort((a, b) => (a.dueAt ? Date.parse(a.dueAt) : 0) - (b.dueAt ? Date.parse(b.dueAt) : 0)),
  }))
}

/** "Tuesday, 10 March" style heading for today's page. */
export function formatManilaLong(value: DateInput): string {
  return format(toManila(value), 'EEEE, d MMMM')
}
