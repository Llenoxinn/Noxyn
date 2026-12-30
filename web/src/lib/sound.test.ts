import { afterEach, describe, expect, it, vi } from 'vitest'
import { Sound, keyClick, subscribeSound } from './sound'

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

  it('tells whoever draws the switches when it is saved', () => {
    const heard = vi.fn()
    const stop = subscribeSound(heard)
    Sound.save()
    stop()
    Sound.save()
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('keeps nothing about which key was pressed', () => {
    vi.spyOn(Sound, 'play').mockImplementation(() => {})
    for (const key of 'secret') press(key)
    expect(JSON.stringify({ ...localStorage })).toBe('{}')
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
