import { format } from 'date-fns'
import { runsOn } from './schedule'
import type { ScheduleSlot, TaskInput, TaskItem } from '../api/types'
import { fromManilaInputValue, manilaDateKey } from './dates'

/**
 * Calendar maths on Manila calendar days. A day is a "yyyy-MM-dd" key, so none of this
 * depends on the browser's time zone. Weeks start on Sunday (dayOfWeek 0 = Sunday).
 */
export type DayKey = string

export const WEEK_START_HOUR = 7
export const WEEK_END_HOUR = 21

function toUtcDate(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function fromUtcDate(date: Date): DayKey {
  return date.toISOString().slice(0, 10)
}

export function addDays(key: DayKey, days: number): DayKey {
  const date = toUtcDate(key)
  date.setUTCDate(date.getUTCDate() + days)
  return fromUtcDate(date)
}

/** Same day-of-month where possible (31 Jan + 1 month = 28 Feb). */
export function addMonths(key: DayKey, months: number): DayKey {
  const date = toUtcDate(key)
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(day, last))
  return fromUtcDate(date)
}

/** 0 = Sunday ... 6 = Saturday. */
export function dayOfWeekOf(key: DayKey): number {
  return toUtcDate(key).getUTCDay()
}

export function monthOf(key: DayKey): string {
  return key.slice(0, 7)
}

/** Sunday-first weeks covering the month of `anchor`, each 7 keys (4 to 6 rows). */
export function monthMatrix(anchor: DayKey): DayKey[][] {
  const first = `${monthOf(anchor)}-01`
  const last = fromUtcDate(new Date(Date.UTC(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)), 0)))
  const start = addDays(first, -dayOfWeekOf(first))
  const weeks: DayKey[][] = []
  for (let cursor = start; cursor <= last; cursor = addDays(cursor, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(cursor, i)))
  }
  return weeks
}

/** The Sunday-to-Saturday week containing `key`. */
export function weekRange(key: DayKey): DayKey[] {
  const start = addDays(key, -dayOfWeekOf(key))
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** Format a day key with a date-fns pattern, e.g. formatDayKey('2026-12-08', 'EEEE, d MMMM'). */
export function formatDayKey(key: DayKey, pattern: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return format(new Date(y, m - 1, d), pattern)
}

/** "HH:mm" -> minutes after midnight. */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function slotMinutes(slot: Pick<ScheduleSlot, 'startTime' | 'endTime'>): number {
  return Math.max(0, timeToMinutes(slot.endTime) - timeToMinutes(slot.startTime))
}

/** Recurring weekly slots that fall on this day (and within their first and last date), ordered by start time. */
export function slotsForDate(slots: ScheduleSlot[], key: DayKey): ScheduleSlot[] {
  const dow = dayOfWeekOf(key)
  return slots.filter((s) => s.dayOfWeek === dow && runsOn(s, key)).sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime))
}

/** Tasks with a due date, grouped by Manila due day and sorted by time. Undated tasks are left out. */
export function tasksByDay(tasks: TaskItem[]): Map<DayKey, TaskItem[]> {
  const map = new Map<DayKey, TaskItem[]>()
  for (const task of tasks) {
    if (!task.dueAt) continue
    const key = manilaDateKey(task.dueAt)
    const list = map.get(key) ?? []
    list.push(task)
    map.set(key, list)
  }
  for (const list of map.values()) list.sort((a, b) => Date.parse(a.dueAt!) - Date.parse(b.dueAt!))
  return map
}

export type WorkloadLevel = 'free' | 'light' | 'moderate' | 'heavy'

export interface Workload {
  level: WorkloadLevel
  /** 0 to 3: how many bar segments to fill, so level is never colour alone. */
  bars: 0 | 1 | 2 | 3
  /** "Free", "Light", "Moderate" or "Heavy". */
  label: string
  openTasks: number
  classHours: number
  /** "2 tasks · 3 h class" */
  summary: string
}

const LEVELS: Record<WorkloadLevel, { label: string; bars: 0 | 1 | 2 | 3 }> = {
  free: { label: 'Free', bars: 0 },
  light: { label: 'Light', bars: 1 },
  moderate: { label: 'Moderate', bars: 2 },
  heavy: { label: 'Heavy', bars: 3 },
}

/** Score = 2 per open task + 1 per class hour. Under 4 light, under 7 moderate, else heavy. */
export function workloadFor(openTasks: number, classMinutes: number): Workload {
  const classHours = Math.round((classMinutes / 60) * 10) / 10
  const score = openTasks * 2 + classMinutes / 60
  const level: WorkloadLevel = score === 0 ? 'free' : score < 4 ? 'light' : score < 7 ? 'moderate' : 'heavy'
  const parts: string[] = []
  if (openTasks > 0) parts.push(`${openTasks} ${openTasks === 1 ? 'task' : 'tasks'}`)
  if (classMinutes > 0) parts.push(`${classHours} h class`)
  return { level, ...LEVELS[level], openTasks, classHours, summary: parts.join(' · ') || 'Nothing scheduled' }
}

/** Workload for one day from the grouped tasks and the slot list. Done tasks do not count. */
export function workloadForDay(key: DayKey, tasksMap: Map<DayKey, TaskItem[]>, slots: ScheduleSlot[]): Workload {
  const open = (tasksMap.get(key) ?? []).filter((t) => !t.completedAt).length
  const minutes = slotsForDate(slots, key).reduce((sum, s) => sum + slotMinutes(s), 0)
  return workloadFor(open, minutes)
}

/** "10:00–11:30 · Lecture · Rm 204" */
export function slotLabel(slot: Pick<ScheduleSlot, 'startTime' | 'endTime' | 'kind' | 'room'>): string {
  const kind = slot.kind === 'other' ? '' : ` · ${slot.kind === 'lab' ? 'Lab' : 'Lecture'}`
  return `${slot.startTime}–${slot.endTime}${kind}${slot.room ? ` · ${slot.room}` : ''}`
}

/** The next focused day for a key press, or null if the key is not a navigation key. */
export function nextFocusKey(key: DayKey, pressed: string): DayKey | null {
  switch (pressed) {
    case 'ArrowLeft': return addDays(key, -1)
    case 'ArrowRight': return addDays(key, 1)
    case 'ArrowUp': return addDays(key, -7)
    case 'ArrowDown': return addDays(key, 7)
    case 'PageUp': return addMonths(key, -1)
    case 'PageDown': return addMonths(key, 1)
    default: return null
  }
}

// ---- time grid: overlap packing, pointer maths, Manila to UTC ----

export const SNAP_MINUTES = 15
const GRID_START = WEEK_START_HOUR * 60
const GRID_END = WEEK_END_HOUR * 60

export interface Packed {
  /** Zero-based column inside the cluster of overlapping blocks. */
  col: number
  /** How many columns that cluster needs; width is 1 / cols. */
  cols: number
}

/**
 * Column packing for concurrent blocks. Blocks that overlap (directly or through a chain)
 * form a cluster; inside it each block takes the first column that is free. Back-to-back
 * blocks (end === start) do not overlap. The result is in the same order as the input.
 */
export function packColumns(items: { start: number; end: number }[]): Packed[] {
  const order = items.map((_, i) => i).sort((a, b) => items[a].start - items[b].start || items[a].end - items[b].end)
  const result: Packed[] = items.map(() => ({ col: 0, cols: 1 }))
  let cluster: number[] = []
  let columnEnds: number[] = []
  let clusterEnd = -Infinity

  const flush = () => {
    for (const i of cluster) result[i].cols = columnEnds.length
    cluster = []
    columnEnds = []
  }

  for (const i of order) {
    const { start, end } = items[i]
    if (cluster.length > 0 && start >= clusterEnd) flush()
    let col = columnEnds.findIndex((e) => e <= start)
    if (col === -1) col = columnEnds.length
    columnEnds[col] = end
    result[i].col = col
    cluster.push(i)
    clusterEnd = Math.max(clusterEnd, end)
  }
  flush()
  return result
}

/**
 * Vertical positions (in minutes) for task markers in a single lane. Markers keep their own
 * time unless the one above would be covered, then they move down by `gap`. Input order is kept.
 */
export function stackMarkers(starts: number[], gap: number): number[] {
  const out = [...starts]
  const order = starts.map((_, i) => i).sort((a, b) => starts[a] - starts[b])
  let previous = -Infinity
  for (const i of order) {
    out[i] = Math.max(starts[i], previous + gap)
    previous = out[i]
  }
  return out
}

export function snapMinutes(minutes: number, step = SNAP_MINUTES): number {
  return Math.round(minutes / step) * step
}

/** Pointer y inside a grid of `height` px to snapped minutes after midnight, kept inside the last full slot. */
export function yToMinutes(y: number, height: number): number {
  if (!(height > 0)) return GRID_START
  const raw = GRID_START + (y / height) * (GRID_END - GRID_START)
  return Math.min(Math.max(snapMinutes(raw), GRID_START), GRID_END - SNAP_MINUTES)
}

/** Minutes after midnight to a 0 to 100 position on the 7:00 to 21:00 grid. */
export function minutesToPercent(minutes: number): number {
  return (Math.min(Math.max(minutes - GRID_START, 0), GRID_END - GRID_START) / (GRID_END - GRID_START)) * 100
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Every 15-minute start the grid offers: 07:00 to 20:45. */
export function slotOptions(): number[] {
  const out: number[] = []
  for (let m = GRID_START; m < GRID_END; m += SNAP_MINUTES) out.push(m)
  return out
}

/** A Manila day plus minutes after midnight, as the UTC ISO instant to store in dueAt. */
export function minutesToDueAt(key: DayKey, minutes: number): string {
  return fromManilaInputValue(`${key}T${minutesToTime(minutes)}`)
}

/** The full PUT body for a task with a new dueAt; every other editable field is copied. */
export function taskInputWithDue(task: TaskItem, dueAt: string | null): TaskInput {
  return {
    title: task.title,
    details: task.details,
    courseCode: task.courseCode,
    type: task.type,
    priority: task.priority,
    dueAt,
    plannedStartAt: task.plannedStartAt,
    estimateMinutes: task.estimateMinutes,
  }
}
