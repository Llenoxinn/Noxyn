/** What the Today page says, worked out from real data (the rules of the prototype's V.today). All times Manila. */
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { courseToken } from '../../design/themes'
import { formatManila, fromManilaInputValue, manilaDateKey } from '../../lib/dates'
import { roundHours, runsOn } from '../../lib/schedule'
import { daysFrom } from '../../lib/tags'
import { numberWord } from '../../lib/words'
import type { CityBlock } from '../../nx/viz/City'
import type { WeekClass, WeekDue, WeekPlan } from '../../nx/viz/Week'
import { dur, laterClass } from '../../shell/walk'

const DAY = 86_400_000

/** The Manila date `n` days from now, "yyyy-MM-dd". */
export const dateKey = (now: Date, n = 0) => manilaDateKey(new Date(now.getTime() + n * DAY))
/** A Manila date and "HH:mm" as the instant the API stores. */
const instant = (key: string, time: string) => fromManilaInputValue(`${key}T${time}`)
const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
/** 14:30 is 14.5, the drawings' clock. */
const hoursOf = (at: string) => minutesOf(formatManila(at, 'HH:mm')) / 60

/** The words on a button: the first two of the title. */
export const shortTitle = (title: string) => title.split(' ').slice(0, 2).join(' ').replace(/[:,;.-]+$/, '')

const byDue = (a: TaskItem, b: TaskItem) => Date.parse(a.dueAt as string) - Date.parse(b.dueAt as string)

export function splitTasks(tasks: TaskItem[], now: Date) {
  const open = tasks.filter((t) => t.completedAt === null)
  const dated = (keep: (days: number) => boolean) => open.filter((t) => t.dueAt !== null && keep(daysFrom(t.dueAt, now))).sort(byDue)
  return {
    late: dated((d) => d < 0),
    today: dated((d) => d === 0),
    later: dated((d) => d > 0),
    done: tasks
      .filter((t) => t.completedAt !== null && daysFrom(t.completedAt, now) === 0)
      .sort((a, b) => Date.parse(a.completedAt as string) - Date.parse(b.completedAt as string)),
    undated: open.filter((t) => t.dueAt === null),
  }
}

/** The classes that meet on the Manila date `key`, earliest first. */
export function classesOn(slots: ScheduleSlot[], key: string) {
  const weekday = new Date(`${key}T00:00:00Z`).getUTCDay()
  return slots.filter((s) => s.dayOfWeek === weekday && runsOn(s, key)).sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime))
}

/** Hours of class on that Manila date. */
export const classHoursOn = (slots: ScheduleSlot[], key: string) =>
  roundHours(classesOn(slots, key).reduce((sum, s) => sum + minutesOf(s.endTime) - minutesOf(s.startTime), 0) / 60)

export const things = (n: number) => (n === 0 ? 'Nothing' : `${numberWord(n)} thing${n === 1 ? '' : 's'}`)

/** The two lines of the big heading and the sentence under it. */
export function heroOf(today: TaskItem[], slots: ScheduleSlot[], now: Date): { lines: [string, string]; sub: string | null } {
  const todays = classesOn(slots, dateKey(now))
  const clock = minutesOf(formatManila(now, 'HH:mm'))
  const next = todays.find((s) => minutesOf(s.startTime) > clock)
  if (next) {
    const start = minutesOf(next.startTime)
    const before = today.filter((t) => hoursOf(t.dueAt as string) * 60 <= start).length
    const busyUntil = Math.max(clock, ...todays.filter((s) => minutesOf(s.startTime) <= clock).map((s) => minutesOf(s.endTime)))
    const what = next.kind === 'lab' ? 'lab' : 'class'
    return {
      lines: [`${things(before)} before`, `your ${next.courseCode} ${what}.`],
      sub: `${dur(Math.max(0, start - busyUntil))} free. ${next.room ?? next.courseCode} at ${next.startTime}.`,
    }
  }
  const later = laterClass(slots, dateKey(now))
  const sub = later && `Next class: ${later.slot.courseCode}, ${formatManila(instant(later.date, '12:00'), 'EEE')} ${later.slot.startTime}.`
  return { lines: today.length ? [`${things(today.length)} left`, 'tonight.'] : ['All done.', 'Go outside.'], sub }
}

/** The new deadline `n` days on: a late task counts from today, and the hour stays. */
export function movedDue(dueAt: string | null, n: number, now: Date) {
  const from = dueAt ? Math.max(0, daysFrom(dueAt, now)) : 0
  return instant(dateKey(now, from + n), dueAt ? formatManila(dueAt, 'HH:mm') : '23:59')
}

/** Where "Move to today" puts carried-over work: 21:00, or the end of the day when that has passed. */
export function lateDue(now: Date) {
  const time = formatManila(now, 'HH:mm') < '21:00' ? '21:00' : '23:59'
  return { dueAt: instant(dateKey(now), time), time }
}

/** This week, Monday to Sunday, as the week drawing wants it. */
export function weekOf(slots: ScheduleSlot[], tasks: TaskItem[], now: Date) {
  const monday = -((Number(formatManila(now, 'i')) + 6) % 7)
  const keys = Array.from({ length: 7 }, (_, i) => dateKey(now, monday + i))
  const noon = keys.map((k) => instant(k, '12:00'))
  const classes: WeekClass[] = keys.flatMap((key, day) =>
    classesOn(slots, key).map((s) => ({ course: courseToken(s.courseCode), day, from: minutesOf(s.startTime) / 60, to: minutesOf(s.endTime) / 60 })),
  )
  const dayOf = (at: string) => keys.indexOf(manilaDateKey(at))
  const plans: WeekPlan[] = []
  const due: WeekDue[] = []
  for (const t of tasks) {
    if (t.completedAt === null && t.plannedStartAt && dayOf(t.plannedStartAt) >= 0) {
      const from = hoursOf(t.plannedStartAt)
      plans.push({ day: dayOf(t.plannedStartAt), from, to: from + (t.estimateMinutes ?? 60) / 60 })
    }
    if (t.dueAt && dayOf(t.dueAt) >= 0) due.push({ day: dayOf(t.dueAt), at: hoursOf(t.dueAt) })
  }
  const sameMonth = keys[0].slice(0, 7) === keys[6].slice(0, 7)
  return {
    classes,
    plans,
    due,
    note: `${formatManila(noon[0], sameMonth ? 'd' : 'd MMM')} to ${formatManila(noon[6], 'd MMM')}`,
    label: `The week of ${formatManila(noon[0], 'd MMMM')}`,
    days: noon.map((at, i) => ({ name: formatManila(at, 'EEE'), date: Number(keys[i].slice(8)), today: keys[i] === dateKey(now) })),
  }
}

/** Challenges checked in on each day of the current streak, oldest first; the belt draws at most 30. */
export function streakDays(heatmap: { date: string; count: number }[], streak: number, now: Date) {
  const counts = new Map(heatmap.map((d) => [d.date, d.count]))
  const end = counts.has(dateKey(now)) ? 0 : -1
  const length = Math.min(30, streak)
  return Array.from({ length }, (_, i) => counts.get(dateKey(now, end - length + 1 + i)) ?? 0)
}

export interface FocusBlock {
  courseCode: string | null
  startedAt: string
  endedAt: string
}

export function focusBlocks(sessions: FocusBlock[], now: Date): CityBlock[] {
  return [...sessions]
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .map((s) => ({
      course: courseToken(s.courseCode),
      minutes: Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60_000),
      day: daysFrom(s.startedAt, now) === 0 ? 'today' : formatManila(s.startedAt, 'EEE'),
    }))
    .filter((b) => b.minutes > 0)
}
