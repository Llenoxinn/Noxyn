import { expect, it } from 'vitest'
import { bubbles, countdown, gapDays, wait } from './examWords'

const exam = '2026-03-06T02:00:00Z' // 10:00 in Manila on 6 March

it('counts Manila calendar days, then hours and minutes on the day itself', () => {
  expect(countdown(exam, new Date('2026-03-04T15:59:00Z'))).toEqual({ big: 2, words: 'days left', exact: '1 day and 10 h 1 m' }) // 23:59 on the 4th
  expect(countdown(exam, new Date('2026-03-04T16:00:00Z'))).toEqual({ big: 1, words: 'day left', exact: '1 day and 10 h' }) // midnight, now the 5th
  expect(countdown(exam, new Date('2026-03-05T23:30:00Z'))).toEqual({ big: 2, words: 'hours left', exact: '2 h 30 m' })
  expect(countdown(exam, new Date('2026-03-06T01:00:00Z'))).toEqual({ big: 1, words: 'hour left', exact: '1 h' })
  expect(countdown(exam, new Date('2026-03-06T01:18:30Z'))).toEqual({ big: 42, words: 'minutes left', exact: '' })
  expect(countdown(exam, new Date(exam))).toBeNull()
})

it('is short on the chips', () => {
  const now = new Date('2026-03-04T02:00:00Z')
  expect(wait(exam, now)).toBe('2 days')
  expect(wait('2026-03-05T02:00:00Z', now)).toBe('1 day')
  expect(wait('2026-03-04T09:00:00Z', now)).toBe('today')
  expect(wait('2026-03-01T02:00:00Z', now)).toBe('past')
  expect(wait(null, now)).toBe('no date')
})

it('fills a bubble for each card you know, and keeps a big note short', () => {
  expect(bubbles(6, 4)).toEqual({ total: 6, known: 2 })
  expect(bubbles(0, 0)).toEqual({ total: 0, known: 0 })
  expect(bubbles(80, 40)).toEqual({ total: 24, known: 12 })
  expect(bubbles(80, 1)).toEqual({ total: 24, known: 23 }) // one due card still shows
  expect(bubbles(80, 79)).toEqual({ total: 24, known: 1 })
})

it('groups the suggestions by day and ends with the exam', () => {
  const blocks = [
    { startAt: '2026-03-04T11:30:00Z', minutes: 50 },
    { startAt: '2026-03-05T02:30:00Z', minutes: 50 },
    { startAt: '2026-03-05T11:00:00Z', minutes: 50 },
  ]
  expect(gapDays(blocks, exam)).toEqual([
    { date: '2026-03-04', times: ['19:30'], exam: null },
    { date: '2026-03-05', times: ['10:30', '19:00'], exam: null },
    { date: '2026-03-06', times: [], exam: '10:00' },
  ])
})
