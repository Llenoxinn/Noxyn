import { describe, expect, it } from 'vitest'
import {
  dueGroupKey,
  formatManila,
  fromManilaInputValue,
  groupTasksByDue,
  manilaDateKey,
  startOfManilaDay,
  toManila,
  toManilaInputValue,
} from './dates'

// 2026-03-10 10:00 in Manila
const NOW = '2026-03-10T02:00:00Z'

describe('Manila helpers', () => {
  it('toManila reads UTC+8 wall-clock fields', () => {
    const wall = toManila('2026-03-10T15:59:00Z')
    expect([wall.getDate(), wall.getHours(), wall.getMinutes()]).toEqual([10, 23, 59])
  })

  it('startOfManilaDay returns 00:00 Manila as a UTC instant', () => {
    expect(startOfManilaDay('2026-03-10T15:59:00Z').toISOString()).toBe('2026-03-09T16:00:00.000Z')
    // 16:00Z is already the next Manila day
    expect(startOfManilaDay('2026-03-10T16:00:00Z').toISOString()).toBe('2026-03-10T16:00:00.000Z')
  })

  it('manilaDateKey uses the Manila calendar day', () => {
    expect(manilaDateKey('2026-03-10T15:59:00Z')).toBe('2026-03-10')
    expect(manilaDateKey('2026-03-10T16:00:00Z')).toBe('2026-03-11')
  })

  it('formatManila formats in Manila time', () => {
    expect(formatManila('2026-03-10T15:59:00Z', 'd MMM, HH:mm')).toBe('10 Mar, 23:59')
  })

  it('round-trips datetime-local values', () => {
    expect(fromManilaInputValue('2026-03-10T23:59')).toBe('2026-03-10T15:59:00.000Z')
    expect(toManilaInputValue('2026-03-10T15:59:00Z')).toBe('2026-03-10T23:59')
  })
})

describe('groupTasksByDue', () => {
  it('puts a 23:59 Manila deadline (15:59 UTC) under Today on that Manila date', () => {
    expect(dueGroupKey('2026-03-10T15:59:00Z', NOW)).toBe('today')
  })

  it('moves to This week at 00:00 Manila the next day', () => {
    expect(dueGroupKey('2026-03-10T16:00:00Z', NOW)).toBe('week')
  })

  it('treats that same deadline as overdue once Manila midnight has passed', () => {
    // 2026-03-11 01:00 Manila
    expect(dueGroupKey('2026-03-10T15:59:00Z', '2026-03-10T17:00:00Z')).toBe('overdue')
  })

  it('a UTC-evening time can already be tomorrow in Manila', () => {
    // 18:00Z on the 10th is 02:00 on the 11th in Manila
    expect(dueGroupKey('2026-03-10T18:00:00Z', NOW)).toBe('week')
  })

  it('buckets everything and keeps the group order', () => {
    const tasks = [
      { id: 1, dueAt: null },
      { id: 2, dueAt: '2026-03-09T10:00:00Z' }, // overdue
      { id: 3, dueAt: '2026-03-10T15:59:00Z' }, // today
      { id: 4, dueAt: '2026-03-17T15:59:00Z' }, // day +7 Manila: still this week
      { id: 5, dueAt: '2026-03-17T16:00:00Z' }, // day +8: later
      { id: 6, dueAt: '2026-03-10T03:00:00Z' }, // today, earlier
    ]
    const groups = groupTasksByDue(tasks, NOW)
    expect(groups.map((g) => g.label)).toEqual(['Overdue', 'Today', 'This week', 'Later', 'No date'])
    expect(groups.map((g) => g.tasks.map((t) => t.id))).toEqual([[2], [6, 3], [4], [5], [1]])
  })

  it('returns all five groups even when empty', () => {
    expect(groupTasksByDue([], NOW)).toHaveLength(5)
  })
})
