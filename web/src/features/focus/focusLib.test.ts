import { describe, expect, it } from 'vitest'
import { formatClock, formatMinutes, last7Range, weekRange } from './focusLib'

describe('focus ranges (Manila)', () => {
  it('week starts on the Manila Monday', () => {
    // Wed 2026-12-09 10:00 Manila
    expect(weekRange(new Date('2026-12-09T02:00:00Z'))).toEqual({ from: '2026-12-06T16:00:00.000Z', to: '2026-12-13T16:00:00.000Z' })
  })

  it('Sunday belongs to the week that started six days before', () => {
    // Sun 2026-12-13 23:30 Manila = 15:30Z
    expect(weekRange(new Date('2026-12-13T15:30:00Z')).from).toBe('2026-12-06T16:00:00.000Z')
  })

  it('just after midnight Manila is already the new day', () => {
    // Mon 2026-12-14 00:30 Manila = Sun 16:30Z
    expect(weekRange(new Date('2026-12-13T16:30:00Z')).from).toBe('2026-12-13T16:00:00.000Z')
  })

  it('last 7 days end with today', () => {
    expect(last7Range(new Date('2026-12-09T02:00:00Z'))).toEqual({ from: '2026-12-02T16:00:00.000Z', to: '2026-12-09T16:00:00.000Z' })
  })
})

describe('formatting', () => {
  it('formats minutes', () => {
    expect([0, 45, 60, 75, 200].map(formatMinutes)).toEqual(['0 min', '45 min', '1 h', '1 h 15 min', '3 h 20 min'])
  })

  it('formats the clock and rounds seconds up', () => {
    expect(formatClock(25 * 60_000)).toBe('25:00')
    expect(formatClock(59_001)).toBe('01:00')
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(-5)).toBe('00:00')
    expect(formatClock(3_900_000)).toBe('1:05:00')
  })
})
