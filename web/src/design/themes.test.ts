import { describe, expect, it } from 'vitest'
import { COURSE_IDS, INK, THEME_NAMES, courseToken, inkOn, palette, ratio, readable } from './themes'

describe('contrast in every theme', () => {
  for (const name of THEME_NAMES) {
    const t = palette(name)
    it(`${name}: text colours reach 4.5:1 on the page, a card and a tinted card`, () => {
      for (const fg of ['text', 'muted', 'faint', 'accent', 'danger', 'warning']) {
        for (const bg of ['bg', 'surface', 'surface2']) {
          expect(ratio(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    })

    it(`${name}: course colours reach 3:1 on the page and a card, and their text reaches 4.5:1`, () => {
      for (const c of COURSE_IDS) {
        expect(ratio(t[c], t.bg), `${c} on bg`).toBeGreaterThanOrEqual(3)
        expect(ratio(t[c], t.surface), `${c} on surface`).toBeGreaterThanOrEqual(3)
        expect(ratio(t[`on-${c}`], t[c]), `on-${c}`).toBeGreaterThanOrEqual(4.5)
      }
    })

    it(`${name}: filled buttons and the bar are readable`, () => {
      expect(ratio(t.on, t.accent)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(t.bartext, t.bar)).toBeGreaterThanOrEqual(4.5)
      expect(ratio(t.pop, t.bar)).toBeGreaterThanOrEqual(4.5)
    })
  }
})

describe('inkOn', () => {
  it('picks white when white reaches 4.5:1, otherwise ink', () => {
    expect(inkOn('#017422')).toBe('#ffffff')
    expect(inkOn('#5fed83')).toBe(INK)
  })
})

describe('readable', () => {
  it('keeps an accent that already passes', () => {
    expect(readable('#0a50db', palette('green'), false)).toBe('#0a50db')
  })

  it('darkens a pale accent on a light theme until it passes on all three backgrounds', () => {
    const t = palette('green')
    const out = readable('#ffe066', t, false)
    for (const bg of [t.bg, t.surface, t.surface2]) expect(ratio(out, bg)).toBeGreaterThanOrEqual(4.5)
  })

  it('lightens a dark accent on a dark theme', () => {
    const t = palette('dark')
    const out = readable('#1a237e', t, true)
    for (const bg of [t.bg, t.surface, t.surface2]) expect(ratio(out, bg)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('courseToken', () => {
  it('turns a course code into its token id', () => {
    expect(courseToken('CMSC 141')).toBe('cmsc141')
    expect(courseToken('PE 2')).toBe('pe2')
    expect(courseToken('DOJO')).toBeNull()
    expect(courseToken(null)).toBeNull()
  })
})
