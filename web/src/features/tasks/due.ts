import type { TaskItem } from '../../api/types'
import { formatManila, fromManilaInputValue, groupTasksByDue, manilaDateKey, toManila } from '../../lib/dates'

type DateInput = Date | string | number

/** 23:59 Manila on the Manila day `offsetDays` after `now`, as a UTC ISO string. */
export function endOfManilaDay(now: DateInput, offsetDays = 0): string {
  const shifted = new Date(new Date(now).getTime() + offsetDays * 24 * 60 * 60 * 1000)
  return fromManilaInputValue(`${manilaDateKey(shifted)}T23:59`)
}

/** 23:59 Manila on a "yyyy-MM-dd" date (from <input type="date">). */
export function endOfManilaDate(dateKey: string): string {
  return fromManilaInputValue(`${dateKey}T23:59`)
}

export interface TodayGroups {
  overdue: TaskItem[]
  today: TaskItem[]
  evening: TaskItem[]
  week: TaskItem[]
  none: TaskItem[]
}

/** Splits OPEN tasks into the Today page sections. "Evening" is due today at 18:00 Manila or later. */
export function groupToday(openTasks: TaskItem[], now: DateInput = new Date()): TodayGroups {
  const byKey = Object.fromEntries(groupTasksByDue(openTasks, now).map((g) => [g.key, g.tasks])) as Record<
    'overdue' | 'today' | 'week' | 'later' | 'none',
    TaskItem[]
  >
  const isEvening = (t: TaskItem) => toManila(t.dueAt as string).getHours() >= 18
  return {
    overdue: byKey.overdue,
    today: byKey.today.filter((t) => !isEvening(t)),
    evening: byKey.today.filter(isEvening),
    week: byKey.week,
    none: byKey.none,
  }
}

/** "Fri 13 Mar, 5:00 PM" */
export function formatDue(dueAt: string): string {
  return formatManila(dueAt, 'EEE d MMM, h:mm a')
}
