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
  { id: 'system', label: 'System', hint: 'Matches device', scheme: 'system', swatches: ['#f5f5f7', '#161922', '#0071e3'] },
  { id: 'light', label: 'Light', hint: 'Daylight', scheme: 'light', swatches: ['#f5f5f7', '#ffffff', '#0071e3'] },
  { id: 'dark', label: 'Dark', hint: 'Tinted dark', scheme: 'dark', swatches: ['#0e1015', '#161922', '#4c9aff'] },
  { id: 'paper', label: 'Paper', hint: 'UP maroon', scheme: 'light', swatches: ['#f4efe6', '#fcfaf5', '#7b1f2e'] },
  { id: 'midnight', label: 'Midnight', hint: 'Indigo slate', scheme: 'dark', swatches: ['#0b0f19', '#121826', '#6ea8fe'] },
  { id: 'forest', label: 'Forest', hint: 'Deep pine', scheme: 'dark', swatches: ['#0d1411', '#141f1a', '#52c08d'] },
  { id: 'rose', label: 'Rose', hint: 'Muted blush', scheme: 'light', swatches: ['#f6eff1', '#fffbfc', '#a63a5f'] },
]

/** Returns true when the given (or currently active) theme uses a dark palette. */
export function isDarkTheme(theme: ThemePreference = readStoredTheme()): boolean {
  const option = THEMES.find((t) => t.id === theme)
  if (option && option.scheme !== 'system') return option.scheme === 'dark'
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

const STORAGE_KEY = 'noxyn-theme'
const VALID: ThemePreference[] = THEMES.map((t) => t.id)
const listeners = new Set<(theme: ThemePreference) => void>()

export function readStoredTheme(): ThemePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (value && (VALID as string[]).includes(value)) return value as ThemePreference
  } catch {
    // storage blocked (private window): fall back to system
  }
  return 'system'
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
