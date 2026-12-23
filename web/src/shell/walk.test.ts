import { describe, expect, it } from 'vitest'
import type { ScheduleSlot, Semester } from '../api/types'
import { dur, semesterWeek, walkState } from './walk'

const semester: Semester = { startDate: '2027-01-19', endDate: '2027-06-01' }

function slot(courseCode: string, dayOfWeek: ScheduleSlot['dayOfWeek'], startTime: string, endTime: string, room: string | null, kind: ScheduleSlot['kind'] = 'lecture'): ScheduleSlot {
  return { id: 0, courseCode, dayOfWeek, startTime, endTime, room, kind, startDate: semester.startDate, endDate: semester.endDate }
}

const slots = [
  slot('MATH 10', 1, '10:00', '11:00', null),
  slot('CMSC 133', 1, '14:30', '17:30', 'ICS Lab 2', 'lab'),
  slot('ARTS 1', 2, '08:30', '10:00', 'AS 101'),
]

/** Monday 8 March 2027 at a Manila wall time. */
const mon = (time: string) => new Date(`2027-03-08T${time}:00+08:00`)

describe('walkState', () => {
  it('walks towards the next class of today', () => {
    expect(walkState(slots, semester, mon('13:10'))).toEqual({
      state: 'far', id: 'cmsc133', big: '1 h 20 m', name: 'CMSC 133 lab', sub: 'ICS Lab 2, 14:30', n: 24, at: 8, door: 'shut',
    })
  })

  it('looks four hours ahead when the class is more than two hours away', () => {
    expect(walkState(slots, semester, mon('11:30'))).toMatchObject({ big: '3 h', at: 6 })
  })

  it('opens the door from ten minutes before', () => {
    expect(walkState(slots, semester, mon('14:19'))).toMatchObject({ state: 'far', door: 'shut' })
    expect(walkState(slots, semester, mon('14:20'))).toMatchObject({ state: 'soon', door: 'open', big: '10 m', at: 21 })
  })

  it('counts down the class itself, one step per five minutes', () => {
    expect(walkState(slots, semester, mon('15:00'))).toEqual({
      state: 'in', id: 'cmsc133', big: '2 h 30 m left', name: 'CMSC 133 lab', sub: 'ICS Lab 2, until 17:30', n: 36, at: 6, door: 'open',
    })
  })

  it('leaves out a missing room', () => {
    expect(walkState(slots, semester, mon('09:00'))).toMatchObject({ name: 'MATH 10', sub: '10:00' })
  })

  it('shows the next class on a later day once today is over', () => {
    expect(walkState(slots, semester, mon('18:00'))).toEqual({
      state: 'far', id: 'arts1', big: 'Done for today', name: 'ARTS 1', sub: 'Tue 08:30, AS 101', n: 24, at: 1, door: 'shut',
    })
  })

  it('counts the days to the semester during the break, without needing classes', () => {
    expect(walkState([], semester, new Date('2026-12-21T12:00:00+08:00'))).toEqual({
      state: 'away', id: 'logo', big: '29 days', name: '2nd Semester', sub: 'starts Tue 19 Jan', n: 29, at: 0, door: 'shut',
    })
  })

  it('uses the saved name of the semester, and the fallback only without one', () => {
    const before = new Date('2026-12-21T12:00:00+08:00')
    expect(walkState([], { ...semester, name: 'Second Sem 2026' }, before)).toMatchObject({ name: 'Second Sem 2026' })
    expect(walkState([], { ...semester, name: null }, before)).toMatchObject({ name: '2nd Semester' })
  })

  it('uses the Manila day for the break', () => {
    expect(walkState([], semester, new Date('2027-01-18T15:30:00Z'))).toMatchObject({ big: '1 day', n: 1 })
    expect(walkState([], semester, new Date('2027-01-18T16:30:00Z'))).toBeNull()
  })

  it('has nothing to show without classes, or after the last one', () => {
    expect(walkState([], semester, mon('13:10'))).toBeNull()
    expect(walkState(slots, semester, new Date('2027-06-02T09:00:00+08:00'))).toBeNull()
  })
})

describe('semesterWeek', () => {
  it('counts Monday-based weeks from the week the semester starts in', () => {
    expect(semesterWeek(semester, mon('09:00'))).toEqual({ week: 8, total: 20 })
  })

  it('is empty outside the semester or without both dates', () => {
    expect(semesterWeek(semester, new Date('2026-12-22T09:00:00+08:00'))).toBeNull()
    expect(semesterWeek(semester, new Date('2027-07-01T09:00:00+08:00'))).toBeNull()
    expect(semesterWeek({ startDate: '2027-01-19', endDate: null }, mon('09:00'))).toBeNull()
    expect(semesterWeek(undefined, mon('09:00'))).toBeNull()
  })
})

describe('dur', () => {
  it('writes minutes the way the prototype does', () => {
    expect([dur(45), dur(60), dur(80)]).toEqual(['45 m', '1 h', '1 h 20 m'])
  })
})
