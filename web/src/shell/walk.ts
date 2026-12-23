import { format } from 'date-fns'
import type { ScheduleSlot, Semester } from '../api/types'
import { courseToken } from '../design/themes'
import type { MarkId } from '../design/marks'
import { manilaDateKey, toManila } from '../lib/dates'
import { nextClass, runsOn } from '../lib/schedule'

/** The walk under the top of the window: the next class is a door, and its mark is walking there. */
export interface WalkState {
  state: 'far' | 'soon' | 'in' | 'away'
  id: MarkId
  big: string
  name: string
  sub: string
  /** Steps on the path. */
  n: number
  /** The step the mark stands on. */
  at: number
  door: 'shut' | 'open'
}

/** Used until the owner names the semester. */
export const SEMESTER_NAME = '2nd Semester'

const DAY = 86_400_000
/** A "yyyy-MM-dd" key as a UTC instant, for whole-day arithmetic. */
const at = (key: string) => Date.parse(`${key}T00:00:00Z`)
const keyOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} m` : ''}` : `${m} m`)

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

const className = (s: ScheduleSlot) => (s.kind === 'lab' ? `${s.courseCode} lab` : s.courseCode)

function step(p: number, n: number) {
  return Math.round(p * (n - 1))
}

/** The first class on a later day, within the next 200 days. */
export function laterClass(slots: ScheduleSlot[], todayKey: string) {
  for (let d = 1; d <= 200; d++) {
    const ms = at(todayKey) + d * DAY
    const day = new Date(ms)
    const found = slots
      .filter((s) => s.dayOfWeek === day.getUTCDay() && runsOn(s, keyOf(ms)))
      .sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))[0]
    if (found) return { slot: found, date: keyOf(ms) }
  }
  return null
}

/** What the walk shows at this moment, or null when there is no class to walk to. */
export function walkState(slots: ScheduleSlot[], semester: Semester | undefined, now: Date): WalkState | null {
  const today = manilaDateKey(now)

  const start = semester?.startDate
  if (start && today < start) {
    const days = Math.round((at(start) - at(today)) / DAY)
    return {
      state: 'away', id: 'logo', big: `${days} day${days === 1 ? '' : 's'}`, name: semester?.name || SEMESTER_NAME,
      sub: `starts ${format(new Date(`${start}T00:00:00`), 'EEE d MMM')}`, n: days, at: 0, door: 'shut',
    }
  }

  const next = nextClass(slots, now)
  if (!next) {
    const later = laterClass(slots, today)
    if (!later) return null
    const { slot, date } = later
    const when = `${format(new Date(`${date}T00:00:00`), 'EEE')} ${slot.startTime}`
    return {
      state: 'far', id: courseToken(slot.courseCode) ?? 'logo', big: 'Done for today', name: className(slot),
      sub: slot.room ? `${when}, ${slot.room}` : when, n: 24, at: step(0.04, 24), door: 'shut',
    }
  }

  const { slot, ongoing } = next
  const wall = toManila(now)
  const nowMin = wall.getHours() * 60 + wall.getMinutes()
  const time = ongoing ? `until ${slot.endTime}` : slot.startTime
  const base = { id: courseToken(slot.courseCode) ?? ('logo' as const), name: className(slot), sub: slot.room ? `${slot.room}, ${time}` : time }

  if (ongoing) {
    const length = minutesOf(slot.endTime) - minutesOf(slot.startTime)
    const left = minutesOf(slot.endTime) - nowMin
    const n = Math.max(1, Math.round(length / 5))
    return { ...base, state: 'in', big: `${dur(left)} left`, n, at: step(1 - left / length, n), door: 'open' }
  }

  const left = next.minutesUntil
  const span = left <= 120 ? 120 : 240
  const soon = left <= 10
  return {
    ...base, state: soon ? 'soon' : 'far', big: left <= 0 ? 'Now' : dur(left),
    n: 24, at: step(Math.min(1, Math.max(0.02, 1 - left / span)), 24), door: soon ? 'open' : 'shut',
  }
}

/** "week 8 of 20": Monday-based weeks, counted from the week the semester starts in. Null outside the semester. */
export function semesterWeek(semester: Semester | undefined, now: Date): { week: number; total: number } | null {
  const { startDate, endDate } = semester ?? {}
  if (!startDate || !endDate) return null
  const today = manilaDateKey(now)
  if (today < startDate || today > endDate) return null
  const monday = at(startDate) - ((new Date(at(startDate)).getUTCDay() + 6) % 7) * DAY
  return {
    week: Math.floor((at(today) - monday) / (7 * DAY)) + 1,
    total: Math.ceil(((at(endDate) - monday) / DAY + 1) / 7),
  }
}
