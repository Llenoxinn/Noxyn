/** How the redesign's task lists split and word tasks. All days are Manila days. */
import type { TaskItem } from '../../api/types'
import { fromManilaInputValue, manilaDateKey, toManilaInputValue } from '../../lib/dates'
import { daysFrom } from '../../lib/tags'
import { addDays } from './sheet'

export interface TaskGroup {
  name: 'overdue/' | 'today/' | 'this-week/' | 'next/' | 'no-date/'
  tasks: TaskItem[]
}

const due = (t: TaskItem) => (t.dueAt ? Date.parse(t.dueAt) : 0)
export const byDue = (a: TaskItem, b: TaskItem) => due(a) - due(b) || a.id - b.id

/** The open tasks as the prototype groups them; empty groups are left out. */
export function groupOpen(tasks: TaskItem[], now: Date): TaskGroup[] {
  const groups: TaskGroup[] = (['overdue/', 'today/', 'this-week/', 'next/', 'no-date/'] as const).map((name) => ({ name, tasks: [] }))
  for (const t of tasks.filter((t) => t.completedAt === null).sort(byDue)) {
    const d = t.dueAt === null ? null : daysFrom(t.dueAt, now)
    groups[d === null ? 4 : d < 0 ? 0 : d === 0 ? 1 : d < 7 ? 2 : 3].tasks.push(t)
  }
  return groups.filter((g) => g.tasks.length > 0)
}

/** Finished on today's Manila date, oldest first. */
export function doneToday(tasks: TaskItem[], now: Date): TaskItem[] {
  const today = manilaDateKey(now)
  return tasks
    .filter((t) => t.completedAt !== null && manilaDateKey(t.completedAt) === today)
    .sort((a, b) => Date.parse(a.completedAt!) - Date.parse(b.completedAt!))
}

/** "Tomorrow", "A day later" and "Next week": from the due day, or from today when that has passed; same hour. */
export function laterDue(dueAt: string | null, days: number, now: Date): string {
  const today = manilaDateKey(now)
  const local = dueAt ? toManilaInputValue(dueAt) : `${today}T23:59`
  const day = local.slice(0, 10) > today ? local.slice(0, 10) : today
  return fromManilaInputValue(`${addDays(day, days)}T${local.slice(11)}`)
}

/** The word after the course on a row. */
export function kindOf(t: TaskItem): string {
  return [t.type === 'other' ? 'task' : t.type, t.seriesId && 'weekly', t.priority === 'high' && 'high priority'].filter(Boolean).join(', ')
}
