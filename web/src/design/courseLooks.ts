/**
 * The owner's own mark and colour per course (PATCH /api/courses/{code}), applied in one place: the mark drawings
 * are swapped in MARKS, so every drawing that reads them follows, and lib/theme.ts lays the colours over the theme's
 * course tokens. Remembered locally so a reload paints them before the API answers.
 */
import type { Course } from '../api/types'
import { MARKS } from './marks'
import type { MarkId } from './marks'
import { COURSE_IDS, DARK_COURSE, LIGHT_COURSE, courseToken, inkOn, isDarkName, palette, ratio } from './themes'
import type { CourseId, ThemeName } from './themes'

/** The course editor's colours: [name, light version, dark version]. */
export const TINTS: [string, string, string][] = [
  ...COURSE_IDS.map((id): [string, string, string] => [id, LIGHT_COURSE[id], DARK_COURSE[id]]),
  ['olive', '#5a7d00', '#b5d64a'],
  ['brick', '#a4472a', '#f0a284'],
  ['slate', '#56636e', '#a9b8c4'],
]

/** The drawings as they shipped, for the mark picker and for going back to the default. */
export const DEFAULT_MARKS: Record<MarkId, readonly string[]> = { ...MARKS }

/** The course editor's marks, in the prototype's order. */
export const PICKS: MarkId[] = [...COURSE_IDS, 'book', 'flask', 'globe', 'bars', 'tune', 'talk', 'leaf', 'atom', 'coin', 'pen', 'hall', 'heart', 'star', 'cup']

/** What a screen reader calls each mark: what the drawing shows. */
export const MARK_NAMES: Partial<Record<MarkId, string>> = {
  arts1: 'Picture', math10: 'Spiral', cmsc106: 'Magnifier', cmsc127: 'Database', cmsc133: 'Chip', cmsc141: 'Rings', pe2: 'Dumbbell',
  book: 'Book', flask: 'Flask', globe: 'Globe', bars: 'Bar chart', tune: 'Music note', talk: 'Speech bubble', leaf: 'Leaf',
  atom: 'Atom', coin: 'Coin', pen: 'Pen', hall: 'Columns', heart: 'Heart', star: 'Star', cup: 'Cup',
}

/** And each colour, by its name in TINTS or its value in themes.ts ACCENTS. */
export const COLOUR_NAMES: Record<string, string> = {
  arts1: 'Pink', math10: 'Blue', cmsc106: 'Violet', cmsc127: 'Teal', cmsc133: 'Amber', cmsc141: 'Indigo', pe2: 'Orange',
  olive: 'Olive', brick: 'Brick', slate: 'Slate',
}

export interface Look {
  mark: MarkId | null
  color: string | null
}

const KEY = 'nx-looks'
const HEX = /^#[0-9a-fA-F]{6}$/
let looks: Partial<Record<CourseId, Look>> = {}
let version = 0
const listeners = new Set<() => void>()

/**
 * The colour as it can be drawn in a theme: 3:1 against the page and a card, and its own text 4.5:1. A weak one is
 * moved towards white (dark themes) or black in 2% steps, as the prototype does with a weak accent.
 */
export function legible(hex: string, theme: ThemeName): string {
  const t = palette(theme)
  const to = isDarkName(theme) ? 255 : 0
  for (let step = 0; step <= 50; step++) {
    const p = step / 50
    const c =
      '#' +
      [1, 3, 5]
        .map((i) =>
          Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - p) + to * p)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    if (ratio(c, t.bg) >= 3 && ratio(c, t.surface) >= 3 && ratio(c, inkOn(c)) >= 4.5) return c
  }
  return t.text
}

/** A picker colour has a light and a dark version; any other saved colour is used as it is, if it reads. */
export function themed(hex: string, theme: ThemeName): string {
  const tint = TINTS.find(([, light, dark]) => light === hex.toLowerCase() || dark === hex.toLowerCase())
  return legible(tint ? tint[isDarkName(theme) ? 2 : 1] : hex.toLowerCase(), theme)
}

/** The course tokens a theme has to override. */
export function courseVars(theme: ThemeName): Record<string, string> {
  const out: Record<string, string> = {}
  for (const id of COURSE_IDS) {
    const color = looks[id]?.color
    if (!color) continue
    out[id] = themed(color, theme)
    out[`on-${id}`] = inkOn(out[id])
  }
  return out
}

function swapMarks() {
  const drawn = MARKS as unknown as Record<string, readonly string[]>
  for (const id of COURSE_IDS) drawn[id] = DEFAULT_MARKS[looks[id]?.mark ?? id]
}

const clean = (look: Partial<Look> | undefined): Look | undefined => {
  const mark = look?.mark && Object.hasOwn(DEFAULT_MARKS, look.mark) ? look.mark : null
  const color = look?.color && HEX.test(look.color) ? look.color.toLowerCase() : null
  return mark || color ? { mark, color } : undefined
}

function replace(next: Partial<Record<CourseId, Look>>): boolean {
  if (JSON.stringify(next) === JSON.stringify(looks)) return false
  looks = next
  swapMarks()
  version++
  return true
}

/** Takes the looks from the courses the API sent. True when something changed; then call announceLooks. */
export function setCourseLooks(courses: Course[]): boolean {
  const next: Partial<Record<CourseId, Look>> = {}
  for (const id of COURSE_IDS) {
    const course = courses.find((c) => courseToken(c.code) === id)
    const look = course ? clean({ mark: course.mark as MarkId | null, color: course.color }) : undefined
    if (look) next[id] = look
  }
  const changed = replace(next)
  if (changed) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // storage blocked: still applied for this session
    }
  }
  return changed
}

export const announceLooks = () => listeners.forEach((l) => l())
export const looksVersion = () => version
export function subscribeLooks(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

try {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Look>
  const next: Partial<Record<CourseId, Look>> = {}
  for (const id of COURSE_IDS) {
    const look = clean(saved?.[id])
    if (look) next[id] = look
  }
  replace(next)
} catch {
  // nothing saved, or not JSON
}
