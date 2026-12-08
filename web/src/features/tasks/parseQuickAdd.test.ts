import { describe, expect, it } from 'vitest'
import { parseQuickAdd } from './parseQuickAdd'

const codes = ['ARTS 1', 'MATH 10', 'CMSC 106', 'CMSC 127', 'CMSC 133', 'CMSC 141', 'PE 2']
// Tuesday 2026-03-10 10:00 Manila
const NOW = new Date('2026-03-10T02:00:00Z')

describe('parseQuickAdd', () => {
  it('parses the full example', () => {
    const r = parseQuickAdd('DFA set fri 5pm #cmsc141 !high', NOW, codes)
    expect(r.title).toBe('DFA set')
    expect(r.courseCode).toBe('CMSC 141')
    expect(r.priority).toBe('high')
    expect(r.dueAt).toBe('2026-03-13T09:00:00.000Z') // Fri 17:00 Manila
  })
  it('"fri 5pm" is Manila time', () => {
    expect(parseQuickAdd('x fri 5pm', NOW).dueAt).toBe('2026-03-13T09:00:00.000Z')
  })
  it('matches a course with a space and any case', () => {
    expect(parseQuickAdd('lab #cmsc 141', NOW, codes)).toMatchObject({ courseCode: 'CMSC 141', title: 'lab' })
    expect(parseQuickAdd('read #PE2', NOW, codes).courseCode).toBe('PE 2')
  })
  it('ignores unknown tags', () => {
    expect(parseQuickAdd('x #foo', NOW, codes).courseCode).toBeNull()
  })
  it('reads !low and !high', () => {
    expect(parseQuickAdd('a !low', NOW).priority).toBe('low')
    expect(parseQuickAdd('a !HIGH', NOW).priority).toBe('high')
  })
  it('no date leaves dueAt null and keeps the title', () => {
    const r = parseQuickAdd('Read chapter 4', NOW, codes)
    expect(r).toMatchObject({ title: 'Read chapter 4', dueAt: null, priority: null, courseCode: null })
  })
  it('a date without a time means 23:59 Manila', () => {
    expect(parseQuickAdd('essay tomorrow', NOW).dueAt).toBe('2026-03-11T15:59:00.000Z')
  })
  it('empty input', () => {
    expect(parseQuickAdd('   ', NOW).title).toBe('')
  })
})
