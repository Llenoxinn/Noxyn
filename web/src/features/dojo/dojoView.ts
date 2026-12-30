/** What the two Dojo pages work out from the API before drawing it. */
import { BELT_GOAL } from '../../nx/viz/geometry'
import type { CareerLine, CareerStop, StopStatus } from '../../nx/viz/geometry'
import type { RackRow } from '../../nx/viz/Rack'
import { numberWord } from '../../lib/words'
import type { CareerItemView, CareerStatus } from './careerApi'
import type { DojoItemView, DojoTechnique } from './dojoApi'
import { CATEGORIES } from './dojoLib'

const DAY_MS = 86_400_000
const before = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10)

/** Days until the belt changes. A belt is 30 days, so day 30 starts the next one. */
export const beltLeft = (streak: number) => BELT_GOAL - (streak % BELT_GOAL)

/** Check-ins on each day of the streak that falls on this belt, oldest first. Today counts once it has a check-in. */
export function beltDays(heatmap: { date: string; count: number }[], streak: number, today: string): number[] {
  const counts = new Map(heatmap.map((d) => [d.date, d.count]))
  const end = counts.has(today) ? 0 : 1
  const length = streak % BELT_GOAL
  return Array.from({ length }, (_, i) => counts.get(before(today, end + length - 1 - i)) ?? 1)
}

/** One rack row per category: the difficulty of each solved challenge, oldest solve first. */
export function rackRows(items: DojoItemView[], moves: DojoTechnique[]): RackRow[] {
  const solvedOn = new Map<string, string>()
  for (const m of [...moves].sort((a, b) => a.date.localeCompare(b.date) || a.checkInId - b.checkInId)) solvedOn.set(m.itemId, `${m.date} ${String(m.checkInId).padStart(9, '0')}`)
  const solved = items
    .filter((v) => v.status === 'solved' && v.item.kind === 'challenge')
    .sort((a, b) => (solvedOn.get(a.item.id) ?? '').localeCompare(solvedOn.get(b.item.id) ?? ''))
  return CATEGORIES.map((id) => ({ id, levels: solved.filter((v) => v.item.category === id).map((v) => v.item.difficulty) }))
}

/** "4 Mar", for an API date (yyyy-MM-dd). */
export const shortDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

const STOP_STATUS: Record<CareerStatus, StopStatus> = { planned: 1, 'in-progress': 2, earned: 3 }
export const stopStatus = (view: CareerItemView): StopStatus => (view.progress ? STOP_STATUS[view.progress.status] : 0)

/** A stop on the map that remembers which item it is. */
export interface Stop extends CareerStop {
  view: CareerItemView
}

/** The API's items on their four lines, in the API's order (free first). */
export function careerLines(views: CareerItemView[]): Record<CareerLine, Stop[]> {
  const line = (track: CareerLine) => views.filter((v) => v.item.track === track).map((view) => ({ level: view.item.level, status: stopStatus(view), view }))
  return { offensive: line('offensive'), defensive: line('defensive'), networking: line('networking'), ai: line('ai') }
}

export function careerHeadline(views: CareerItemView[]) {
  const n = (status: StopStatus) => views.filter((v) => stopStatus(v) === status).length
  const done = n(3)
  const moving = n(2)
  return `${numberWord(done)} stop${done === 1 ? '' : 's'} done, ${numberWord(moving).toLowerCase()} train${moving === 1 ? '' : 's'} moving.`
}
