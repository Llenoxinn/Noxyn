import { describe, expect, it } from 'vitest'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import {
  DEFAULT_MINUTES, blocksOf, clash, dropStart, freeSlot, inboxOf, lengthLabel, monthDays, planFields,
  resizedLength, weekLabel, weekOf,
} from './plan'

// 2027-03-08 is a Monday. 13:10 Manila is 05:10Z.
const NOW = new Date('2027-03-08T05:10:00Z')
const slot = (over: Partial<ScheduleSlot>): ScheduleSlot => ({
  id: 1, courseCode: 'CMSC 133', dayOfWeek: 1, startTime: '14:30', endTime: '17:30', room: null, kind: 'lab', ...over,
})
const task = (over: Partial<TaskItem>): TaskItem => ({
  id: 1, title: 'ER diagram', details: null, courseCode: 'CMSC 127', type: 'project', priority: 'normal',
  dueAt: null, completedAt: null, createdAt: '2027-03-01T00:00:00Z', updatedAt: '2027-03-01T00:00:00Z', ...over,
})
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+08:00`).toISOString()
const min = (h: number, m = 0) => h * 60 + m

describe('blocksOf', () => {
  it('reads a planned block on its Manila day, not its UTC day', () => {
    // 16:30Z on the 8th is 00:30 on the 9th in Manila
    const [b] = blocksOf([task({ plannedStartAt: '2027-03-08T16:30:00Z', estimateMinutes: 45 })])
    expect(b).toMatchObject({ day: '2027-03-09', start: 30, end: 75 })
  })
  it('gives a block without an estimate the default hour', () => {
    const [b] = blocksOf([task({ plannedStartAt: at('2027-03-08', '10:00') })])
    expect(b.end - b.start).toBe(DEFAULT_MINUTES)
    expect(DEFAULT_MINUTES).toBe(60)
  })
  it('leaves out unplanned and finished tasks', () => {
    expect(blocksOf([task({}), task({ plannedStartAt: at('2027-03-08', '10:00'), completedAt: at('2027-03-08', '11:00') })])).toEqual([])
  })
})

describe('finished tasks', () => {
  it('never take time: no block, so no clash', () => {
    const done = blocksOf([task({ plannedStartAt: at('2027-03-08', '13:30'), estimateMinutes: 60, completedAt: at('2027-03-08', '13:00') })])
    expect(freeSlot(60, NOW, [], done)).toEqual({ day: '2027-03-08', start: min(13, 30) })
  })
})

describe('clash', () => {
  const blocks = blocksOf([task({ id: 7, title: 'Lab 5 prep', plannedStartAt: at('2027-03-09', '19:30'), estimateMinutes: 90 })])
  it('names the class that already has the hour', () => {
    expect(clash('2027-03-08', min(15), min(16), [slot({})], [])).toBe('CMSC 133')
  })
  it('lets blocks touch at both ends', () => {
    expect(clash('2027-03-08', min(13, 30), min(14, 30), [slot({})], [])).toBeNull()
    expect(clash('2027-03-08', min(17, 30), min(18), [slot({})], [])).toBeNull()
  })
  it('ignores a class outside its own first and last date', () => {
    expect(clash('2027-03-08', min(15), min(16), [slot({ endDate: '2027-03-07' })], [])).toBeNull()
    expect(clash('2027-03-08', min(15), min(16), [slot({ startDate: '2027-03-09' })], [])).toBeNull()
    expect(clash('2027-03-08', min(15), min(16), [slot({ startDate: '2027-03-08', endDate: '2027-03-08' })], [])).toBe('CMSC 133')
  })
  it('names another planned block, but never the one being moved', () => {
    expect(clash('2027-03-09', min(20), min(21), [], blocks)).toBe('Lab 5 prep')
    expect(clash('2027-03-09', min(20), min(21), [], blocks, 7)).toBeNull()
    expect(clash('2027-03-08', min(20), min(21), [], blocks)).toBeNull()
  })
})

describe('freeSlot', () => {
  it('starts today at the next half hour', () => {
    expect(freeSlot(60, NOW, [], [])).toEqual({ day: '2027-03-08', start: min(13, 30) })
  })
  it('jumps past a class', () => {
    expect(freeSlot(120, NOW, [slot({})], [])).toEqual({ day: '2027-03-08', start: min(17, 30) })
  })
  it('jumps past a planned block', () => {
    const blocks = blocksOf([task({ plannedStartAt: at('2027-03-08', '13:00'), estimateMinutes: 90 })])
    expect(freeSlot(60, NOW, [], blocks)).toEqual({ day: '2027-03-08', start: min(14, 30) })
  })
  it('allows a slot that ends exactly at 21:00 and none that ends later', () => {
    const late = new Date(at('2027-03-08', '20:00'))
    expect(freeSlot(60, late, [], [])).toEqual({ day: '2027-03-08', start: min(20) })
    expect(freeSlot(90, late, [], [])).toEqual({ day: '2027-03-09', start: min(8) })
  })
  it('never starts before the grid does', () => {
    expect(freeSlot(60, new Date(at('2027-03-08', '03:10')), [], [])).toEqual({ day: '2027-03-08', start: min(7) })
  })
  it('takes "today" from Manila: 16:30Z is already the next day', () => {
    expect(freeSlot(60, new Date('2027-03-08T16:30:00Z'), [], [])).toEqual({ day: '2027-03-09', start: min(7) })
  })
  it('returns null when seven days hold no gap', () => {
    const full = [0, 1, 2, 3, 4, 5, 6].map((d) => slot({ id: d, dayOfWeek: d as 0, startTime: '07:00', endTime: '21:00' }))
    expect(freeSlot(30, NOW, full, [])).toBeNull()
    expect(freeSlot(600, new Date(at('2027-03-08', '12:00')), [slot({ startTime: '12:00', endTime: '13:00', dayOfWeek: 1 })], [])).toEqual({ day: '2027-03-09', start: min(8) })
    expect(freeSlot(14 * 60, NOW, [], [])).toBeNull()
  })
})

describe('freeSlot and the due time', () => {
  // NOW is Monday 13:10, so the first candidate is 13:30.
  const due = (day: string, hhmm: string) => at(day, hhmm)
  it('refuses a gap that the due time falls in the middle of', () => {
    expect(freeSlot(60, NOW, [], [], undefined, due('2027-03-08', '14:00'))).toBeNull()
  })
  it('allows a gap that ends exactly at the due time', () => {
    expect(freeSlot(60, NOW, [], [], undefined, due('2027-03-08', '14:30'))).toEqual({ day: '2027-03-08', start: min(13, 30) })
  })
  it('takes a later day when that still ends in time, and no later', () => {
    expect(freeSlot(120, NOW, [slot({ startTime: '13:00', endTime: '21:00' })], [], undefined, due('2027-03-09', '10:00'))).toEqual({ day: '2027-03-09', start: min(8) })
    expect(freeSlot(120, NOW, [slot({ startTime: '13:00', endTime: '21:00' })], [], undefined, due('2027-03-09', '09:59'))).toBeNull()
  })
  it('reads the due time in Manila: 16:30Z on the 8th is 00:30 on the 9th', () => {
    const full = [slot({ startTime: '07:00', endTime: '21:00' })]
    expect(freeSlot(60, NOW, full, [], undefined, '2027-03-08T16:30:00Z')).toBeNull()
  })
  it('gives a late task, or one without a due time, the next free gap', () => {
    const next = { day: '2027-03-08', start: min(13, 30) }
    expect(freeSlot(60, NOW, [], [], undefined, due('2027-03-08', '13:10'))).toEqual(next)
    expect(freeSlot(60, NOW, [], [], undefined, due('2027-03-01', '10:00'))).toEqual(next)
    expect(freeSlot(60, NOW, [], [], undefined, null)).toEqual(next)
  })
})

describe('inboxOf', () => {
  it('holds open tasks without a planned start, dated ones first by due time', () => {
    const list = [
      task({ id: 1, title: 'undated' }),
      task({ id: 2, title: 'due later', dueAt: at('2027-03-20', '10:00') }),
      task({ id: 3, title: 'overdue', dueAt: at('2027-03-01', '10:00') }),
      task({ id: 4, title: 'planned', plannedStartAt: at('2027-03-09', '10:00') }),
      task({ id: 5, title: 'done', completedAt: at('2027-03-08', '10:00') }),
    ]
    expect(inboxOf(list).map((t) => t.title)).toEqual(['overdue', 'due later', 'undated'])
  })
  it('shows only the next open occurrence of a weekly series', () => {
    const list = [
      task({ id: 2, seriesId: 'a', dueAt: at('2027-03-20', '10:00') }),
      task({ id: 1, seriesId: 'a', dueAt: at('2027-03-13', '10:00') }),
    ]
    expect(inboxOf(list).map((t) => t.id)).toEqual([1])
  })
})

describe('saving a block', () => {
  it('stores the Manila time as UTC and never touches the due time', () => {
    expect(planFields({ day: '2027-03-09', start: min(0, 30) }, 90)).toEqual({ plannedStartAt: '2027-03-08T16:30:00.000Z', estimateMinutes: 90 })
  })
  it('snaps a drop to half hours and keeps it inside 07:00 to 22:00', () => {
    // 46 px an hour; the pointer holds the block by its middle
    expect(dropStart(4.5 * 46, 60)).toBe(min(11))
    expect(dropStart(4.8 * 46, 60)).toBe(min(11, 30))
    expect(dropStart(-50, 60)).toBe(min(7))
    expect(dropStart(9999, 120)).toBe(min(20))
  })
  it('resizes in half hours, between 30 minutes and 10 hours, ending by 22:00', () => {
    expect(resizedLength(min(9), min(10, 40))).toBe(90)
    expect(resizedLength(min(9), min(9))).toBe(30)
    expect(resizedLength(min(7), min(22))).toBe(600)
    expect(resizedLength(min(21), min(23))).toBe(60)
  })
  it('never shortens a block that already ends after 22:00 when its end is pushed later', () => {
    // 21:00 to 23:00, made elsewhere
    expect(resizedLength(min(21), min(23, 30), 120)).toBe(120)
    expect(resizedLength(min(21), min(23), 120)).toBe(120)
    // pulling the end earlier still shortens
    expect(resizedLength(min(21), min(22, 30) - 60, 120)).toBe(30)
    // and a block inside the grid still ends by 22:00
    expect(resizedLength(min(20), min(23), 90)).toBe(120)
  })
})

describe('words', () => {
  it('writes lengths as the prototype does', () => {
    expect([30, 60, 90, 120].map(lengthLabel)).toEqual(['30 min', '1 h', '1.5 h', '2 h'])
  })
  it('names a week, with the first month only when it differs', () => {
    expect(weekLabel('2027-03-08')).toBe('8 to 14 Mar')
    expect(weekLabel('2027-03-29')).toBe('29 Mar to 4 Apr')
  })
  it('starts weeks on Monday', () => {
    expect(weekOf('2027-03-14')[0]).toBe('2027-03-08')
    expect(weekOf('2027-03-08')[6]).toBe('2027-03-14')
  })
  it('lists the days of a month', () => {
    expect(monthDays('2027-02-10')).toHaveLength(28)
    expect(monthDays('2027-03-08')[30]).toBe('2027-03-31')
  })
})
