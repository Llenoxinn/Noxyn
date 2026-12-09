import { startOfManilaDay } from '../../lib/dates'

const DAY = 86_400_000

export interface FocusRange {
  from: string
  to: string
}

function range(start: Date, days: number): FocusRange {
  return { from: start.toISOString(), to: new Date(start.getTime() + days * DAY).toISOString() }
}

/** Monday 00:00 to next Monday 00:00 in Manila (Manila has no DST, so a day is always 24 h). */
export function weekRange(now: Date): FocusRange {
  const midnight = startOfManilaDay(now).getTime()
  // Adding Manila's +8 h offset makes the UTC fields read as Manila wall time, so getUTCDay is the Manila weekday.
  const sinceMonday = (new Date(midnight + 8 * 3_600_000).getUTCDay() + 6) % 7
  return range(new Date(midnight - sinceMonday * DAY), 7)
}

/** The 7 Manila days ending today. */
export function last7Range(now: Date): FocusRange {
  return range(new Date(startOfManilaDay(now).getTime() - 6 * DAY), 7)
}

/** "1 h 15 min", "45 min", "0 min". */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** Countdown text: "24:59", or "1:05:00" from one hour up. Rounds up so 0:00 only shows at the very end. */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
