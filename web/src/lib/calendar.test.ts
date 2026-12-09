import { describe, expect, it } from 'vitest'
import type { ScheduleSlot, TaskItem } from '../api/types'
import { addDays, addMonths, monthMatrix, slotsForDate, tasksByDay, weekRange, workloadFor, workloadForDay } from './calendar'

const slot = (over: Partial<ScheduleSlot>): ScheduleSlot => ({
  id: 1, courseCode: 'CMSC 141', dayOfWeek: 2, startTime: '10:00', endTime: '11:30', room: null, kind: 'lecture', ...over,
})
const task = (over: Partial<TaskItem>): TaskItem => ({
  id: 1, title: 't', details: null, courseCode: null, type: 'other', priority: 'normal',
  dueAt: null, completedAt: null, createdAt: '', updatedAt: '', ...over,
})

describe('month matrix', () => {
  it('builds December 2026 Sunday-first in 5 weeks', () => {
    const m = monthMatrix('2026-12-15')
    expect(m).toHaveLength(5)
    expect(m[0][0]).toBe('2026-11-29')
    expect(m[0][2]).toBe('2026-12-01')
    expect(m[4][6]).toBe('2027-01-02')
    expect(m.every((w) => w.length === 7)).toBe(true)
  })
  it('uses 6 rows when needed (Aug 2026)', () => {
    expect(monthMatrix('2026-08-10')).toHaveLength(6)
  })
})

describe('ranges', () => {
  it('week range is Sunday to Saturday', () => {
    const w = weekRange('2026-12-08')
    expect(w[0]).toBe('2026-12-06')
    expect(w[6]).toBe('2026-12-12')
  })
  it('adds days and months across boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2026-12-08', 1)).toBe('2027-01-08')
  })
})

describe('slots and tasks per day', () => {
  it('finds recurring slots by weekday, sorted', () => {
    const slots = [slot({ id: 1, startTime: '13:00', endTime: '14:00' }), slot({ id: 2 }), slot({ id: 3, dayOfWeek: 3 })]
    // 2026-12-08 is a Tuesday
    expect(slotsForDate(slots, '2026-12-08').map((s) => s.id)).toEqual([2, 1])
  })
  it('keys tasks by Manila day: 23:59 stays, 00:00 moves on', () => {
    const map = tasksByDay([
      task({ id: 1, dueAt: '2026-12-08T15:59:00Z' }),
      task({ id: 2, dueAt: '2026-12-08T16:00:00Z' }),
      task({ id: 3, dueAt: null }),
    ])
    expect(map.get('2026-12-08')?.map((t) => t.id)).toEqual([1])
    expect(map.get('2026-12-09')?.map((t) => t.id)).toEqual([2])
    expect(map.size).toBe(2)
  })
})

describe('workload', () => {
  it('labels levels with counts', () => {
    expect(workloadFor(0, 0)).toMatchObject({ level: 'free', bars: 0, summary: 'Nothing scheduled' })
    expect(workloadFor(1, 0)).toMatchObject({ level: 'light', label: 'Light', summary: '1 task' })
    expect(workloadFor(1, 180)).toMatchObject({ level: 'moderate', summary: '1 task · 3 h class' })
    expect(workloadFor(3, 90)).toMatchObject({ level: 'heavy', bars: 3 })
  })
  it('ignores done tasks and counts class time', () => {
    const map = tasksByDay([task({ dueAt: '2026-12-08T02:00:00Z' }), task({ id: 2, dueAt: '2026-12-08T03:00:00Z', completedAt: 'x' })])
    const w = workloadForDay('2026-12-08', map, [slot({})])
    expect(w.openTasks).toBe(1)
    expect(w.classHours).toBe(1.5)
  })
})
