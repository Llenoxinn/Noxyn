import { afterEach, describe, expect, it } from 'vitest'
import { acknowledge, confirmWarnings, heatmapWeeks, readAcknowledged, validateCheckIn, writeupSearchUrl } from './dojoLib'

describe('validateCheckIn', () => {
  const base = { learned: '', stuck: '', minutes: '' }

  it('needs a reflection and minutes for solved', () => {
    expect(validateCheckIn({ ...base, status: 'solved' })).toEqual({
      learned: 'Write one line on what you learned.',
      minutes: 'Minutes must be a whole number from 1 to 600.',
    })
    expect(validateCheckIn({ status: 'solved', learned: 'IDOR', stuck: '', minutes: '20' })).toEqual({})
  })

  it('also needs where you got stuck for attempted', () => {
    expect(validateCheckIn({ status: 'attempted', learned: 'x', stuck: ' ', minutes: '5' })).toEqual({ stuck: 'Write where you got stuck.' })
  })

  it('lets a skip through with nothing else', () => {
    expect(validateCheckIn({ ...base, status: 'skipped' })).toEqual({})
  })

  it('caps the reflection at 280 characters and rejects odd minutes', () => {
    const errors = validateCheckIn({ status: 'solved', learned: 'a'.repeat(281), stuck: '', minutes: '2.5' })
    expect(errors.learned).toMatch(/280/)
    expect(errors.minutes).toBeDefined()
    expect(validateCheckIn({ status: 'solved', learned: 'a'.repeat(280), stuck: '', minutes: '600' })).toEqual({})
    expect(validateCheckIn({ status: 'solved', learned: 'a', stuck: '', minutes: '601' }).minutes).toBeDefined()
  })
})

describe('warnings', () => {
  afterEach(() => localStorage.clear())

  it('asks before opening live malware and untrusted binaries, not large downloads', () => {
    expect(confirmWarnings({ warnings: ['large-download', 'live-malware', 'untrusted-binary'] })).toEqual(['live-malware', 'untrusted-binary'])
    expect(confirmWarnings({ warnings: ['large-download'] })).toEqual([])
  })

  it('remembers "don\'t show again" per item', () => {
    expect(readAcknowledged().has('mta-1')).toBe(false)
    acknowledge('mta-1')
    expect(readAcknowledged().has('mta-1')).toBe(true)
    expect(readAcknowledged().has('mta-2')).toBe(false)
  })

  it('reads broken storage as empty', () => {
    localStorage.setItem('noxyn.dojo.warningAck', '{oops')
    expect(readAcknowledged().size).toBe(0)
  })
})

describe('writeupSearchUrl', () => {
  it('searches CTFtime for the title', () => {
    expect(writeupSearchUrl('Baby ROP & more')).toBe('https://duckduckgo.com/?q=site%3Actftime.org%20writeup%20Baby%20ROP%20%26%20more')
  })
})

describe('heatmapWeeks', () => {
  it('gives 26 Monday-first weeks ending this week, with future days empty', () => {
    // 2026-12-16 is a Wednesday.
    const weeks = heatmapWeeks([{ date: '2026-12-16', count: 2 }, { date: '2026-06-22', count: 1 }], '2026-12-16')
    expect(weeks).toHaveLength(26)
    const last = weeks[25]
    expect(last[0]?.date).toBe('2026-12-14')
    expect(last[2]).toEqual({ date: '2026-12-16', count: 2 })
    expect(last.slice(3)).toEqual([null, null, null, null])
    expect(weeks[0][0]).toEqual({ date: '2026-06-22', count: 1 })
  })
})
