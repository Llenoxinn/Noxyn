/** The date arithmetic of the new-task sheet. Dates are Manila "yyyy-MM-dd" keys; weekdays count from Monday = 0. */
import { format } from 'date-fns'
import { manilaDateKey } from '../../lib/dates'

const DAY = 86_400_000
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const utc = (key: string) => Date.parse(`${key}T00:00:00Z`)
export const addDays = (key: string, days: number) => new Date(utc(key) + days * DAY).toISOString().slice(0, 10)
/** Monday = 0. */
export const weekday = (key: string) => (new Date(utc(key)).getUTCDay() + 6) % 7
/** A local Date on the same calendar day, for date-fns' words. */
const local = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)))
export const words = (key: string, pattern: string) => format(local(key), pattern)

/** The first code the text names as whole words, spaces optional: "cmsc141" names CMSC 141, "Type 2" does not name PE 2. */
export function mentionedCourse(text: string, codes: string[]): string | undefined {
  return codes.find((code) => new RegExp(`(?<![a-z0-9])${code.replace(/\s+/g, '\\s*')}(?![a-z0-9])`, 'i').test(text))
}

/** The seven days the sheet offers, today first. */
export function weekFrom(now: Date): { key: string; name: string; num: number }[] {
  const today = manilaDateKey(now)
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDays(today, i)
    return { key, name: DAYS[weekday(key)], num: Number(key.slice(8)) }
  })
}

/** "today", "yesterday", "3 days late", "Tue 9", and "Tue 23 Mar" past the week on offer. */
export function dayWord(key: string, now: Date): string {
  const n = Math.round((utc(key) - utc(manilaDateKey(now))) / DAY)
  if (n === 0) return 'today'
  if (n === -1) return 'yesterday'
  if (n < 0) return `${-n} days late`
  return words(key, n < 7 ? 'EEE d' : 'EEE d MMM')
}

/** Every date from `start` to `end` that falls on one of `days`. At most a year, as the API allows. */
export function repeatDates(start: string, days: number[], end: string): string[] {
  const out: string[] = []
  for (let key = start, i = 0; key <= end && i <= 366; key = addDays(key, 1), i++) if (days.includes(weekday(key))) out.push(key)
  return out
}

/** The skip grid: a column per month, a row per weekday. A column is as wide as its fullest cell. */
export function repeatMonths(dates: string[], days: number[]) {
  const sorted = [...days].sort((a, b) => a - b)
  const keys = [...new Set(dates.map((d) => d.slice(0, 7)))]
  const rows = sorted.map((day) => ({ day, cells: keys.map((m) => dates.filter((d) => d.startsWith(m) && weekday(d) === day)) }))
  const months = keys.map((key, i) => ({ key, name: words(`${key}-01`, 'MMM'), weight: Math.max(1, ...rows.map((r) => r.cells[i].length)) }))
  return { months, rows }
}
