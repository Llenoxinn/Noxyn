import { describe, expect, it } from 'vitest'
import type { ScheduleSlot } from '../api/types'
import { formatCountdown, nextClass, runsOn, withSemester } from './schedule'

const slot = (id: number, day: ScheduleSlot['dayOfWeek'], start: string, end: string, code = 'CMSC 141'): ScheduleSlot => ({
  id, courseCode: code, dayOfWeek: day, startTime: start, endTime: end, room: 'R1', kind: 'lecture',
})
// 2026-03-10 is a Tuesday
const slots = [slot(1, 2, '13:00', '14:30', 'CMSC 127'), slot(2, 2, '09:00', '10:30'), slot(3, 3, '08:00', '09:00')]
const at = (hhmm: string, date = '2026-03-10') => `${date}T${hhmm}:00+08:00`

describe('nextClass', () => {
  it('before the first class', () => {
    const n = nextClass(slots, at('08:18'))!
    expect(n.slot.id).toBe(2)
    expect(n.minutesUntil).toBe(42)
    expect(n.ongoing).toBe(false)
  })
  it('between classes', () => {
    expect(nextClass(slots, at('11:00'))!.slot.id).toBe(1)
  })
  it('during a class', () => {
    const n = nextClass(slots, at('09:30'))!
    expect(n.slot.id).toBe(2)
    expect(n.ongoing).toBe(true)
    expect(n.minutesUntil).toBe(0)
  })
  it('after the last class', () => {
    expect(nextClass(slots, at('14:30'))).toBeNull()
  })
  it('Sunday with no slots', () => {
    expect(nextClass(slots, at('09:00', '2026-03-08'))).toBeNull()
  })
  it('uses the Manila day, not the UTC day', () => {
    expect(nextClass(slots, '2026-03-09T23:30:00Z')!.slot.id).toBe(2) // Tue 07:30 Manila
    expect(nextClass(slots, '2026-03-10T23:30:00Z')!.slot.id).toBe(3) // Wed 07:30 Manila
  })
})

describe('formatCountdown', () => {
  it('formats', () => {
    expect(formatCountdown(42)).toBe('in 42 min')
    expect(formatCountdown(120)).toBe('in 2 h')
    expect(formatCountdown(75)).toBe('in 1 h 15 min')
  })
})

describe('class dates', () => {
  const dated = (startDate: string | null, endDate: string | null): ScheduleSlot => ({ ...slot(9, 2, '09:00', '10:30'), startDate, endDate })

  it('a class runs only between its first and last date, inclusive', () => {
    const s = dated('2026-02-03', '2026-03-10')
    expect(runsOn(s, '2026-02-02')).toBe(false)
    expect(runsOn(s, '2026-02-03')).toBe(true)
    expect(runsOn(s, '2026-03-10')).toBe(true)
    expect(runsOn(s, '2026-03-11')).toBe(false)
    expect(runsOn(dated(null, null), '2030-01-01')).toBe(true)
  })

  it('classes without their own dates take the semester dates; their own dates win', () => {
    const [plain, own] = withSemester([dated(null, null), dated(null, '2026-04-01')], { startDate: '2026-01-26', endDate: '2026-05-29' })
    expect(plain).toMatchObject({ startDate: '2026-01-26', endDate: '2026-05-29' })
    expect(own).toMatchObject({ startDate: '2026-01-26', endDate: '2026-04-01' })
    expect(withSemester([dated(null, null)], undefined)[0]).toMatchObject({ startDate: null, endDate: null })
  })

  it('the next class skips a class whose last date has passed', () => {
    expect(nextClass([dated(null, '2026-03-03')], at('08:00'))).toBeNull()
    expect(nextClass([dated(null, '2026-03-10')], at('08:00'))!.slot.id).toBe(9)
  })
})
