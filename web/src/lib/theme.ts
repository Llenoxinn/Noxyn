import { useCallback, useState } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'noxyn-theme'
const VALID: ThemePreference[] = ['system', 'light', 'dark']

export function readStoredTheme(): ThemePreference {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    if (value && (VALID as string[]).includes(value)) return value as ThemePreference
  } catch {
    // storage blocked (private window): fall back to system
  }
  return 'system'
}

/** Sets or clears <html data-theme>. 'system' removes it so the OS preference applies. */
export function applyTheme(theme: ThemePreference) {
  const root = document.documentElement
  if (theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)
}

/** Call once before first render (main.tsx) so there is no flash of the wrong theme. */
export function applyStoredTheme() {
  applyTheme(readStoredTheme())
}

/** Theme preference hook for Settings: const { theme, setTheme } = useTheme(). */
export function useTheme() {
  const [theme, setThemeState] = useState<ThemePreference>(readStoredTheme)

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next)
    applyTheme(next)
    try {
      if (next === 'system') localStorage.removeItem(STORAGE_KEY)
      else localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // not persisted, still applied for this session
    }
  }, [])

  return { theme, setTheme }
}
