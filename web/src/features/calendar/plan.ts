/**
 * The calendar's rules, ported from the prototype (places.js). Days are Manila "yyyy-MM-dd" keys and times are
 * minutes after Manila midnight. A planned block is a task's plannedStartAt plus estimateMinutes.
 */
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { addDays, dayOfWeekOf, formatDayKey, minutesToTime, slotsForDate, timeToMinutes } from '../../lib/calendar'
import type { DayKey } from '../../lib/calendar'
import { formatManila, fromManilaInputValue, manilaDateKey } from '../../lib/dates'

/** The grid: 07:00 to 22:00, 46 px an hour, snapping to half hours. */
export const GRID_START = 7 * 60
export const GRID_END = 22 * 60
export const HOUR_PX = 46
export const STEP = 30
/** The length of a block for a task that has no estimate. */
export const DEFAULT_MINUTES = 60
/** The longest estimate the API accepts. */
const MAX_MINUTES = 600
/** "Fit it in" looks between these hours (today: from now). */
const FIT_FROM = 8 * 60
const FIT_UNTIL = 21 * 60

export interface Block {
  task: TaskItem
  day: DayKey
  start: number
  end: number
}

export interface Spot {
  day: DayKey
  start: number
}

export const minutesOfDay = (at: string | Date) => timeToMinutes(formatManila(at, 'HH:mm'))

export const lengthOf = (task: TaskItem) => task.estimateMinutes ?? DEFAULT_MINUTES

/** The planned blocks of the open tasks. */
export function blocksOf(tasks: TaskItem[]): Block[] {
  return tasks.flatMap((task) => {
    if (!task.plannedStartAt || task.completedAt) return []
    const start = minutesOfDay(task.plannedStartAt)
    return [{ task, day: manilaDateKey(task.plannedStartAt), start, end: start + lengthOf(task) }]
  })
}

/** Who already has some of [start, end) on a day: a course code or a task's title, else null. `skip` is the task being moved. */
export function clash(day: DayKey, start: number, end: number, slots: ScheduleSlot[], blocks: Block[], skip?: number): string | null {
  const taken = [
    ...slotsForDate(slots, day).map((s) => ({ name: s.courseCode, start: timeToMinutes(s.startTime), end: timeToMinutes(s.endTime) })),
    ...blocks.filter((b) => b.day === day && b.task.id !== skip).map((b) => ({ name: b.task.title, start: b.start, end: b.end })),
  ]
  return taken.find((x) => start < x.end && end > x.start)?.name ?? null
}

/**
 * The first gap of `length` minutes in the next seven days, on a half hour. Null when there is none.
 * With a due time still ahead, the gap must end by it; a late task takes the next gap.
 */
export function freeSlot(length: number, now: Date, slots: ScheduleSlot[], blocks: Block[], skip?: number, dueAt?: string | null): Spot | null {
  const due = dueAt ? Date.parse(dueAt) : NaN
  const limit = due > now.getTime() ? due : Infinity
  const today = manilaDateKey(now)
  const next = Math.max(Math.ceil(minutesOfDay(now) / STEP) * STEP, GRID_START)
  for (let d = 0; d < 7; d++) {
    const day = addDays(today, d)
    for (let start = d ? FIT_FROM : next; start + length <= FIT_UNTIL; start += STEP) {
      if (Date.parse(atIso(day, start + length)) > limit) return null
      if (!clash(day, start, start + length, slots, blocks, skip)) return { day, start }
    }
  }
  return null
}

/** Open tasks still without a time, soonest due first. A weekly series shows its next occurrence only. */
export function inboxOf(tasks: TaskItem[]): TaskItem[] {
  const due = (t: TaskItem) => (t.dueAt ? Date.parse(t.dueAt) : Number.MAX_SAFE_INTEGER)
  const series = new Set<string>()
  return tasks
    .filter((t) => !t.completedAt)
    .sort((a, b) => due(a) - due(b) || a.createdAt.localeCompare(b.createdAt) || a.id - b.id)
    .filter((t) => {
      if (!t.seriesId) return !t.plannedStartAt
      // The first occurrence still without a time stands for the series.
      if (t.plannedStartAt || series.has(t.seriesId)) return false
      series.add(t.seriesId)
      return true
    })
}

export const atIso = (day: DayKey, minutes: number) => fromManilaInputValue(`${day}T${minutesToTime(minutes)}`)

export const planFields = (spot: Spot, length: number) => ({ plannedStartAt: atIso(spot.day, spot.start), estimateMinutes: length })

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high))
const snap = (minutes: number) => Math.round(minutes / STEP) * STEP

/** Where a block of `length` lands when held by its middle, `y` px below the top of the grid. */
export function dropStart(y: number, length: number): number {
  return clamp(snap(GRID_START + (y / HOUR_PX) * 60 - length / 2), GRID_START, GRID_END - length)
}

/**
 * The length of a block starting at `start` whose end is pulled to `end`. It ends by 22:00, except that a block
 * already `length` long past that keeps what it has.
 */
export function resizedLength(start: number, end: number, length = 0): number {
  const room = Math.max(STEP, Math.floor((GRID_END - start) / STEP) * STEP, length)
  return clamp(snap(end - start), STEP, Math.min(MAX_MINUTES, room))
}

/** "30 min", "1 h", "1.5 h". */
export const lengthLabel = (minutes: number) => (minutes >= 60 ? `${+(minutes / 60).toFixed(1)} h` : `${minutes} min`)

/** Hours in a total, to one decimal: 19.5 */
export const hoursOf = (minutes: number) => +(minutes / 60).toFixed(1)

/** Monday first. */
export const weekdayIndex = (day: DayKey) => (dayOfWeekOf(day) + 6) % 7

export function weekOf(day: DayKey): DayKey[] {
  const monday = addDays(day, -weekdayIndex(day))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** "8 to 14 Mar", or "29 Mar to 4 Apr". */
export function weekLabel(monday: DayKey): string {
  const sunday = addDays(monday, 6)
  const same = monday.slice(0, 7) === sunday.slice(0, 7)
  return `${formatDayKey(monday, same ? 'd' : 'd MMM')} to ${formatDayKey(sunday, 'd MMM')}`
}

export function monthDays(day: DayKey): DayKey[] {
  const out: DayKey[] = []
  for (let d = `${day.slice(0, 7)}-01`; d.slice(0, 7) === day.slice(0, 7); d = addDays(d, 1)) out.push(d)
  return out
}
