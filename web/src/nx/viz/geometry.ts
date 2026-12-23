/** The arithmetic behind the drawings (prototype/viz.js). Pure, so it can be tested without drawing anything. */

/** The prototype's repeatable jitter: the same n always gives the same number from 0 to 1. */
export function seed(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5
  return x - Math.floor(x)
}

/** Two decimals, as the prototype writes rect positions. */
export const round2 = (n: number) => +n.toFixed(2)

/** A token name ("f3", "cmsc141") as the CSS colour the drawing uses. */
export const cssC = (name: string) => `var(--${name})`

/** One sheet's height in a pile: the drawing holds `fits` sheets; a taller pile squeezes them instead of leaving it. */
export const sheetHeight = (height: number, fits: number, sheets: number) => height / Math.max(fits, sheets)

/** Days the belt drawing covers: the gate with the next belt stands at day 30. */
export const BELT_GOAL = 30
/** The floor line of the belt drawing. */
export const BELT_FLOOR = 168
export const beltX = (day: number) => 24 + day * 25

/** The roll left to unroll on day `day`: its radius, the end of the unrolled belt and the roll's centre. */
export function beltRoll(day: number) {
  const xr = beltX(day)
  const r = 20 + 34 * Math.sqrt(Math.max(0, BELT_GOAL - day) / BELT_GOAL)
  return { xr, r, cx: xr + r * 0.3, cy: BELT_FLOOR - r }
}

/** The small window on the man and his roll (Today's practice row). At day 12 it is the prototype's "150 20 232 156". */
export const beltCrop = (day: number) => `${beltRoll(day).xr - 174} 20 232 156`

/** Sizes of the skyline. A building is never wider than 1/18 of the drawing, and the tallest block always fits. */
export function cityScale(w: number, h: number, blocks: number, days: number, longest: number, labels: boolean) {
  const gap = w * 0.022
  const width = Math.min(((w - gap * (days - 1)) / blocks) * 0.9, w / 18)
  const floor = h - (labels ? 24 : 3)
  const floors = Math.max(15, Math.ceil(longest / 5))
  return { gap, width, space: width / 9, floor, floorHeight: (floor - width * 0.8) / (floors + 0.5) }
}

export const CAREER_LINES = ['offensive', 'defensive', 'networking', 'ai'] as const
export type CareerLine = (typeof CAREER_LINES)[number]
export type StopLevel = 'starter' | 'intermediate' | 'advanced'
/** 0 open, 1 planned, 2 in progress, 3 earned. */
export type StopStatus = 0 | 1 | 2 | 3

export interface CareerStop {
  level: StopLevel
  status: StopStatus
}

const LEVEL_ORDER: StopLevel[] = ['starter', 'intermediate', 'advanced']
export const MAP_H = 590
export const mapX = (slot: number) => 128 + slot * 174

/**
 * Where every stop on the career map sits. Each level holds at least three slots, as in the prototype; a level with
 * more stops on some line widens the map instead of drawing two stops on one spot.
 */
export function mapLayout(lines: Record<CareerLine, readonly CareerStop[]>) {
  const size = LEVEL_ORDER.map((level) => Math.max(3, ...CAREER_LINES.map((k) => lines[k].filter((s) => s.level === level).length)))
  const first = [0, size[0], size[0] + size[1]]
  const zone = (slot: number) => (slot < first[1] ? 0 : slot < first[2] ? 1 : 2)
  const y = (line: number, slot: number) => 92 + line * 138 - zone(slot) * 24
  // The prototype's map ends one stop into "advanced" (1344 wide); a later stop pushes the edge out.
  const last = Math.max(0, ...CAREER_LINES.flatMap((k) => LEVEL_ORDER.map((level, i) => first[i] + lines[k].filter((s) => s.level === level).length - 1)))
  const width = Math.max(1344, mapX(last) + 172)
  function stops(key: CareerLine) {
    const next = { starter: first[0], intermediate: first[1], advanced: first[2] }
    const line = CAREER_LINES.indexOf(key)
    return lines[key].map((stop, index) => {
      const slot = next[stop.level]++
      return { ...stop, index, slot, x: mapX(slot), y: y(line, slot) }
    })
  }
  return { width, height: MAP_H, first, zone, y, stops }
}
