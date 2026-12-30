import { formatManila, manilaDateKey } from '../../lib/dates'
import { daysFrom } from '../../lib/tags'
import { dur } from '../../shell/walk'

/** The big number and the words beside it. Days are Manila calendar days; hours and minutes on the day itself. Null once it has started. */
export function countdown(dueAt: string, now: Date): { big: number; words: string; exact: string } | null {
  const minutes = Math.ceil((Date.parse(dueAt) - now.getTime()) / 60_000)
  if (minutes <= 0) return null
  const days = daysFrom(dueAt, now)
  if (days > 0) {
    const whole = Math.floor(minutes / 1440)
    const rest = minutes % 1440
    const exact = [whole > 0 && `${whole} ${whole === 1 ? 'day' : 'days'}`, rest > 0 && dur(rest)].filter(Boolean).join(' and ')
    return { big: days, words: days === 1 ? 'day left' : 'days left', exact }
  }
  if (minutes < 60) return { big: minutes, words: minutes === 1 ? 'minute left' : 'minutes left', exact: '' }
  const hours = Math.floor(minutes / 60)
  return { big: hours, words: hours === 1 ? 'hour left' : 'hours left', exact: dur(minutes) }
}

/** How far away an exam is, on its chip. */
export function wait(dueAt: string | null, now: Date): string {
  if (!dueAt) return 'no date'
  if (Date.parse(dueAt) <= now.getTime()) return 'past'
  const days = daysFrom(dueAt, now)
  return days === 0 ? 'today' : `${days} ${days === 1 ? 'day' : 'days'}`
}

const MOST = 24

/** One bubble a card, up to 24; past that they show the share. A due card or a known one never disappears in the rounding. */
export function bubbles(cards: number, due: number): { total: number; known: number } {
  const total = Math.min(MOST, cards)
  const known = cards - due
  if (cards <= MOST || known === 0 || due === 0) return { total, known: Math.min(total, known) }
  return { total, known: Math.min(total - 1, Math.max(1, Math.round((known / cards) * total))) }
}

export interface GapDay {
  /** Manila "yyyy-MM-dd" */
  date: string
  times: string[]
  /** When the exam starts, on its own day. */
  exam: string | null
}

/** The suggested blocks by day, then the exam. */
export function gapDays(blocks: { startAt: string }[], dueAt: string): GapDay[] {
  const days = new Map<string, GapDay>()
  const day = (at: string) => {
    const date = manilaDateKey(at)
    const found = days.get(date) ?? { date, times: [], exam: null }
    days.set(date, found)
    return found
  }
  for (const b of blocks) day(b.startAt).times.push(formatManila(b.startAt, 'HH:mm'))
  day(dueAt).exam = formatManila(dueAt, 'HH:mm')
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
}
