import { afterEach, describe, expect, it } from 'vitest'
import type { Course } from '../api/types'
import { DEFAULT_MARKS, TINTS, courseVars, legible, setCourseLooks } from './courseLooks'
import { MARKS } from './marks'
import { THEME_NAMES, inkOn, palette, ratio } from './themes'

const course = (code: string, mark: string | null, color: string | null): Course => ({ code, title: code, type: 'Major', units: 3, credited: true, mark, color })
const passes = (c: string, theme: (typeof THEME_NAMES)[number]) => {
  const t = palette(theme)
  return ratio(c, t.bg) >= 3 && ratio(c, t.surface) >= 3 && ratio(c, inkOn(c)) >= 4.5
}

afterEach(() => setCourseLooks([course('CMSC 141', null, null)]))

describe('legible', () => {
  it('keeps a colour that already reads', () => {
    expect(legible('#3d4ec2', 'green')).toBe('#3d4ec2')
  })

  it('moves a weak colour until it reaches 3:1 on the page and a card, in every theme', () => {
    for (const theme of THEME_NAMES) {
      for (const weak of ['#ffff00', '#000000', '#ffffff', '#777777']) expect(passes(legible(weak, theme), theme), `${weak} ${theme}`).toBe(true)
    }
  })
})

describe('setCourseLooks', () => {
  it('swaps the course mark everywhere it is read, and puts it back for null', () => {
    setCourseLooks([course('CMSC 141', 'book', null)])
    expect(MARKS.cmsc141).toEqual(DEFAULT_MARKS.book)
    expect(DEFAULT_MARKS.cmsc141).not.toEqual(DEFAULT_MARKS.book)
    setCourseLooks([course('CMSC 141', null, null)])
    expect(MARKS.cmsc141).toEqual(DEFAULT_MARKS.cmsc141)
  })

  it('draws a picker colour in its light or dark version, whichever the theme needs', () => {
    const [, light, dark] = TINTS.find(([name]) => name === 'olive')!
    setCourseLooks([course('CMSC 141', null, light)])
    expect(courseVars('green').cmsc141).toBe(light)
    expect(courseVars('midnight').cmsc141).toBe(dark)
    expect(courseVars('green')['on-cmsc141']).toBe(inkOn(light))
  })

  it('never draws a weak colour as it is', () => {
    setCourseLooks([course('CMSC 141', null, '#ffff00')])
    expect(passes(courseVars('green').cmsc141, 'green')).toBe(true)
  })

  it('leaves the theme alone for a course without its own colour', () => {
    expect(courseVars('green')).toEqual({})
  })

  it('does not take a name every object inherits for a mark', () => {
    expect(setCourseLooks([course('CMSC 141', 'toString', null)])).toBe(false)
    expect(MARKS.cmsc141).toEqual(DEFAULT_MARKS.cmsc141)
  })

  it('says whether anything changed', () => {
    expect(setCourseLooks([course('CMSC 141', 'book', null)])).toBe(true)
    expect(setCourseLooks([course('CMSC 141', 'book', null)])).toBe(false)
  })
})
