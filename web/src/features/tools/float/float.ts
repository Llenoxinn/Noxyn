// Builds the "how the bits make the value" line for the float inspector.
import type { FloatResult } from '../theory/theoryApi'

export function formula(f: FloatResult): string {
  if (f.kind === 'zero') return 'Exponent and fraction are all zeros: zero, with its sign.'
  if (f.kind === 'infinity') return 'Exponent all ones, fraction zero: infinity.'
  if (f.kind === 'nan') return 'Exponent all ones, fraction not zero: not a number.'

  const fraction = f.fractionBits.replace(/0+$/, '')
  const significand = `${f.kind === 'normal' ? '1' : '0'}${fraction ? '.' + fraction : ''}₂`
  const stored = f.kind === 'normal' ? f.exponent : 1
  return `(−1)^${f.sign} × ${significand} × 2^(${stored} − ${f.bias}) = ${f.sign ? '−' : ''}${significand} × 2^${f.unbiased}`
}
