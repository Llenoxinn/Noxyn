import { describe, expect, it } from 'vitest'
import type { TuringResult } from '../theory/theoryApi'
import { outcomeText, tapeCells } from './turingLab'

const final = { state: 'qa', tape: 'XY', head: 1 }
const result = (over: Partial<TuringResult>): TuringResult => ({ status: 'accepted', reason: '', steps: 6, truncated: false, trace: [final], final, ...over })

describe('tapeCells', () => {
  it('pads the tape with blanks and marks the head', () => {
    const cells = tapeCells({ state: 'q0', tape: 'ab', head: 1 })
    expect(cells.map((c) => c.symbol).join('')).toBe('__ab__')
    expect(cells.findIndex((c) => c.head)).toBe(3)
  })
})

describe('outcomeText', () => {
  it('says accepted, rejected with the reason, and the step limit without claiming a loop', () => {
    expect(outcomeText(result({}))).toBe('Accepted after 6 steps.')
    expect(outcomeText(result({ status: 'rejected', steps: 1, reason: 'no rule for state q3 reading b' }))).toBe('Rejected after 1 step: no rule for state q3 reading b.')
    const limit = outcomeText(result({ status: 'step-limit', steps: 10000 }))
    expect(limit).toContain('Stopped at the step limit (10000 steps)')
    expect(limit).not.toMatch(/loops? forever/i)
  })
})
