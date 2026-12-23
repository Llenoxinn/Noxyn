import { describe, expect, it } from 'vitest'
import type { ScheduleSlot } from '../../api/types'
import { ageWords, backupLine, classHours, classRange, meetings, semesterSpan } from './format'

const now = new Date('2027-03-08T13:10:00+08:00')
const slot = (id: number, dayOfWeek: ScheduleSlot['dayOfWeek'], startTime: string, endTime: string, startDate: string | null = null, endDate: string | null = null): ScheduleSlot => ({
  id, courseCode: 'CMSC 141', dayOfWeek, startTime, endTime, room: null, kind: 'lecture', startDate, endDate,
})

describe('backupLine', () => {
  it('uses the Manila day', () => {
    expect(backupLine('2027-03-08T00:00:00Z', now)).toBe('Backed up today at 08:00')
    // 17:00 UTC on the 6th is already the 7th in Manila.
    expect(backupLine('2027-03-06T17:00:00Z', now)).toBe('Backed up yesterday at 01:00')
    expect(backupLine('2027-03-01T00:00:00Z', now)).toBe('Backed up Mon 1 Mar at 08:00')
  })
})

describe('ageWords', () => {
  it('counts Manila days', () => {
    expect(ageWords(Date.parse('2027-03-08T01:00:00Z'), now)).toBe('today')
    expect(ageWords(Date.parse('2027-03-07T00:00:00Z'), now)).toBe('one day old')
    expect(ageWords(Date.parse('2027-03-01T00:00:00Z'), now)).toBe('7 days old')
  })
})

describe('semesterSpan', () => {
  const semester = { startDate: '2027-01-19', endDate: '2027-06-01' }
  it('knows the length and the week', () => {
    expect(semesterSpan(semester, now)).toEqual({ total: 20, week: 8 })
  })
  it('is week 0 before it starts and past the end after it', () => {
    expect(semesterSpan(semester, new Date('2026-12-22T09:00:00+08:00'))).toEqual({ total: 20, week: 0 })
    expect(semesterSpan(semester, new Date('2027-07-01T09:00:00+08:00'))).toEqual({ total: 20, week: 21 })
  })
  it('is nothing without both dates in order', () => {
    expect(semesterSpan({ startDate: '2027-01-19', endDate: null }, now)).toBeNull()
    expect(semesterSpan({ startDate: '2027-06-01', endDate: '2027-01-19' }, now)).toBeNull()
  })
})

describe('schedule words', () => {
  it('groups days that meet at the same time, Monday first', () => {
    const groups = meetings([slot(1, 3, '10:00', '11:00'), slot(2, 1, '10:00', '11:00'), slot(3, 0, '08:00', '09:00')])
    expect(groups.map((g) => [g.time, g.slots.map((s) => s.id)])).toEqual([['10:00 to 11:00', [2, 1]], ['08:00 to 09:00', [3]]])
  })

  it('says which dates a class runs', () => {
    const semester = { startDate: '2027-01-19', endDate: '2027-06-01' }
    expect(classRange([slot(1, 1, '10:00', '11:00')], semester)).toBeNull()
    expect(classRange([slot(1, 1, '10:00', '11:00', '2027-01-19', '2027-06-01')], semester)).toBeNull()
    expect(classRange([slot(1, 1, '10:00', '11:00', '2027-01-25')], semester)).toBe('from 25 Jan')
    expect(classRange([slot(1, 6, '10:00', '11:00', '2027-01-23', '2027-05-15')], semester)).toBe('23 Jan to 15 May')
    expect(classRange([slot(1, 1, '10:00', '11:00', null, '2027-05-15')], semester)).toBe('until 15 May')
  })

  it('adds up the hours of a week', () => {
    expect(classHours([slot(1, 1, '10:00', '11:30'), slot(2, 2, '14:00', '17:00')])).toBe('4 h 30 m')
  })
})
