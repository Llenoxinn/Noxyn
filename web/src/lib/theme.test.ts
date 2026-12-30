import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { palette } from '../design/themes'
import { applyStoredTheme, isDarkTheme, migrateOldTheme, readStoredAccent, readStoredTheme, resolveTheme, useAccent, useTheme } from './theme'

const root = document.documentElement
const prop = (n: string) => root.style.getPropertyValue(`--${n}`)

function systemIs(dark: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: dark && q.includes('dark'), media: q, addEventListener: () => {}, removeEventListener: () => {} }))
}

afterEach(() => {
  localStorage.clear()
  root.removeAttribute('style')
  delete root.dataset.theme
  delete root.dataset.dark
  vi.unstubAllGlobals()
})

describe('useTheme', () => {
  it('starts on System, then writes the chosen theme onto <html> and saves it', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('system')
    act(() => result.current.setTheme('midnight'))
    expect(root.dataset.theme).toBe('midnight')
    expect(root.dataset.dark).toBe('true')
    expect(prop('bg')).toBe(palette('midnight').bg)
    expect(prop('cmsc141')).toBe(palette('midnight').cmsc141)
    expect(prop('on-cmsc141')).toBe(palette('midnight')['on-cmsc141'])
    expect(localStorage.getItem('nx-theme')).toBe('"midnight"')
  })

  it('System follows Windows: Green when light, Dark when dark', () => {
    systemIs(false)
    expect(resolveTheme('system')).toBe('green')
    systemIs(true)
    expect(resolveTheme('system')).toBe('dark')
    expect(isDarkTheme('system')).toBe(true)
  })

  it('updates the meta theme-color to the active bar colour for desktop app mode', () => {
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
    try {
      const { result } = renderHook(() => useTheme())
      act(() => result.current.setTheme('paper'))
      expect(meta.getAttribute('content')).toBe(palette('paper').bar)
      act(() => result.current.setTheme('midnight'))
      expect(meta.getAttribute('content')).toBe(palette('midnight').bar)
    } finally {
      meta.remove()
    }
  })

  it('ignores an unknown saved theme', () => {
    localStorage.setItem('nx-theme', '"sepia"')
    expect(readStoredTheme()).toBe('system')
  })
})

describe('moving the old saved theme', () => {
  it('maps the old names, and a saved Forest becomes Dark', () => {
    localStorage.setItem('noxyn-theme', 'forest')
    localStorage.setItem('noxyn-accent', '#AA3300')
    migrateOldTheme()
    expect(readStoredTheme()).toBe('dark')
    expect(readStoredAccent()).toBe('#aa3300')
    expect(localStorage.getItem('noxyn-theme')).toBeNull()
    expect(localStorage.getItem('noxyn-accent')).toBeNull()
  })

  it('turns the old light theme into Green', () => {
    localStorage.setItem('noxyn-theme', 'light')
    applyStoredTheme()
    expect(readStoredTheme()).toBe('green')
    expect(root.dataset.theme).toBe('green')
  })

  it('never overwrites a theme saved under the new key', () => {
    localStorage.setItem('nx-theme', '"rose"')
    localStorage.setItem('noxyn-theme', 'dark')
    migrateOldTheme()
    expect(readStoredTheme()).toBe('rose')
  })
})

describe('useAccent', () => {
  it('recolours the accent and fills, keeps course colours, and resets', () => {
    const { result } = renderHook(() => useAccent())
    act(() => result.current.setAccent('#0a50db'))
    expect(prop('accent')).toBe('#0a50db')
    expect(prop('on')).toBe('#ffffff')
    expect(prop('f2')).toContain('color-mix')
    expect(prop('cmsc141')).toBe(palette('green').cmsc141)
    expect(prop('danger')).toBe(palette('green').danger)
    act(() => result.current.setAccent(''))
    expect(prop('accent')).toBe(palette('green').accent)
    expect(readStoredAccent()).toBe('')
  })

  it('shifts a pale custom accent until it is readable', () => {
    const { result } = renderHook(() => useAccent())
    act(() => result.current.setAccent('#ffe066'))
    expect(prop('accent')).not.toBe('#ffe066')
  })
})
