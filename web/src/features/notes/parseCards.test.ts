import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseCards } from './parseCards'

// Same cases the C# CardParser runs (tests/fixtures/cards.json), so the two parsers cannot drift. Vitest runs in web/.
const shared = JSON.parse(readFileSync('../tests/fixtures/cards.json', 'utf8')) as {
  name: string
  input: string
  expected: { question: string; answer: string }[]
}[]

describe('parseCards shared cases', () => {
  it.each(shared)('$name', ({ input, expected }) => {
    expect(parseCards(input)).toEqual(expected)
  })
})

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
