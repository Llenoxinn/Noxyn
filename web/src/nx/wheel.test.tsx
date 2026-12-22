import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TimeWheel } from './TimeWheel'
import { parseTime } from './wheel'

// Reduced motion: the wheel jumps instead of springing, so the values can be read at once.
beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: true })))
afterEach(() => vi.unstubAllGlobals())

const hour = () => screen.getByRole('spinbutton', { name: 'Hour' })
const minute = () => screen.getByRole('spinbutton', { name: 'Minute' })
const type = (el: HTMLElement, keys: string, at = 1000) => [...keys].forEach((key, i) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true })
  Object.defineProperty(e, 'timeStamp', { value: at + i * 100 })
  el.dispatchEvent(e)
})

describe('TimeWheel', () => {
  it('rounds the minutes to its step', () => {
    render(<TimeWheel value="14:32" onChange={() => {}} />)
    expect(hour()).toHaveAttribute('aria-valuetext', '14')
    expect(minute()).toHaveAttribute('aria-valuetext', '30')
    expect(minute()).toHaveAttribute('aria-valuemax', '55')
    expect(screen.getByRole('group', { name: 'Time' })).toHaveClass('wheel')
  })

  it('steps with the arrow and page keys and wraps round', () => {
    const onChange = vi.fn()
    render(<TimeWheel value="23:55" onChange={onChange} />)
    fireEvent.keyDown(hour(), { key: 'ArrowDown' })
    expect(onChange).toHaveBeenLastCalledWith('00:55')
    fireEvent.keyDown(minute(), { key: 'ArrowDown' })
    expect(onChange).toHaveBeenLastCalledWith('00:00')
    fireEvent.keyDown(minute(), { key: 'ArrowUp' })
    expect(onChange).toHaveBeenLastCalledWith('00:55')
    fireEvent.keyDown(hour(), { key: 'PageUp' })
    expect(onChange).toHaveBeenLastCalledWith('21:55')
  })

  it('takes typed digits', () => {
    const onChange = vi.fn()
    render(<TimeWheel value="23:59" step={1} onChange={onChange} />)
    type(hour(), '09')
    expect(onChange).toHaveBeenLastCalledWith('09:59')
    fireEvent.keyDown(hour(), { key: 'ArrowDown' })
    expect(onChange).toHaveBeenLastCalledWith('10:59')
    type(minute(), '30', 5000)
    expect(onChange).toHaveBeenLastCalledWith('10:30')
  })

  it('turns with the mouse wheel', () => {
    const onChange = vi.fn()
    render(<TimeWheel value="10:00" onChange={onChange} />)
    fireEvent.wheel(minute(), { deltaY: 100 })
    expect(onChange).toHaveBeenLastCalledWith('10:05')
  })

  it('follows a new value from outside', () => {
    const { rerender } = render(<TimeWheel value="10:00" onChange={() => {}} />)
    rerender(<TimeWheel value="17:45" onChange={() => {}} />)
    expect(hour()).toHaveAttribute('aria-valuetext', '17')
    expect(minute()).toHaveAttribute('aria-valuetext', '45')
  })
})

describe('parseTime', () => {
  it('rounds to the nearest step, carrying into the hour and past midnight', () => {
    expect(parseTime('14:30', 5)).toEqual([14, 30])
    expect(parseTime('14:32', 5)).toEqual([14, 30])
    expect(parseTime('14:58', 5)).toEqual([15, 0])
    expect(parseTime('23:58', 5)).toEqual([0, 0])
  })
})
