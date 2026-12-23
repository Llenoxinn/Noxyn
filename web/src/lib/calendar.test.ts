import { describe, expect, it } from 'vitest'
import type { ScheduleSlot, TaskItem } from '../api/types'
import {
  addDays,
  addMonths,
  minutesToTime,
  packColumns,
  slotsForDate,
  tasksByDay,
  weekRange,
  workloadForDay,
} from './calendar'

const slot = (over: Partial<ScheduleSlot>): ScheduleSlot => ({
  id: 1, courseCode: 'CMSC 141', dayOfWeek: 2, startTime: '10:00', endTime: '11:30', room: null, kind: 'lecture', ...over,
})
const task = (over: Partial<TaskItem>): TaskItem => ({
  id: 1, title: 't', details: null, courseCode: null, type: 'other', priority: 'normal',
  dueAt: null, completedAt: null, createdAt: '', updatedAt: '', ...over,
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
  it('leaves out a class outside its first and last date', () => {
    const slots = [slot({ id: 1, endDate: '2026-12-01' }), slot({ id: 2, startDate: '2026-12-15' }), slot({ id: 3, startDate: '2026-12-01', endDate: '2026-12-08' })]
    expect(slotsForDate(slots, '2026-12-08').map((s) => s.id)).toEqual([3])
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
    // 2026-12-08 is a Tuesday; each open task scores 2 and each class hour 1
    const day = (open: number, classEnd?: string) =>
      workloadForDay(
        '2026-12-08',
        tasksByDay(Array.from({ length: open }, (_, id) => task({ id, dueAt: '2026-12-08T02:00:00Z' }))),
        classEnd ? [slot({ startTime: '10:00', endTime: classEnd })] : [],
      )
    expect(day(0)).toMatchObject({ level: 'free', bars: 0, summary: 'Nothing scheduled' })
    expect(day(1)).toMatchObject({ level: 'light', label: 'Light', summary: '1 task' })
    expect(day(1, '13:00')).toMatchObject({ level: 'moderate', summary: '1 task · 3 h class' })
    expect(day(2)).toMatchObject({ level: 'moderate', summary: '2 tasks' })
    expect(day(3, '11:30')).toMatchObject({ level: 'heavy', bars: 3 })
  })
  it('ignores done tasks and counts class time', () => {
    const map = tasksByDay([task({ dueAt: '2026-12-08T02:00:00Z' }), task({ id: 2, dueAt: '2026-12-08T03:00:00Z', completedAt: 'x' })])
    const w = workloadForDay('2026-12-08', map, [slot({})])
    expect(w.openTasks).toBe(1)
    expect(w.classHours).toBe(1.5)
  })
})

describe('packColumns (overlapping class blocks)', () => {
  it('gives a lone block the full width', () => {
    expect(packColumns([{ start: 600, end: 690 }])).toEqual([{ col: 0, cols: 1 }])
  })

  it('puts two overlapping blocks side by side', () => {
    expect(packColumns([{ start: 600, end: 690 }, { start: 630, end: 720 }])).toEqual([
      { col: 0, cols: 2 },
      { col: 1, cols: 2 },
    ])
  })

  it('does not treat back-to-back blocks as overlapping', () => {
    expect(packColumns([{ start: 600, end: 660 }, { start: 660, end: 720 }])).toEqual([
      { col: 0, cols: 1 },
      { col: 0, cols: 1 },
    ])
  })

  it('reuses a free column inside one cluster and keeps input order', () => {
    // A 600-720 overlaps B 630-660 and C 670-700; B and C do not overlap each other
    const out = packColumns([{ start: 670, end: 700 }, { start: 600, end: 720 }, { start: 630, end: 660 }])
    expect(out[1]).toEqual({ col: 0, cols: 2 })
    expect(out[2]).toEqual({ col: 1, cols: 2 })
    expect(out[0]).toEqual({ col: 1, cols: 2 })
  })

  it('sizes separate clusters independently', () => {
    const out = packColumns([
      { start: 420, end: 480 }, { start: 450, end: 510 }, { start: 450, end: 500 },
      { start: 780, end: 840 },
    ])
    expect(out.slice(0, 3).map((p) => p.cols)).toEqual([3, 3, 3])
    expect(new Set(out.slice(0, 3).map((p) => p.col)).size).toBe(3)
    expect(out[3]).toEqual({ col: 0, cols: 1 })
  })
})

describe('minutesToTime', () => {
  it('writes minutes after midnight as HH:mm', () => {
    expect(minutesToTime(435)).toBe('07:15')
    expect(minutesToTime(840)).toBe('14:00')
  })
})
