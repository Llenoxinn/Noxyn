import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sound, keyClick } from './sound'

const input = document.createElement('input')
const press = (key: string, target: EventTarget = input, isTrusted = true) => keyClick({ key, target, isTrusted })

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
  Sound.on = false
})

describe('Sound', () => {
  it('is off until turned on, and saves under the prototype keys', () => {
    expect(Sound.on).toBe(false)
    Sound.on = true
    Sound.save()
    expect(localStorage.getItem('nx-snd')).toBe('true')
    expect(localStorage.getItem('nx-sndv')).toBe('60')
    expect(JSON.parse(localStorage.getItem('nx-sndk') as string)).toEqual({ actions: true, keys: true, timer: true })
  })

  it('clicks for typing in a field, saying only which kind of click', () => {
    const play = vi.spyOn(Sound, 'play').mockImplementation(() => {})
    press('a')
    press(' ')
    press('Backspace')
    press('Shift')
    press('a', document.body)
    press('a', input, false)
    expect(play.mock.calls).toEqual([['key', 'keys'], ['space', 'keys'], ['key', 'keys']])
  })
})
