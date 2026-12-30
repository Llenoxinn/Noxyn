import { describe, expect, it } from 'vitest'
import { beltCrop, beltRoll, cityScale, mapLayout, round2, seed, sheetHeight } from './geometry'

describe('drawing helpers', () => {
  it('seed repeats the prototype jitter, between 0 and 1', () => {
    expect(seed(1)).toBeCloseTo(0.28072, 4)
    for (let i = 0; i < 100; i++) {
      expect(seed(i)).toBeGreaterThanOrEqual(0)
      expect(seed(i)).toBeLessThan(1)
    }
  })

  it('round2 writes numbers as the prototype does', () => {
    expect(round2(1.005001)).toBe(1.01)
    expect(round2(3)).toBe(3)
  })

  it('the belt roll shrinks as days go by and ends at the gate', () => {
    expect(beltRoll(0).r).toBe(54)
    expect(beltRoll(12).xr).toBe(324)
    expect(beltRoll(30).r).toBe(20)
  })

  it('the belt crop follows the roll, and is the prototype window at day 12', () => {
    expect(beltCrop(12)).toBe('150 20 232 156')
    expect(beltCrop(20)).toBe('350 20 232 156')
  })

  it('city buildings keep the sample size and never grow past the drawing', () => {
    // 16 blocks on 7 days at 230 wide: the prototype's own numbers.
    const sample = cityScale(230, 120, 16, 7, 75, false)
    expect(sample.width).toBeCloseTo(((230 - 230 * 0.022 * 6) / 16) * 0.9)
    expect(sample.floorHeight).toBeCloseTo((117 - sample.width * 0.8) / 15.5)
    const one = cityScale(560, 210, 1, 1, 25, false)
    expect(one.floorHeight).toBeGreaterThan(0)
    expect(one.width).toBeLessThanOrEqual(560 / 18)
    // A 3 hour block still fits under the top edge.
    const long = cityScale(560, 210, 2, 1, 180, false)
    expect(Math.ceil(180 / 5) * long.floorHeight + long.floorHeight * 0.5).toBeLessThan(207)
  })

  it('a pile taller than the box squeezes its sheets instead of leaving the drawing', () => {
    expect(sheetHeight(150, 24, 20)).toBe(150 / 24)
    expect(sheetHeight(150, 24, 48)).toBe(150 / 48)
  })

  it('career stops sit where the prototype puts them, and widen for a longer level', () => {
    const s = (level: 'starter' | 'intermediate' | 'advanced') => ({ level, status: 0 as const })
    const sample = mapLayout({
      offensive: [s('starter'), s('starter'), s('starter'), s('intermediate'), s('intermediate'), s('advanced')],
      defensive: [],
      networking: [s('intermediate'), s('intermediate'), s('intermediate')],
      ai: [],
    })
    expect(sample.first).toEqual([0, 3, 6])
    expect(sample.width).toBe(1344)
    expect(sample.stops('offensive')[3]).toMatchObject({ slot: 3, x: 128 + 3 * 174, y: 92 - 24 })
    expect(sample.stops('offensive')[5]).toMatchObject({ slot: 6, y: 92 - 48 })

    const starters = [s('starter'), s('starter'), s('starter'), s('starter')]
    const wide = mapLayout({ offensive: [...starters, s('intermediate')], defensive: [], networking: [], ai: [] })
    expect(wide.first).toEqual([0, 4, 7])
    expect(wide.stops('offensive')[4].slot).toBe(4)
    const long = mapLayout({ offensive: starters, defensive: [1, 2, 3, 4].map(() => s('intermediate')), networking: [s('advanced'), s('advanced')], ai: [] })
    expect(long.width).toBe(128 + 9 * 174 + 172)
  })
})
