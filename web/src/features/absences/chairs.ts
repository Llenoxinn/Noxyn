import { numberWord } from '../../lib/words'
import type { AbsenceSummary } from './absencesApi'

/** One chair for each hour you may miss; a missed hour empties one. */
export function chairs(limitHours: number, usedHours: number): { total: number; gone: number } {
  if (limitHours <= 0) return { total: 0, gone: 0 }
  const total = Math.min(40, Math.max(1, Math.floor(limitHours)))
  if (usedHours >= limitHours) return { total, gone: total }
  const share = Math.round((usedHours / limitHours) * total)
  return { total, gone: Math.min(total - 1, usedHours > 0 ? Math.max(1, share) : 0) }
}

/** The big words and the sentence after them. `meetingHours` is the course's longest meeting, null without a schedule. */
export function leftWords({ remainingHours, status }: Pick<AbsenceSummary, 'remainingHours' | 'status'>, meetingHours: number | null): { big: string; rest: string } {
  const left = remainingHours ?? 0
  if (status === 'over') return { big: `${-left} h over`, rest: 'You are past the limit. Talk to your instructor.' }
  const big = `${left} h left`
  if (status === 'near') return { big, rest: 'Missing one more class passes the limit.' }
  const more = meetingHours ? Math.floor(left / meetingHours) : 0
  return { big, rest: more > 0 ? `${numberWord(more)} more ${more === 1 ? 'class' : 'classes'} before the limit.` : '' }
}
