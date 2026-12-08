import { describe, expect, it } from 'vitest'
import type { TaskItem } from '../../api/types'
import { endOfManilaDay, groupToday } from './due'

const NOW = '2026-03-10T02:00:00Z' // Tue 10:00 Manila
let id = 0
const task = (dueAt: string | null): TaskItem => ({
  id: ++id, title: `t${id}`, details: null, courseCode: null, type: 'assignment', priority: 'normal',
  dueAt, completedAt: null, createdAt: NOW, updatedAt: NOW,
})

describe('groupToday', () => {
  it('puts 23:59 Manila under today (evening), not tomorrow', () => {
    const t = task('2026-03-10T15:59:00Z') // 23:59 Manila
    const g = groupToday([t], NOW)
    expect(g.evening).toEqual([t])
    expect(g.today).toEqual([])
    expect(g.week).toEqual([])
  })
  it('splits today at 18:00 Manila', () => {
    const afternoon = task('2026-03-10T09:59:00Z') // 17:59
    const six = task('2026-03-10T10:00:00Z') // 18:00
    const g = groupToday([six, afternoon], NOW)
    expect(g.today).toEqual([afternoon])
    expect(g.evening).toEqual([six])
  })
  it('sorts the other sections', () => {
    const over = task('2026-03-09T15:59:00Z')
    const tomorrow = task('2026-03-11T01:00:00Z')
    const none = task(null)
    const g = groupToday([none, tomorrow, over], NOW)
    expect(g.overdue).toEqual([over])
    expect(g.week).toEqual([tomorrow])
    expect(g.none).toEqual([none])
  })
})

describe('endOfManilaDay', () => {
  it('is 23:59 Manila (15:59 UTC) of the Manila day', () => {
    expect(endOfManilaDay(NOW, 0)).toBe('2026-03-10T15:59:00.000Z')
    expect(endOfManilaDay(NOW, 1)).toBe('2026-03-11T15:59:00.000Z')
    // 23:30 UTC on the 9th is already the 10th in Manila
    expect(endOfManilaDay('2026-03-09T23:30:00Z', 0)).toBe('2026-03-10T15:59:00.000Z')
  })
})
