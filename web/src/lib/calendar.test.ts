import { describe, expect, it } from 'vitest'
import type { ScheduleSlot, TaskItem } from '../api/types'
import {
  addDays,
  addMonths,
  minutesToDueAt,
  minutesToPercent,
  minutesToTime,
  monthMatrix,
  packColumns,
  slotOptions,
  slotsForDate,
  snapMinutes,
  stackMarkers,
  taskInputWithDue,
  tasksByDay,
  weekRange,
  workloadFor,
  workloadForDay,
  yToMinutes,
} from './calendar'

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

describe('stackMarkers (task lane)', () => {
  it('keeps well separated markers where they are', () => {
    expect(stackMarkers([480, 600], 20)).toEqual([480, 600])
  })
  it('pushes crowded markers down so they never cover each other, in input order', () => {
    expect(stackMarkers([600, 600, 610], 20)).toEqual([600, 620, 640])
    expect(stackMarkers([610, 600], 20)).toEqual([620, 600])
  })
})

describe('time grid conversions', () => {
  it('snaps to 15 minutes', () => {
    expect(snapMinutes(847)).toBe(840)
    expect(snapMinutes(848)).toBe(855)
    expect(snapMinutes(862.4)).toBe(855)
  })

  it('maps a pointer y to snapped minutes inside 7:00 to 21:00', () => {
    const height = 784 // 14 h at 56 px per hour
    expect(yToMinutes(0, height)).toBe(420)
    expect(yToMinutes(392, height)).toBe(840) // middle = 14:00
    expect(yToMinutes(392 + 4, height)).toBe(840)
    expect(yToMinutes(392 + 8, height)).toBe(855)
    expect(yToMinutes(-50, height)).toBe(420)
    expect(yToMinutes(5000, height)).toBe(21 * 60 - 15) // last slot still ends by 21:00
    expect(yToMinutes(10, 0)).toBe(420)
  })

  it('maps minutes to a clamped percentage and back to a time', () => {
    expect(minutesToPercent(420)).toBe(0)
    expect(minutesToPercent(840)).toBe(50)
    expect(minutesToPercent(0)).toBe(0)
    expect(minutesToPercent(24 * 60)).toBe(100)
    expect(minutesToTime(425 + 10)).toBe('07:15')
    expect(minutesToTime(840)).toBe('14:00')
  })

  it('lists the 15-minute slots from 07:00 to 20:45', () => {
    const slots = slotOptions()
    expect(slots).toHaveLength(56)
    expect(slots[0]).toBe(420)
    expect(slots.at(-1)).toBe(1245)
  })
})

describe('Manila to UTC for a drop', () => {
  it('Thursday 14:00 Manila is 06:00Z', () => {
    expect(minutesToDueAt('2026-12-10', 14 * 60)).toBe('2026-12-10T06:00:00.000Z')
  })
  it('early morning Manila lands on the previous UTC day', () => {
    expect(minutesToDueAt('2026-12-10', 7 * 60 + 15)).toBe('2026-12-09T23:15:00.000Z')
  })
})

describe('taskInputWithDue', () => {
  it('copies every editable field and replaces only dueAt', () => {
    const t = task({ id: 4, title: 'Read ch. 3', details: 'pp 40-60', courseCode: 'CMSC 141', type: 'reading', priority: 'high', completedAt: 'x' })
    expect(taskInputWithDue(t, '2026-12-10T06:00:00.000Z')).toEqual({
      title: 'Read ch. 3', details: 'pp 40-60', courseCode: 'CMSC 141', type: 'reading', priority: 'high', dueAt: '2026-12-10T06:00:00.000Z',
    })
  })
})
