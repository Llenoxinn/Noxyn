import { describe, expect, it } from 'vitest'
import { parseCards } from './parseCards'

describe('parseCards', () => {
  it('pairs Q: and A: lines', () => {
    expect(parseCards('Q: What is 2+2?\nA: 4')).toEqual([{ question: 'What is 2+2?', answer: '4' }])
  })

  it('collects multi-line answers until a blank line', () => {
    const md = 'Q: List the ACID letters\nA: Atomicity\nConsistency\nIsolation\n\nSome prose.'
    expect(parseCards(md)).toEqual([{ question: 'List the ACID letters', answer: 'Atomicity\nConsistency\nIsolation' }])
  })

  it('ends an answer at the next Q:', () => {
    const md = 'Q: one\nA: 1\nQ: two\nA: 2'
    expect(parseCards(md).map((c) => c.answer)).toEqual(['1', '2'])
  })

  it('supports multi-line questions and CRLF', () => {
    const md = 'Q: Define\r\nthe join\r\nA: Combine rows'
    expect(parseCards(md)).toEqual([{ question: 'Define\nthe join', answer: 'Combine rows' }])
  })

  it('drops a Q: with no A: and a stray A:', () => {
    expect(parseCards('A: orphan\n\nQ: lonely\n\nQ: ok\nA: yes')).toEqual([{ question: 'ok', answer: 'yes' }])
  })

  it('ignores lines inside fenced code and returns [] for plain text', () => {
    expect(parseCards('```\nQ: x\nA: y\n```')).toEqual([])
    expect(parseCards('just notes')).toEqual([])
  })
})
