/** The words and sums the Settings page writes. */
import { format } from 'date-fns'
import type { ScheduleSlot, Semester } from '../../api/types'
import { formatManila, manilaDateKey } from '../../lib/dates'
import { dur } from '../../shell/walk'

const DAY = 86_400_000
const at = (key: string) => Date.parse(`${key}T00:00:00Z`)
/** "yyyy-MM-dd" written with a date-fns pattern, without any time zone in the way. */
export const writeDate = (key: string, pattern: string) => format(new Date(`${key}T00:00:00`), pattern)

/** How many Manila days ago an instant was. */
const daysAgo = (when: number | string, now: Date) => Math.round((at(manilaDateKey(now)) - at(manilaDateKey(when))) / DAY)

export function backupLine(lastBackupAt: string, now: Date): string {
  const ago = daysAgo(lastBackupAt, now)
  const day = ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : formatManila(lastBackupAt, 'EEE d MMM')
  return `Backed up ${day} at ${formatManila(lastBackupAt, 'HH:mm')}`
}

export function ageWords(saved: number, now: Date): string {
  const ago = daysAgo(saved, now)
  return ago <= 0 ? 'today' : ago === 1 ? 'one day old' : `${ago} days old`
}

/** Weeks of the semester, counted from the Monday of its first week. `week` is 0 before it and past `total` after. */
export function semesterSpan(semester: Semester | undefined, now: Date): { total: number; week: number } | null {
  const { startDate, endDate } = semester ?? {}
  if (!startDate || !endDate || endDate < startDate) return null
  const monday = at(startDate) - ((new Date(at(startDate)).getUTCDay() + 6) % 7) * DAY
  const total = Math.ceil(((at(endDate) - monday) / DAY + 1) / 7)
  const today = manilaDateKey(now)
  const week = today < startDate ? 0 : today > endDate ? total + 1 : Math.floor((at(today) - monday) / (7 * DAY)) + 1
  return { total, week }
}

/** Monday first. */
export const weekIndex = (dayOfWeek: number) => (dayOfWeek + 6) % 7

/** A course's classes, gathered by the time they meet. */
export function meetings(slots: ScheduleSlot[]): { time: string; slots: ScheduleSlot[] }[] {
  const sorted = [...slots].sort((a, b) => weekIndex(a.dayOfWeek) - weekIndex(b.dayOfWeek) || a.startTime.localeCompare(b.startTime))
  const groups = new Map<string, ScheduleSlot[]>()
  for (const s of sorted) {
    const time = `${s.startTime} to ${s.endTime}`
    groups.set(time, [...(groups.get(time) ?? []), s])
  }
  return [...groups].map(([time, list]) => ({ time, slots: list }))
}

/** The dates a course's classes run, or null when they run the whole semester. */
export function classRange(slots: ScheduleSlot[], semester: Semester | undefined): string | null {
  const ranges = slots.map((s) => {
    const from = s.startDate && s.startDate !== semester?.startDate ? writeDate(s.startDate, 'd MMM') : null
    const to = s.endDate && s.endDate !== semester?.endDate ? writeDate(s.endDate, 'd MMM') : null
    return from && to ? `${from} to ${to}` : from ? `from ${from}` : to ? `until ${to}` : null
  })
  if (ranges.every((r) => r === null)) return null
  return [...new Set(ranges.map((r) => r ?? 'whole semester'))].join(', ')
}

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))
export const classHours = (slots: ScheduleSlot[]) => dur(slots.reduce((sum, s) => sum + minutes(s.endTime) - minutes(s.startTime), 0))
