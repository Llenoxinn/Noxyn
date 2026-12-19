// Text helpers for the normalization lab.
import type { Dependency } from '../theory/theoryApi'

export const setText = (names: string[]) => `{${names.join(', ')}}`

export const depText = (d: Dependency) => `${d.left.join(', ')} → ${d.right.join(', ')}`
