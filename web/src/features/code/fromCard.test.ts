import { describe, expect, it } from 'vitest'
import type { ReviewCard } from '../../api/types'
import { toQuestion } from './fromCard'

const card = (kind: 'card' | 'code' | 'trace', payload: unknown, question = 'Title', answer = 'Text'): ReviewCard => ({
  cardKey: 'k',
  noteId: 3,
  noteTitle: 'Joins',
  courseCode: 'CMSC 127',
  question,
  answer,
  box: 2,
  dueAt: '2026-12-09T00:00:00Z',
  kind,
  payload: payload === null ? null : JSON.stringify(payload),
})

describe('toQuestion', () => {
  it('gives each SQL test the block’s tables', () => {
    const q = toQuestion(card('code', { lang: 'sql', src: 'SELECT 1', fix: 'SELECT 2', setup: 'CREATE TABLE t (a)', ordered: true, tests: [{ show: 'one', want: [[2]] }] }))
    expect(q).toMatchObject({ kind: 'code', lang: 'sql', question: 'Title', prompt: 'Text', topic: 'Joins', noteId: 3, box: 2, ordered: true })
    expect(q).toHaveProperty('tests', [{ show: 'one', want: [[2]], setup: 'CREATE TABLE t (a)' }])
  })

  it('takes a trace’s explanation from the card and any further title lines as its text', () => {
    const q = toQuestion(card('trace', { lang: 'asm', src: 'mov eax, 4', out: 'eax', answer: '4' }, 'What is left?\nRead slowly.', 'MOV.'))
    expect(q).toMatchObject({ kind: 'trace', question: 'What is left?', prompt: 'Read slowly.', why: 'MOV.', out: 'eax', answer: '4', file: 'trace.asm' })
  })

  it('leaves plain cards and unusable payloads as cards', () => {
    expect(toQuestion(card('card', null))).toBeNull()
    expect(toQuestion(card('code', null))).toBeNull()
    expect(toQuestion(card('code', { lang: 'py', src: '', fix: '', tests: [1] }))).toBeNull()
    expect(toQuestion(card('code', { lang: 'js', src: '', fix: '', fn: 'a(); fetch', tests: [{ show: 'x', in: [], want: 1 }] }))).toBeNull()
  })
})
