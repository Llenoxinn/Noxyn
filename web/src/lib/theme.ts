import { useCallback, useEffect, useState } from 'react'
import { courseVars } from '../design/courseLooks'
import { ACCENTS, THEME_HINTS, THEME_NAMES, inkOn, isDarkName, palette, readable } from '../design/themes'
import type { ThemeName } from '../design/themes'

/** What the owner picked. System follows Windows: Green when light, Dark when dark. */
export type ThemePreference = 'system' | ThemeName

export interface ThemeOption {
  id: ThemePreference
  label: string
  hint: string
  /** [page, card, accent], for pickers that show a small sample. */
  swatches: [string, string, string]
}

const sample = (t: ThemeName): [string, string, string] => {
  const p = palette(t)
  return [p.bg, p.surface, p.accent]
}

export const THEMES: ThemeOption[] = [
  { id: 'system', label: 'System', hint: 'follows Windows', swatches: [palette('green').bg, palette('dark').bg, palette('green').accent] },
  ...THEME_NAMES.map((t) => ({ id: t, label: t[0].toUpperCase() + t.slice(1), hint: THEME_HINTS[t], swatches: sample(t) })),
]

export interface AccentPreset {
  label: string
  value: string
}

export const ACCENT_PRESETS: AccentPreset[] = ACCENTS.map((value) => ({ label: `Accent ${value}`, value }))

// Saved as JSON under an nx- prefix, the same as the prototype's store.
const THEME_KEY = 'nx-theme'
const ACCENT_KEY = 'nx-accent'
// The names the app used before the redesign. Read once, then moved to the new keys.
const OLD_THEME_KEY = 'noxyn-theme'
const OLD_ACCENT_KEY = 'noxyn-accent'
const OLD_NAMES: Record<string, ThemePreference> = { system: 'system', light: 'green', dark: 'dark', paper: 'paper', midnight: 'midnight', forest: 'dark', rose: 'rose' }

const DEFAULT: ThemePreference = 'system'
const HEX_RE = /^#[0-9a-fA-F]{6}$/
const VALID: string[] = THEMES.map((t) => t.id)
const listeners = new Set<(theme: ThemePreference) => void>()
const accentListeners = new Set<(accent: string) => void>()

function load(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined // storage blocked, or not JSON
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // not saved, still applied for this session
  }
}

/** Moves a theme and accent saved under the old keys to the new ones. A saved Forest becomes Dark. */
export function migrateOldTheme() {
  try {
    const old = localStorage.getItem(OLD_THEME_KEY)
    if (old !== null) {
      if (localStorage.getItem(THEME_KEY) === null && OLD_NAMES[old]) store(THEME_KEY, OLD_NAMES[old])
      localStorage.removeItem(OLD_THEME_KEY)
    }
    const accent = localStorage.getItem(OLD_ACCENT_KEY)
    if (accent !== null) {
      if (localStorage.getItem(ACCENT_KEY) === null && HEX_RE.test(accent)) store(ACCENT_KEY, accent.toLowerCase())
      localStorage.removeItem(OLD_ACCENT_KEY)
    }
  } catch {
    // storage blocked: nothing to move
  }
}

export function readStoredTheme(): ThemePreference {
  const value = load(THEME_KEY)
  return typeof value === 'string' && VALID.includes(value) ? (value as ThemePreference) : DEFAULT
}

export function readStoredAccent(): string {
  const value = load(ACCENT_KEY)
  return typeof value === 'string' && HEX_RE.test(value) ? value : ''
}

const systemDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false

/** The theme that is actually drawn for a preference. */
export function resolveTheme(pref: ThemePreference = readStoredTheme()): ThemeName {
  if (pref !== 'system') return pref
  return systemDark() ? 'dark' : 'green'
}

/** True when the given (or saved) preference draws a dark theme. */
export function isDarkTheme(pref: ThemePreference = readStoredTheme()): boolean {
  return isDarkName(resolveTheme(pref))
}

/**
 * Writes every token of the theme onto <html> as a CSS custom property. A custom accent recolours everything
 * branded (accent, fills, pop) through colour mixing, after readable() makes it pass contrast. It never touches
 * course colours, danger or warning.
 */
export function applyTheme(pref: ThemePreference, accent = readStoredAccent(), suppressTransition = true) {
  const root = document.documentElement
  const name = resolveTheme(pref)
  const t = palette(name)
  const dark = isDarkName(name)
  if (suppressTransition) root.classList.add('theme-switching')
  for (const [k, v] of Object.entries({ ...t, ...courseVars(name) })) root.style.setProperty(`--${k}`, v)
  if (accent && HEX_RE.test(accent)) {
    const mix = (p: number, w: string) => `color-mix(in oklch, ${accent} ${p}%, ${w})`
    const safe = readable(accent, t, dark)
    root.style.setProperty('--accent', safe)
    root.style.setProperty('--on', inkOn(safe))
    root.style.setProperty('--f1', mix(28, t.bg))
    root.style.setProperty('--f2', mix(62, t.bg))
    root.style.setProperty('--f3', mix(90, dark ? 'white' : 'black'))
    root.style.setProperty('--f4', mix(dark ? 60 : 58, dark ? 'white' : 'black'))
    root.style.setProperty('--pop', mix(55, 'white'))
  }
  root.dataset.theme = name
  root.dataset.dark = String(dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.bar)
  if (suppressTransition) {
    void root.offsetHeight
    requestAnimationFrame(() => root.classList.remove('theme-switching'))
  }
}

let watching = false
/** Call once before the first render (main.tsx), so there is no flash of the wrong theme. */
export function applyStoredTheme() {
  migrateOldTheme()
  applyTheme(readStoredTheme(), readStoredAccent(), false)
  if (!watching && window.matchMedia) {
    watching = true
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => {
      if (readStoredTheme() === 'system') applyTheme('system')
    })
  }
}

/** Saves and applies a theme, and tells any open picker. */
export function saveTheme(next: ThemePreference) {
  store(THEME_KEY, next)
  applyTheme(next)
  for (const listener of listeners) listener(next)
}

/** Saves and applies a custom accent. An empty string goes back to the theme's own accent. */
export function saveAccent(next: string) {
  const clean = HEX_RE.test(next) ? next.toLowerCase() : ''
  store(ACCENT_KEY, clean)
  applyTheme(readStoredTheme(), clean)
  for (const listener of accentListeners) listener(clean)
}

/** const { theme, setTheme } = useTheme() */
export function useTheme() {
  const [theme, setThemeState] = useState<ThemePreference>(readStoredTheme)
  useEffect(() => {
    listeners.add(setThemeState)
    return () => {
      listeners.delete(setThemeState)
    }
  }, [])
  const setTheme = useCallback((next: ThemePreference) => saveTheme(next), [])
  return { theme, setTheme }
}

/** const { accent, setAccent } = useAccent() */
export function useAccent() {
  const [accent, setAccentState] = useState<string>(readStoredAccent)
  useEffect(() => {
    accentListeners.add(setAccentState)
    return () => {
      accentListeners.delete(setAccentState)
    }
  }, [])
  const setAccent = useCallback((next: string) => saveAccent(next), [])
  return { accent, setAccent }
}
