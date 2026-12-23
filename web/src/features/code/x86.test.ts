import { describe, expect, it } from 'vitest'
import { x86 } from './x86'

const sum = `        mov eax, 0
        mov ecx, 4
again:
        add eax, ecx
        dec ecx
        cmp ecx, 0
        jne again
        ret`
const err = (src: string) => x86(src).error
const eax = (src: string, regs?: Record<string, number>) => x86(src, regs).regs.eax

describe('x86', () => {
  it('runs the lab loop to 10 and records one step per instruction run', () => {
    const o = x86(sum)
    expect(o.error).toBeUndefined()
    expect(o.regs.eax).toBe(10)
    expect(o.regs.ecx).toBe(0)
    expect(o.steps).toHaveLength(2 + 4 * 4 + 1)
    expect(o.steps[0]).toEqual({ line: 0, regs: { eax: 0, ebx: 0, ecx: 0, edx: 0, esi: 0, edi: 0 }, z: false })
    expect(o.steps.at(-1)).toMatchObject({ line: 7, z: true })
  })
  it('takes start registers, comments, labels on the same line, any case and hex', () => {
    expect(eax('; ECX comes in\n MOV EAX, 0 ; zero\nNext: ADD eax, ECX\n dec ecx\n jnz next', { ecx: 100 })).toBe(5050)
    expect(eax('mov eax, 0x1f\nadd eax, -1')).toBe(30)
  })
  it('does the arithmetic and logic instructions in 32 bits', () => {
    expect(eax('mov eax, 6\nimul eax, 7\nsub eax, 2\nxor eax, 3\nand eax, 0xf\nor eax, 0x10\ninc eax')).toBe((((6 * 7 - 2) ^ 3) & 15 | 16) + 1)
    expect(eax('mov eax, 0x7fffffff\ninc eax')).toBe(-2147483648)
  })
  it('keeps a stack, and pop of an empty one gives 0', () => {
    expect(eax('mov ebx, 5\npush ebx\npush 9\npop ecx\npop eax')).toBe(5)
    expect(eax('mov eax, 3\npop eax\nnop')).toBe(0)
  })
  it('loop counts ecx down', () => {
    expect(eax('mov ecx, 3\nagain: inc eax\nloop again')).toBe(3)
  })
  it.each([
    ['jg', 1, true], ['jg', 0, false], ['jge', 0, true], ['jge', -1, false], ['jl', -1, true], ['jl', 0, false],
    ['jle', 0, true], ['jle', 1, false], ['je', 0, true], ['jz', 1, false], ['jne', 1, true], ['jnz', 0, false], ['jmp', 0, true],
  ])('%s after comparing %i with 0 jumps: %s', (jump, a, taken) => {
    expect(eax(`mov ebx, ${a}\ncmp ebx, 0\n${jump} yes\nret\nyes: mov eax, 1`)).toBe(taken ? 1 : 0)
  })
  it('test sets the zero flag', () => {
    expect(eax('mov ebx, 4\ntest ebx, 3\njz yes\nret\nyes: mov eax, 1')).toBe(1)
  })
  it('ret stops there', () => {
    expect(eax('mov eax, 1\nret\nmov eax, 2')).toBe(1)
  })
  it('says what is wrong and on which line (0 based)', () => {
    expect(err('mov eax, 1\nmov ebx, abc')).toEqual({ line: 1, msg: '“abc” is not a register or a number' })
    expect(err('add eax')).toEqual({ line: 0, msg: 'This one needs another operand' })
    expect(err('mov 5, 1')).toEqual({ line: 0, msg: 'Cannot store into “5”' })
    expect(err('mov')).toEqual({ line: 0, msg: 'This one needs another operand' })
    expect(err('pop')).toEqual({ line: 0, msg: 'Cannot store into “nothing”' })
    expect(err('jmp nowhere')).toEqual({ line: 0, msg: 'There is no label “nowhere”' })
    expect(err('cmp eax, 0\njne nowhere')).toEqual({ line: 1, msg: 'There is no label “nowhere”' })
    expect(err('\nfrob eax')).toEqual({ line: 1, msg: '“frob” is not an instruction Noxyn knows' })
  })
  it('does not mistake words every object has for registers, labels or instructions', () => {
    expect(err('mov eax, constructor')?.msg).toBe('“constructor” is not a register or a number')
    expect(err('jmp constructor')?.msg).toBe('There is no label “constructor”')
    expect(err('constructor eax')?.msg).toBe('“constructor” is not an instruction Noxyn knows')
  })
  it('stops a loop that never ends', () => {
    const o = x86('again:\n inc eax\n jmp again')
    expect(o.error?.msg).toBe('This loop never ends. Does anything change the flag?')
    expect(o.steps).toHaveLength(400)
  })
})
