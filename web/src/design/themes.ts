/**
 * The redesign's colours, copied from the prototype (prototype/data.js). Each theme is a set of named tokens;
 * the app writes them onto <html> as CSS custom properties (--bg, --accent, --cmsc141, --on-cmsc141, ...).
 * Components use the token names only, never hex values.
 */

export type ThemeName = 'green' | 'dark' | 'midnight' | 'rose' | 'paper'

export const THEME_NAMES: ThemeName[] = ['green', 'dark', 'midnight', 'rose', 'paper']

export type Palette = Record<string, string>

const BASE: Record<ThemeName, Palette> = {
  green: { bg: '#e9edec', surface: '#f4f6f5', surface2: '#dde3e0', text: '#0f1411', muted: '#4f5a53', faint: '#5a665e', border: '#c9d1cc', strong: '#a4aea6', accent: '#017422', on: '#ffffff', danger: '#be2a05', warning: '#885b01', warnsoft: '#f3e3b8', f0: '#dde3e0', f1: '#bdefc9', f2: '#5fed83', f3: '#309a4d', f4: '#0d6731', bar: '#0f1411', bartext: '#e9edec', pop: '#5fed83', belt: '#0f1411' },
  dark: { bg: '#0b0d0c', surface: '#121614', surface2: '#1b201d', text: '#e9edec', muted: '#a4aea6', faint: '#7d8a81', border: '#262c28', strong: '#3a423d', accent: '#5fed83', on: '#0b0d0c', danger: '#ff8182', warning: '#e3b341', warnsoft: '#2d2410', f0: '#1b201d', f1: '#0d3b1e', f2: '#0d6731', f3: '#309a4d', f4: '#5fed83', bar: '#000000', bartext: '#e9edec', pop: '#5fed83', belt: '#1b201d' },
  midnight: { bg: '#070b14', surface: '#0e1422', surface2: '#172033', text: '#e6ecf7', muted: '#9aa7bd', faint: '#7b89a1', border: '#1e2a40', strong: '#33415e', accent: '#5fb9ff', on: '#04101f', danger: '#ff8182', warning: '#f0c060', warnsoft: '#2a2414', f0: '#172033', f1: '#0a2a5c', f2: '#0a50db', f3: '#3094ff', f4: '#8dd6ff', bar: '#02040a', bartext: '#e6ecf7', pop: '#8dd6ff', belt: '#172033' },
  rose: { bg: '#f6ecef', surface: '#fbf5f7', surface2: '#eedde3', text: '#1e1216', muted: '#5e4750', faint: '#765c66', border: '#e0c9d1', strong: '#c9a9b5', accent: '#b01c75', on: '#ffffff', danger: '#be2a05', warning: '#885a00', warnsoft: '#f6e2c4', f0: '#eedde3', f1: '#f9c8e5', f2: '#f67ed2', f3: '#ca2186', f4: '#6e0d46', bar: '#1e1216', bartext: '#f6ecef', pop: '#f9c8e5', belt: '#1e1216' },
  paper: { bg: '#eeede9', surface: '#f7f6f3', surface2: '#e2e1dc', text: '#1f2328', muted: '#55575b', faint: '#616366', border: '#d3d1ca', strong: '#aeaca4', accent: '#7b1f2e', on: '#f7f6f3', danger: '#be2a05', warning: '#7d5400', warnsoft: '#eee1c2', f0: '#e2e1dc', f1: '#e3c7c0', f2: '#c98b86', f3: '#9c4a4f', f4: '#5c1420', bar: '#1f2328', bartext: '#eeede9', pop: '#e8b7ae', belt: '#1f2328' },
}

/** Course token ids, in the order the prototype shows them. */
export const COURSE_IDS = ['arts1', 'math10', 'cmsc106', 'cmsc127', 'cmsc133', 'cmsc141', 'pe2'] as const
export type CourseId = (typeof COURSE_IDS)[number]

/** Each course colour has a light-theme and a dark-theme version. */
export const LIGHT_COURSE: Record<CourseId, string> = { arts1: '#ca2186', math10: '#006ff0', cmsc106: '#8250df', cmsc127: '#008097', cmsc133: '#b57703', cmsc141: '#3d4ec2', pe2: '#ef4319' }
export const DARK_COURSE: Record<CourseId, string> = { arts1: '#f67ed2', math10: '#5fb9ff', cmsc106: '#b69cff', cmsc127: '#39c5dd', cmsc133: '#fabf21', cmsc141: '#8c9bff', pe2: '#ff7b56' }

export const isDarkName = (t: ThemeName) => t === 'dark' || t === 'midnight'

/** "CMSC 141" -> "cmsc141", the token id used in CSS (--cmsc141). Returns null for codes without a colour (e.g. DOJO). */
export function courseToken(code: string | null | undefined): CourseId | null {
  const id = (code ?? '').toLowerCase().replace(/\s+/g, '')
  return (COURSE_IDS as readonly string[]).includes(id) ? (id as CourseId) : null
}

// ---- contrast (WCAG 2) ----

/** Relative luminance of a #rrggbb colour. */
export function lumOf(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contrast ratio between two #rrggbb colours, from 1 to 21. */
export function ratio(a: string, b: string): number {
  const x = lumOf(a)
  const y = lumOf(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

export const INK = '#0b0d0c'

/** Text colour on a filled colour: white when white reaches 4.5:1, otherwise ink. */
export function inkOn(hex: string): string {
  return ratio(hex, '#ffffff') >= 4.5 ? '#ffffff' : INK
}

/**
 * Shifts an accent towards white (dark themes) or black (light themes) in 2% steps until it reaches 4.5:1
 * on the page, a card and a tinted card. Falls back to the theme's own accent.
 */
export function readable(hex: string, t: Palette, dark: boolean): string {
  const to = dark ? 255 : 0
  // 50 steps, 0% to 98%, the same as the prototype's loop.
  for (let step = 0; step < 50; step++) {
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
    if ([t.bg, t.surface, t.surface2].every((b) => ratio(c, b) >= 4.5)) return c
  }
  return t.accent
}

/** The full token set of a theme: its base colours, the course colours and an on- colour for each fill. */
export function palette(name: ThemeName): Palette {
  const base = BASE[name]
  const courses = isDarkName(name) ? DARK_COURSE : LIGHT_COURSE
  const out: Palette = { ...base, 'on-text': base.bg }
  for (const id of COURSE_IDS) {
    out[id] = courses[id]
    out[`on-${id}`] = inkOn(courses[id])
  }
  return out
}

/** The accent choices on the Settings page. */
export const ACCENTS = ['#0a50db', '#8250df', '#b01c75', '#c53211', '#be5b00', '#8a6a00', '#0a7f8f', '#3b4650']

/** One line per theme for the Settings picker, as the prototype words it. */
export const THEME_HINTS: Record<ThemeName, string> = { green: 'light', dark: 'near black', midnight: 'dark blue', rose: 'light pink', paper: 'UP maroon' }
