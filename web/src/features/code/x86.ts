/** The prototype's x86: the instructions a first lab needs, enough to run an answer and step through it. */

export interface Step {
  /** 0 based source line that just ran. */
  line: number
  regs: Record<string, number>
  z: boolean
}

export interface X86Run {
  regs: Record<string, number>
  steps: Step[]
  error?: { line: number; msg: string }
}

class Fault extends Error {
  line: number
  constructor(line: number, msg: string) {
    super(msg)
    this.line = line
  }
}

export function x86(src: string, start: Record<string, number> = {}): X86Run {
  const r: Record<string, number> = { eax: 0, ebx: 0, ecx: 0, edx: 0, esi: 0, edi: 0, ...start }
  const at = new Map<string, number>()
  const prog: { i: number; op: string; a: string[] }[] = []
  const stack: number[] = []
  const steps: Step[] = []
  let z = false
  let s = false

  src.split('\n').forEach((l, i) => {
    let t = l.split(';')[0].trim()
    const label = t.match(/^(\w+):\s*(.*)$/)
    if (label) {
      at.set(label[1].toLowerCase(), prog.length)
      t = label[2]
    }
    if (!t) return
    const [, op = '', a = ''] = t.match(/^(\w+)\s*(.*)$/) ?? []
    prog.push({ i, op: op.toLowerCase(), a: a.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) })
  })

  const has = (x: string) => Object.hasOwn(r, x)
  const val = (x = '', i: number) => {
    if (has(x)) return r[x]
    const n = /^-?\d+$/.test(x) ? +x : /^0x[\da-f]+$/.test(x) ? parseInt(x) : NaN
    if (Number.isNaN(n)) throw new Fault(i, x ? `“${x}” is not a register or a number` : 'This one needs another operand')
    return n
  }
  const set = (x: string | undefined, v: number, i: number) => {
    if (x === undefined || !has(x)) throw new Fault(i, `Cannot store into “${x || 'nothing'}”`)
    r[x] = v | 0
  }
  const flag = (v: number) => {
    z = v === 0
    s = v < 0
  }
  const jumps = new Map<string, () => boolean>([
    ['jmp', () => true],
    ['je', () => z],
    ['jz', () => z],
    ['jne', () => !z],
    ['jnz', () => !z],
    ['jg', () => !z && !s],
    ['jge', () => !s],
    ['jl', () => s],
    ['jle', () => z || s],
  ])
  const math: Record<string, (x: number, y: number) => number> = {
    add: (x, y) => x + y,
    sub: (x, y) => x - y,
    imul: (x, y) => Math.imul(x, y),
    xor: (x, y) => x ^ y,
    and: (x, y) => x & y,
    or: (x, y) => x | y,
  }
  const record = (line: number) => {
    if (steps.length < 400) steps.push({ line, regs: { ...r }, z })
  }

  try {
    for (let p = 0, n = 0; p < prog.length; n++) {
      const { i, op, a } = prog[p]
      if (n > 5000) throw new Fault(i, 'This loop never ends. Does anything change the flag?')
      let to = p + 1
      const go = (l = '') => {
        const target = at.get(l)
        if (target === undefined) throw new Fault(i, `There is no label “${l}”`)
        return target
      }
      if (op === 'mov') set(a[0], val(a[1], i), i)
      else if (Object.hasOwn(math, op)) {
        const v = math[op](val(a[0], i), val(a[1], i))
        set(a[0], v, i)
        flag(v | 0)
      } else if (op === 'inc' || op === 'dec') {
        const v = val(a[0], i) + (op === 'inc' ? 1 : -1)
        set(a[0], v, i)
        flag(v | 0)
      } else if (op === 'cmp') flag(val(a[0], i) - val(a[1], i))
      else if (op === 'test') flag(val(a[0], i) & val(a[1], i))
      else if (op === 'loop') {
        r.ecx--
        if (r.ecx) to = go(a[0])
      } else if (jumps.has(op)) {
        // A missing label is a mistake whether or not the jump is taken.
        const target = go(a[0])
        if (jumps.get(op)!()) to = target
      } else if (op === 'push') stack.push(val(a[0], i))
      else if (op === 'pop') set(a[0], stack.pop() ?? 0, i)
      else if (op === 'ret') {
        record(i)
        break
      } else if (op !== 'nop') throw new Fault(i, `“${op}” is not an instruction Noxyn knows`)
      record(i)
      p = to
    }
  } catch (e) {
    if (!(e instanceof Fault)) throw e
    return { error: { line: e.line, msg: e.message }, regs: r, steps }
  }
  return { regs: r, steps }
}
