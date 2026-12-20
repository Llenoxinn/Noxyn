import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { THEMES, applyAccent, isDarkTheme, readStoredAccent, readStoredTheme, useAccent, useTheme } from './theme'

afterEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.classList.remove('theme-switching')
  vi.restoreAllMocks()
})

describe('useTheme', () => {
  it('defaults to system and sets/clears data-theme', () => {
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('system')
    act(() => result.current.setTheme('dark'))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('noxyn-theme')).toBe('dark')
    act(() => result.current.setTheme('system'))
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('applies curated themes and persists them', () => {
    const { result } = renderHook(() => useTheme())
    for (const option of THEMES.filter((t) => t.id !== 'system')) {
      act(() => result.current.setTheme(option.id))
      expect(document.documentElement.dataset.theme).toBe(option.id)
      expect(localStorage.getItem('noxyn-theme')).toBe(option.id)
    }
  })

  it('ignores unknown stored theme values', () => {
    localStorage.setItem('noxyn-theme', 'nonexistent')
    expect(readStoredTheme()).toBe('system')
  })

  it('reports dark schemes for dark, midnight, and forest', () => {
    expect(isDarkTheme('dark')).toBe(true)
    expect(isDarkTheme('midnight')).toBe(true)
    expect(isDarkTheme('forest')).toBe(true)
    expect(isDarkTheme('light')).toBe(false)
    expect(isDarkTheme('paper')).toBe(false)
    expect(isDarkTheme('rose')).toBe(false)
  })

  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { result } = renderHook(() => useTheme())
    act(() => result.current.setTheme('light'))
    expect(result.current.theme).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})

describe('useAccent', () => {
  it('applies, persists, and resets a custom accent color', () => {
    const { result } = renderHook(() => useAccent())
    expect(readStoredAccent()).toBe('')
    act(() => result.current.setAccent('#1f6a47'))
    expect(result.current.accent).toBe('#1f6a47')
    expect(localStorage.getItem('noxyn-accent')).toBe('#1f6a47')
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('#1f6a47')

    act(() => result.current.setAccent(''))
    expect(localStorage.getItem('noxyn-accent')).toBeNull()
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('')
  })

  it('ignores invalid hex values', () => {
    applyAccent('not-a-color')
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe('')
  })
})
