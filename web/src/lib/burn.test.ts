import { afterEach, describe, expect, it, vi } from 'vitest'
import { burn } from './burn'

/** A stand-in for the Web Animation the fuse runs, which jsdom lacks. */
function fakeAnimation() {
  const a = { pause: vi.fn(), play: vi.fn(), cancel: vi.fn(), onfinish: null as null | (() => void) }
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: () => a })
  return a
}

afterEach(() => {
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate
  vi.useRealTimers()
})

describe('burn', () => {
  it('runs onEnd when the fuse burns out, and takes the fuse away', () => {
    const a = fakeAnimation()
    const el = document.createElement('div')
    const onEnd = vi.fn()
    burn(el, 5000, onEnd)
    expect(el.querySelector('.fuse')).not.toBeNull()
    a.onfinish?.()
    expect(onEnd).toHaveBeenCalledOnce()
    expect(el.querySelector('.fuse')).toBeNull()
  })

  it('stays held while the keyboard is on it, even after the pointer leaves', () => {
    const a = fakeAnimation()
    const el = document.createElement('div')
    burn(el, 5000, () => {})
    el.dispatchEvent(new Event('focusin'))
    el.dispatchEvent(new Event('pointerenter'))
    el.dispatchEvent(new Event('pointerleave'))
    expect(a.play).not.toHaveBeenCalled()
    el.dispatchEvent(new Event('focusout'))
    expect(a.play).toHaveBeenCalledOnce()
  })

  it('puts out cleanly: no onEnd, no more holding', () => {
    const a = fakeAnimation()
    const el = document.createElement('div')
    const onEnd = vi.fn()
    const stop = burn(el, 5000, onEnd)
    stop()
    expect(a.cancel).toHaveBeenCalled()
    expect(a.onfinish).toBeNull()
    el.dispatchEvent(new Event('pointerenter'))
    expect(a.pause).not.toHaveBeenCalled()
    expect(el.querySelector('.fuse')).toBeNull()
  })

  it('still runs out on time without Web Animations', () => {
    vi.useFakeTimers()
    const el = document.createElement('div')
    const onEnd = vi.fn()
    burn(el, 5000, onEnd)
    vi.advanceTimersByTime(4999)
    expect(onEnd).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onEnd).toHaveBeenCalledOnce()
  })
})
