import { useCallback, useEffect, useState } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark' | 'paper' | 'midnight' | 'forest' | 'rose'

export interface ThemeOption {
  id: ThemePreference
  label: string
  hint: string
  scheme: 'system' | 'light' | 'dark'
  /** Swatch preview colors: [bg, surface, accent]. */
  swatches: [string, string, string]
}

export const THEMES: ThemeOption[] = [
  { id: 'system', label: 'System', hint: 'Matches device', scheme: 'system', swatches: ['#f4f6f2', '#161922', '#1f6a47'] },
  { id: 'light', label: 'Sage', hint: 'Light & green', scheme: 'light', swatches: ['#f4f6f2', '#fbfcfa', '#1f6a47'] },
  { id: 'paper', label: 'Paper', hint: 'UP maroon', scheme: 'light', swatches: ['#f4efe6', '#fcfaf5', '#7b1f2e'] },
  { id: 'rose', label: 'Rose', hint: 'Muted blush', scheme: 'light', swatches: ['#f6eff1', '#fffbfc', '#a63a5f'] },
  { id: 'dark', label: 'Dark', hint: 'Tinted dark', scheme: 'dark', swatches: ['#0e1015', '#161922', '#4c9aff'] },
  { id: 'midnight', label: 'Midnight', hint: 'Indigo slate', scheme: 'dark', swatches: ['#0b0f19', '#121826', '#6ea8fe'] },
  { id: 'forest', label: 'Forest', hint: 'Deep pine', scheme: 'dark', swatches: ['#0d1411', '#141f1a', '#52c08d'] },
]

export interface AccentPreset {
  label: string
  value: string
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { label: 'Forest', value: '#1f6a47' },
  { label: 'Sage', value: '#3f7d58' },
  { label: 'Maroon', value: '#7b1f2e' },
  { label: 'Ocean', value: '#25638f' },
  { label: 'Slate', value: '#475569' },
  { label: 'Terracotta', value: '#a44a2a' },
]

const STORAGE_KEY = 'noxyn-theme'
const ACCENT_KEY = 'noxyn-accent'
const VALID: ThemePreference[] = THEMES.map((t) => t.id)
const HEX_RE = /^#[0-9a-fA-F]{6}$/
const listeners = new Set<(theme: ThemePreference) => void>()
const accentListeners = new Set<(accent: string) => void>()

/** Returns true when the given (or currently active) theme uses a dark palette. */
export function isDarkTheme(theme: ThemePreference = readStoredTheme()): boolean {
  const option = THEMES.find((t) => t.id === theme)
  if (option && option.scheme !== 'system') return option.scheme === 'dark'
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

export function readStoredTheme(): ThemePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (value && (VALID as string[]).includes(value)) return value as ThemePreference
  } catch {
    // storage blocked (private window): fall back to system
  }
  return 'system'
}

export function readStoredAccent(): string {
  try {
    const value = localStorage.getItem(ACCENT_KEY)
    if (value && HEX_RE.test(value)) return value
  } catch {
    // storage blocked
  }
  return ''
}

/** Applies or clears a custom accent override on <html> using CSS color-mix. */
export function applyAccent(hex: string) {
  const style = document.documentElement.style
  if (!hex || !HEX_RE.test(hex)) {
    style.removeProperty('--accent')
    style.removeProperty('--accent-hover')
    style.removeProperty('--accent-soft')
    style.removeProperty('--accent-contrast')
    style.removeProperty('--focus-ring')
    return
  }
  style.setProperty('--accent', hex)
  style.setProperty('--accent-hover', `color-mix(in srgb, ${hex} 85%, black)`)
  style.setProperty('--accent-soft', `color-mix(in srgb, ${hex} 13%, transparent)`)
  style.setProperty('--accent-contrast', '#ffffff')
  style.setProperty('--focus-ring', hex)
}

/** Sets or clears <html data-theme>. Suppresses transitions for one frame to avoid smeared swaps. */
export function applyTheme(theme: ThemePreference, suppressTransition = true) {
  const root = document.documentElement
  if (suppressTransition) {
    root.classList.add('theme-switching')
  }
  if (theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)

  if (suppressTransition) {
    void root.offsetHeight
    requestAnimationFrame(() => root.classList.remove('theme-switching'))
  }
}

/** Call once before first render (main.tsx) so there is no flash of the wrong theme. */
export function applyStoredTheme() {
  applyTheme(readStoredTheme(), false)
  applyAccent(readStoredAccent())
}

/** Persists and applies the chosen theme preference, notifying any open Settings picker. */
export function saveTheme(next: ThemePreference) {
  applyTheme(next)
  try {
    if (next === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // not persisted, still applied for this session
  }
  for (const listener of listeners) listener(next)
}

/** Persists and applies a custom accent hex (empty string resets to theme default). */
export function saveAccent(next: string) {
  const clean = HEX_RE.test(next) ? next.toLowerCase() : ''
  applyAccent(clean)
  try {
    if (!clean) localStorage.removeItem(ACCENT_KEY)
    else localStorage.setItem(ACCENT_KEY, clean)
  } catch {
    // not persisted, still applied for this session
  }
  for (const listener of accentListeners) listener(clean)
}

/** Theme preference hook for Settings: const { theme, setTheme } = useTheme(). */
export function useTheme() {
  const [theme, setThemeState] = useState<ThemePreference>(readStoredTheme)

  useEffect(() => {
    listeners.add(setThemeState)
    return () => {
      listeners.delete(setThemeState)
    }
  }, [])

  const setTheme = useCallback((next: ThemePreference) => {
    saveTheme(next)
  }, [])

  return { theme, setTheme }
}

/** Custom accent hook: const { accent, setAccent } = useAccent(). */
export function useAccent() {
  const [accent, setAccentState] = useState<string>(readStoredAccent)

  useEffect(() => {
    accentListeners.add(setAccentState)
    return () => {
      accentListeners.delete(setAccentState)
    }
  }, [])

  const setAccent = useCallback((next: string) => {
    saveAccent(next)
  }, [])

  return { accent, setAccent }
}
