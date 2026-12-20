import type { DojoCategory, DojoItem, DojoKind, DojoMode, DojoStatus, DojoWarning } from './dojoApi'

export const CATEGORIES: DojoCategory[] = ['web', 'forensics', 'pwn', 'reversing', 'stego', 'osint']

export const CATEGORY_LABELS: Record<DojoCategory | 'review', string> = {
  web: 'Web',
  forensics: 'Forensics',
  pwn: 'Pwn',
  reversing: 'Reversing',
  stego: 'Stego',
  osint: 'OSINT',
  review: 'Review',
}

export const MODES: { value: DojoMode; label: string; hint: string }[] = [
  { value: 'solve', label: 'Solve', hint: 'Challenges plus one writeup' },
  { value: 'learn', label: 'Learn', hint: 'One lesson, its easiest lab, one writeup' },
  { value: 'light', label: 'Light', hint: 'One writeup only' },
]

export const SLOT_LABELS: Record<string, string> = { challenge: 'Challenge', lesson: 'Lesson', writeup: 'Writeup', setup: 'Setup' }

/** Weekday map entries besides plain categories (Settings). */
export const WEEKDAY_RULES: { value: string; label: string }[] = [
  { value: 'stego-osint', label: 'Stego / OSINT (alternating weeks)' },
  { value: 'weakest', label: 'Weakest focus category' },
  { value: 'review', label: 'Review' },
]

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export const LEARNED_MAX = 280

export interface WarningInfo {
  /** Red for live malware, amber for untrusted binaries, grey for size only. */
  tone: 'danger' | 'warning' | 'neutral'
  label: string
  /** Shown in the confirm dialog before the link opens; null means badge only. */
  confirm: string | null
}

export const WARNINGS: Record<DojoWarning, WarningInfo> = {
  'live-malware': {
    tone: 'danger',
    label: 'Live malware',
    confirm:
      'Contains live malware. Open it only inside your analysis VM, never on your Windows host. Archives usually use the password infected: do not extract them outside the VM.',
  },
  'untrusted-binary': {
    tone: 'warning',
    label: 'Untrusted binary',
    confirm:
      'Untrusted binary. Run it only in your VM or WSL, never on your Windows host. Static analysis in Ghidra is safe; executing it is not. crackmes.one archives use the password crackmes.one.',
  },
  'large-download': {
    tone: 'neutral',
    label: 'Large download',
    confirm: null,
  },
}

export const LARGE_DOWNLOAD_HINT = 'Large download. Check disk space; analysing it with 5.7 GB of RAM may need the VM closed or a smaller tool profile.'

/** Warnings that ask for a confirm on the first click, in display order. */
export function confirmWarnings(item: Pick<DojoItem, 'warnings'>): DojoWarning[] {
  return item.warnings.filter((w) => WARNINGS[w]?.confirm)
}

const ACK_KEY = 'noxyn.dojo.warningAck'

/** Items whose warning confirm was dismissed with "don't show again". Storage can be unavailable, so failures read as empty. */
export function readAcknowledged(): Set<string> {
  try {
    const raw = localStorage.getItem(ACK_KEY)
    const list: unknown = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

export function acknowledge(itemId: string) {
  try {
    const set = readAcknowledged()
    set.add(itemId)
    localStorage.setItem(ACK_KEY, JSON.stringify([...set]))
  } catch {
    // Private mode or full storage: the dialog simply shows again next time.
  }
}

/** Two-strikes fallback when an item has no known writeup: a web search limited to CTFtime (CTFtime has no text-search URL of its own). */
export function writeupSearchUrl(title: string) {
  return `https://duckduckgo.com/?q=${encodeURIComponent(`site:ctftime.org writeup ${title}`)}`
}

export interface CheckInForm {
  status: DojoStatus
  learned: string
  stuck: string
  minutes: string
}

/** Same rules as the API: solved and attempted need what was learned (1-280) and minutes (1-600); attempted also needs where it got stuck. */
export function validateCheckIn(form: CheckInForm): Record<string, string> {
  const errors: Record<string, string> = {}
  const learned = form.learned.trim()
  const stuck = form.stuck.trim()
  if (learned.length > LEARNED_MAX) errors.learned = `Keep it to ${LEARNED_MAX} characters.`
  if (stuck.length > LEARNED_MAX) errors.stuck = `Keep it to ${LEARNED_MAX} characters.`
  if (form.status === 'skipped') return errors
  if (!learned) errors.learned = 'Write one line on what you learned.'
  const minutes = Number(form.minutes)
  if (!form.minutes.trim() || !Number.isInteger(minutes) || minutes < 1 || minutes > 600) errors.minutes = 'Minutes must be a whole number from 1 to 600.'
  if (form.status === 'attempted' && !stuck) errors.stuck = 'Write where you got stuck.'
  return errors
}

/** The reflection prompt: writeups ask for the technique being stolen. */
export function learnedLabel(kind: DojoKind) {
  return kind === 'writeup' ? "The technique I'm stealing" : 'What I learned'
}

/** Status buttons per kind: writeups and setup items are "read" or "done" rather than solved. */
export function statusLabel(kind: DojoKind, status: DojoStatus) {
  if (status === 'solved') return kind === 'writeup' ? 'Read' : kind === 'setup' ? 'Done' : 'Solved'
  return status === 'attempted' ? 'Attempted' : 'Skip'
}

export interface HeatCell {
  date: string
  count: number
}

/**
 * 26 Monday-first week columns ending with the week of `today` (yyyy-MM-dd, Manila).
 * Days after today are null so the grid keeps its shape.
 */
export function heatmapWeeks(days: { date: string; count: number }[], today: string, weeks = 26): (HeatCell | null)[][] {
  const counts = new Map(days.map((d) => [d.date, d.count]))
  const end = parseKey(today)
  const weekday = (end.getUTCDay() + 6) % 7
  const start = new Date(end)
  start.setUTCDate(end.getUTCDate() - weekday - (weeks - 1) * 7)
  const columns: (HeatCell | null)[][] = []
  for (let w = 0; w < weeks; w++) {
    const column: (HeatCell | null)[] = []
    for (let d = 0; d < 7; d++) {
      const day = new Date(start)
      day.setUTCDate(start.getUTCDate() + w * 7 + d)
      const key = toKey(day)
      column.push(day > end ? null : { date: key, count: counts.get(key) ?? 0 })
    }
    columns.push(column)
  }
  return columns
}

function parseKey(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function toKey(date: Date) {
  return date.toISOString().slice(0, 10)
}
