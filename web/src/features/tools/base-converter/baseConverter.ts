// Pure number-base and two's complement logic for the CMSC 133 converter.

export type Base = 2 | 8 | 10 | 16
export type Bits = 8 | 16 | 32

const DIGITS = '0123456789abcdef'

/** Parses text like "-1f" in the given base. Returns null if empty or any digit is invalid. */
export function parseInBase(text: string, base: Base): bigint | null {
  const t = text.trim().toLowerCase().replace(/_/g, '')
  const neg = t.startsWith('-')
  const body = neg || t.startsWith('+') ? t.slice(1) : t
  if (body === '') return null
  let n = 0n
  for (const ch of body) {
    const d = DIGITS.indexOf(ch)
    if (d < 0 || d >= base) return null
    n = n * BigInt(base) + BigInt(d)
  }
  return neg ? -n : n
}

export function toBase(n: bigint, base: Base): string {
  return n.toString(base).toUpperCase()
}

export function allBases(n: bigint): Record<Base, string> {
  return { 2: toBase(n, 2), 8: toBase(n, 8), 10: toBase(n, 10), 16: toBase(n, 16) }
}

export function rangeFor(bits: Bits): { min: bigint; max: bigint } {
  const half = 1n << BigInt(bits - 1)
  return { min: -half, max: half - 1n }
}

export interface TwosComplement {
  ok: boolean
  bits: Bits
  min: bigint
  max: bigint
  /** Bit pattern, `bits` long. Empty when out of range. */
  binary: string
  hex: string
  steps: string[]
  /** Set when the value does not fit. `wrapped` is what the hardware would keep. */
  error?: string
  wrapped?: bigint
}

const group = (bin: string) => bin.replace(/(.{4})(?=.)/g, '$1 ')

/** Wraps any integer into the signed range of `bits` (what overflow does). */
export function wrap(n: bigint, bits: Bits): bigint {
  const mod = 1n << BigInt(bits)
  const u = ((n % mod) + mod) % mod
  return u >= 1n << BigInt(bits - 1) ? u - mod : u
}

export function twosComplement(n: bigint, bits: Bits): TwosComplement {
  const { min, max } = rangeFor(bits)
  if (n < min || n > max) {
    return {
      ok: false,
      bits,
      min,
      max,
      binary: '',
      hex: '',
      steps: [],
      wrapped: wrap(n, bits),
      error: `${n} does not fit in ${bits} bits (range ${min} to ${max}). It would overflow and wrap to ${wrap(n, bits)}.`,
    }
  }
  const mod = 1n << BigInt(bits)
  const unsigned = n < 0n ? n + mod : n
  const binary = unsigned.toString(2).padStart(bits, '0')
  const hex = unsigned.toString(16).toUpperCase().padStart(bits / 4, '0')
  const steps: string[] = []
  if (n >= 0n) {
    steps.push(`${n} is not negative, so write it in binary and pad with zeros to ${bits} bits: ${group(binary)}.`)
  } else {
    const abs = -n
    const absBin = abs.toString(2).padStart(bits, '0')
    const inverted = [...absBin].map((b) => (b === '0' ? '1' : '0')).join('')
    steps.push(`Write the magnitude ${abs} in ${bits} bits: ${group(absBin)}.`)
    steps.push(`Invert every bit (one's complement): ${group(inverted)}.`)
    steps.push(`Add 1: ${group(binary)}.`)
  }
  return { ok: true, bits, min, max, binary, hex, steps }
}

/** Reads a bit pattern as a signed two's complement number. */
export function fromTwosComplement(binary: string): bigint {
  const bits = binary.length
  const u = BigInt('0b' + binary)
  return binary[0] === '1' ? u - (1n << BigInt(bits)) : u
}

/** Sign extension: repeat the top bit to widen a pattern without changing its value. */
export function signExtend(binary: string, toBits: number): string {
  if (toBits <= binary.length) return binary
  return binary[0].repeat(toBits - binary.length) + binary
}
