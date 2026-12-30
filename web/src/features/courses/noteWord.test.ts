import { expect, it } from 'vitest'
import { classTimes, noteWhen } from './courseWords'

const NOW = new Date('2027-03-08T05:10:00Z') // Mon 8 Mar 2027, 13:10 Manila

it('noteWhen says how long ago, on Manila days', () => {
  expect(noteWhen('2027-03-08T05:00:00Z', NOW)).toBe('10 min ago')
  expect(noteWhen('2027-03-08T03:10:00Z', NOW)).toBe('2 h ago')
  expect(noteWhen('2027-03-07T15:00:00Z', NOW)).toBe('yesterday')
  expect(noteWhen('2027-03-06T02:00:00Z', NOW)).toBe('Sat')
  expect(noteWhen('2027-03-01T02:00:00Z', NOW)).toBe('1 Mar')
})

it('classTimes lists the week from Monday', () => {
  const slot = (dayOfWeek: number, startTime: string) => ({ dayOfWeek: dayOfWeek as 0, startTime })
  expect(classTimes([slot(0, '08:00'), slot(5, '15:00'), slot(2, '15:00'), slot(2, '08:30')])).toBe('Tue 08:30, Tue 15:00, Fri 15:00, Sun 08:00')
})
