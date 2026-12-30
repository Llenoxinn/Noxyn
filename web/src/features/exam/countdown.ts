import { startOfManilaDay } from '../../lib/dates'
import { formatCountdown } from '../../lib/schedule'

/** "in 5 days", "tomorrow", "in 3 h 20 min" on the day itself, or "It has started". Days are Manila calendar days. */
export function examCountdown(dueAt: string, now: Date): string {
  const ms = Date.parse(dueAt) - now.getTime()
  if (ms <= 0) return 'It has started'
  const days = Math.round((startOfManilaDay(dueAt).getTime() - startOfManilaDay(now).getTime()) / 86_400_000)
  if (days === 0) return formatCountdown(Math.ceil(ms / 60_000))
  return days === 1 ? 'tomorrow' : `in ${days} days`
}
