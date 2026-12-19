// Text helpers for the Turing machine simulator.
import type { TuringConfig, TuringResult } from '../theory/theoryApi'

/** The tape as cells, with `margin` blanks on each side so the head can be seen moving off the input. */
export function tapeCells(config: TuringConfig, margin = 2): { symbol: string; head: boolean }[] {
  const cells = [...'_'.repeat(margin), ...config.tape, ...'_'.repeat(margin)]
  return cells.map((symbol, i) => ({ symbol, head: i === config.head + margin }))
}

/** One sentence about how the run ended, in plain words. */
export function outcomeText(result: TuringResult): string {
  const steps = `${result.steps} ${result.steps === 1 ? 'step' : 'steps'}`
  if (result.status === 'step-limit') return `Stopped at the step limit (${steps}). It may or may not halt later.`
  if (result.status === 'accepted') return `Accepted after ${steps}.`
  return `Rejected after ${steps}: ${result.reason}.`
}

