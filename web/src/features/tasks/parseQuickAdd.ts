import * as chrono from 'chrono-node'
import type { Priority } from '../../api/types'
import { formatManila, fromManilaInputValue } from '../../lib/dates'

export interface ParsedQuickAdd {
  title: string
  courseCode: string | null
  priority: Priority | null
  /** UTC ISO string, or null when no date was found. */
  dueAt: string | null
  /** The text chrono recognised as the date, for the chip label. */
  dateText: string | null
}

const MANILA_OFFSET_MIN = 480
const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase()

/**
 * "DFA set fri 5pm #cmsc141 !high" -> title "DFA set", due Friday 17:00 Manila, CMSC 141, high.
 * Dates are read as Manila wall time. A date with no time becomes 23:59 Manila.
 */
export function parseQuickAdd(text: string, now: Date = new Date(), courseCodes: string[] = []): ParsedQuickAdd {
  let rest = text
  let priority: Priority | null = null
  let courseCode: string | null = null

  rest = rest.replace(/(^|\s)!(low|high)\b/gi, (_m, pre: string, p: string) => {
    priority = p.toLowerCase() as Priority
    return pre
  })

  const tag = /(^|\s)#([a-z]+)\s?(\d+)?/i
  const m = tag.exec(rest)
  if (m) {
    const full = courseCodes.find((c) => squash(c) === squash(m[2] + (m[3] ?? '')))
    if (full) {
      courseCode = full
      rest = rest.replace(tag, m[1])
    }
  }

  let dueAt: string | null = null
  let dateText: string | null = null
  const results = chrono.parse(rest, { instant: now, timezone: MANILA_OFFSET_MIN }, { forwardDate: true })
  if (results.length > 0) {
    const r = results[0]
    const hasTime = r.start.isCertain('hour')
    // date() is the true instant for the Manila reference; read it back as Manila wall time
    const wall = formatManila(r.start.date(), "yyyy-MM-dd'T'HH:mm")
    dueAt = fromManilaInputValue(hasTime ? wall : `${wall.slice(0, 10)}T23:59`)
    dateText = r.text
    rest = `${rest.slice(0, r.index)} ${rest.slice(r.index + r.text.length)}`
  }

  const title = rest.replace(/\s+/g, ' ').trim()
  return { title, courseCode, priority, dueAt, dateText }
}
