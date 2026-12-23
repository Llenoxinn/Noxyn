/** The prototype's sample values (prototype/data.js), for the development pages only. */
import type { CityBlock } from '../nx/viz/City'
import type { CareerLine, CareerStop, StopLevel, StopStatus } from '../nx/viz/geometry'
import type { RackRow } from '../nx/viz/Rack'
import type { WeekClass, WeekDue, WeekPlan } from '../nx/viz/Week'

export const STREAK = [1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 2, 1]
export const BOXES = [38, 52, 61, 44, 25]
export const COMING = [9, 6, 11, 4, 3, 2, 5, 12, 7, 8, 4, 6, 2, 3]

export const RACK: RackRow[] = [
  { id: 'web', levels: [1, 2, 1, 3, 2, 2, 4, 1, 3, 2, 5, 3, 2, 1] },
  { id: 'forensics', levels: [2, 1, 3, 3, 4, 2] },
  { id: 'pwn', levels: [3, 4, 5] },
  { id: 'reversing', levels: [1, 2, 2, 4, 3] },
  { id: 'stego', levels: [1, 1, 3, 2] },
  { id: 'osint', levels: [1, 2, 1, 3, 2, 1, 4, 2, 3] },
]

const block = ([course, minutes, day]: [CityBlock['course'], number, string]): CityBlock => ({ course, minutes, day })
export const BLOCKS: CityBlock[] = (
  [
    ['cmsc141', 50, 'Tue'], ['cmsc127', 25, 'Tue'], ['cmsc133', 50, 'Wed'], ['math10', 25, 'Wed'], ['arts1', 20, 'Wed'], ['cmsc141', 50, 'Thu'], ['cmsc106', 30, 'Thu'], ['cmsc127', 75, 'Fri'],
    ['cmsc133', 45, 'Fri'], ['cmsc127', 45, 'Sat'], ['cmsc141', 50, 'Sat'], ['math10', 35, 'Sun'], ['cmsc127', 25, 'Sun'], ['arts1', 25, 'Sun'], ['cmsc133', 25, 'today'], ['cmsc127', 25, 'today'],
  ] as [CityBlock['course'], number, string][]
).map(block)

/** One letter a stop: the level (s, i, a) and the status. */
const line = (code: string): CareerStop[] => code.split(' ').map((s) => ({ level: ({ s: 'starter', i: 'intermediate', a: 'advanced' } as Record<string, StopLevel>)[s[0]], status: +s[1] as StopStatus }))
export const CAREER: Record<CareerLine, CareerStop[]> = {
  offensive: line('s2 s1 s0 i1 i0 a0'),
  defensive: line('s3 s2 s0 i0 i0 a0'),
  networking: line('s3 s3 s0 i1 i0 i0'),
  ai: line('s2 s1 s0 i0 i0'),
}

export const CLASSES: WeekClass[] = (
  [
    ['math10', 0, 10, 11], ['cmsc133', 0, 14.5, 17.5], ['arts1', 1, 8.5, 10], ['cmsc106', 1, 13, 14.5], ['cmsc141', 1, 15, 16.5], ['math10', 2, 10, 11], ['cmsc133', 2, 11, 12], ['cmsc127', 2, 15, 16.5],
    ['arts1', 3, 8.5, 10], ['cmsc106', 3, 13, 14.5], ['math10', 4, 10, 11], ['cmsc127', 4, 13, 14.5], ['cmsc141', 4, 15, 16.5], ['pe2', 5, 7, 9],
  ] as [WeekClass['course'], number, number, number][]
).map(([course, day, from, to]) => ({ course, day, from, to }))

export const PLANS: WeekPlan[] = [{ day: 0, from: 11.5, to: 13 }, { day: 1, from: 19, to: 21 }, { day: 2, from: 19.5, to: 21 }]

export const DUE: WeekDue[] = [[0, 14], [0, 14.5], [0, 19], [0, 21.5], [1, 10], [2, 13], [3, 15], [4, 17], [0, 11], [0, 13], [6, 8]].map(([day, at]) => ({ day, at }))
