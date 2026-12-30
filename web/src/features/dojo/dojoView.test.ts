import { describe, expect, it } from 'vitest'
import type { CareerItemView } from './careerApi'
import type { DojoItemView, DojoTechnique } from './dojoApi'
import { beltDays, beltLeft, careerHeadline, careerLines, rackRows, shortDate } from './dojoView'

const heat = (...rows: [string, number][]) => rows.map(([date, count]) => ({ date, count }))

describe('the belt', () => {
  it('lays one day per streak day, oldest first, ending today when today counts', () => {
    expect(beltDays(heat(['2027-03-06', 2], ['2027-03-07', 1], ['2027-03-08', 3], ['2027-03-01', 9]), 3, '2027-03-08')).toEqual([2, 1, 3])
  })
  it('ends yesterday while today has no check-in yet', () => {
    expect(beltDays(heat(['2027-03-06', 2], ['2027-03-07', 1]), 2, '2027-03-08')).toEqual([2, 1])
  })
  it('starts a new belt after day 30', () => {
    expect(beltDays([], 30, '2027-03-08')).toHaveLength(0)
    expect(beltDays([], 32, '2027-03-08')).toHaveLength(2)
    expect([beltLeft(0), beltLeft(12), beltLeft(30), beltLeft(31)]).toEqual([30, 18, 30, 29])
  })
})

const item = (id: string, over: Partial<DojoItemView['item']> = {}, status: DojoItemView['status'] = 'solved'): DojoItemView => ({
  dead: false,
  status,
  item: {
    id, kind: 'challenge', category: 'web', platform: 'p', title: id, url: 'https://example.com', rung: 1, difficulty: 1, estMinutes: 10, requires: [], learn: '', warnings: [],
    writeupUrl: null, forItem: null, pairs: [], verified: 'verified', checkedAt: '', source: 'seed', ...over,
  },
})
const move = (checkInId: number, itemId: string, date: string): DojoTechnique => ({ checkInId, itemId, date, title: itemId, platform: 'p', category: 'web', kind: 'challenge', url: '', text: 't' })

describe('the rack', () => {
  it('hangs solved challenges only, oldest solve first, by category', () => {
    const items = [
      item('new', { difficulty: 5 }), item('old', { difficulty: 2 }), item('tried', { difficulty: 4 }, 'attempted'), item('read', { kind: 'writeup' }), item('pwn', { category: 'pwn', difficulty: 3 }),
    ]
    const rows = rackRows(items, [move(9, 'new', '2027-03-07'), move(4, 'old', '2027-03-01'), move(5, 'pwn', '2027-03-02')])
    expect(rows.map((r) => r.id)).toEqual(['web', 'forensics', 'pwn', 'reversing', 'stego', 'osint'])
    expect(rows[0].levels).toEqual([2, 5])
    expect(rows[2].levels).toEqual([3])
  })
})

const stop = (id: string, track: 'offensive' | 'ai', status: 'planned' | 'in-progress' | 'earned' | null): CareerItemView => ({
  prepCount: 0,
  progress: status ? { itemId: id, status, startedOn: null, earnedOn: null, credentialUrl: null, updatedAt: '' } : null,
  item: { id, kind: 'cert', track, provider: 'P', title: id, url: '', level: 'starter', cost: 'free', costNote: null, credential: 'exam', why: '', dojo: [], verified: 'verified', checkedAt: '', source: 'seed' },
})

describe('the career map', () => {
  it('puts each item on its line with the drawing status 0 to 3', () => {
    const lines = careerLines([stop('a', 'offensive', null), stop('b', 'offensive', 'planned'), stop('c', 'ai', 'in-progress'), stop('d', 'ai', 'earned')])
    expect(lines.offensive.map((s) => s.status)).toEqual([0, 1])
    expect(lines.ai.map((s) => s.status)).toEqual([2, 3])
    expect(lines.networking).toEqual([])
  })
  it('says what is done and what is moving', () => {
    const three = (s: 'in-progress' | 'earned') => [stop('a', 'ai', s), stop('b', 'ai', s), stop('c', 'ai', s)]
    expect(careerHeadline([...three('earned'), ...three('in-progress')])).toBe('Three stops done, three trains moving.')
    expect(careerHeadline([stop('a', 'ai', 'earned'), stop('b', 'ai', 'in-progress')])).toBe('One stop done, one train moving.')
  })
  it('writes a day as the prototype does', () => {
    expect(shortDate('2027-03-04')).toBe('4 Mar')
  })
})
