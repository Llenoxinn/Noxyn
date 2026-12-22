import { describe, expect, it } from 'vitest'
import { emptySlotForm, formToInput, mapApiErrors, validateSlot } from './scheduleForm'

const ok = { ...emptySlotForm, courseCode: 'CMSC 141' }

describe('validateSlot', () => {
  it('accepts a valid slot', () => {
    expect(validateSlot(ok)).toEqual({})
  })
  it('requires a course', () => {
    expect(validateSlot(emptySlotForm).courseCode).toBeTruthy()
  })
  it('rejects bad HH:mm', () => {
    expect(validateSlot({ ...ok, startTime: '8:00' }).startTime).toBeTruthy()
    expect(validateSlot({ ...ok, endTime: '25:00' }).endTime).toBeTruthy()
    expect(validateSlot({ ...ok, startTime: '' }).startTime).toBeTruthy()
  })
  it('requires the last class on or after the first', () => {
    expect(validateSlot({ ...ok, startDate: '2026-03-10', endDate: '2026-03-03' }).endDate).toMatch(/on or after/)
    expect(validateSlot({ ...ok, startDate: '2026-03-10', endDate: '2026-03-10' })).toEqual({})
    expect(validateSlot({ ...ok, startDate: '', endDate: '2026-03-03' })).toEqual({})
  })
  it('requires end after start', () => {
    expect(validateSlot({ ...ok, startTime: '10:00', endTime: '10:00' }).endTime).toMatch(/after/)
    expect(validateSlot({ ...ok, startTime: '10:00', endTime: '09:00' }).endTime).toMatch(/after/)
  })
})

describe('mapping', () => {
  it('builds the API input with a numeric day and null room', () => {
    expect(formToInput({ ...ok, dayOfWeek: '3', room: '  ' })).toEqual({
      courseCode: 'CMSC 141', dayOfWeek: 3, startTime: '08:00', endTime: '09:30', room: null, kind: 'lecture', startDate: null, endDate: null,
    })
    expect(formToInput({ ...ok, startDate: '2026-02-02', endDate: '2026-04-27' })).toMatchObject({ startDate: '2026-02-02', endDate: '2026-04-27' })
  })
  it('maps ASP.NET field names to form fields', () => {
    expect(mapApiErrors({ EndTime: 'bad end', '$.startTime': 'bad start', Other: 'x', endDate: 'bad date' })).toEqual({
      endTime: 'bad end', startTime: 'bad start', form: 'x', endDate: 'bad date',
    })
  })
})
