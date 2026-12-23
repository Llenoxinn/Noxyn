import { describe, expect, it } from 'vitest'
import { editKey } from './editorKeys'
import { tokens } from './highlight'

/** Types one key at the | in the text and gives back the text with the new caret. */
function type(text: string, key: string, lang: 'js' | 'asm' = 'js', extra: { owed?: number; free?: boolean; shift?: boolean } = {}) {
  const at = text.indexOf('|')
  const value = text.replace('|', '')
  const edit = editKey({ value, start: at, end: at, key, lang, owed: extra.owed ?? 0, free: extra.free ?? false, shift: extra.shift ?? false, ctrl: false })
  if (!edit) return null
  const next = value.slice(0, edit.from) + edit.text + value.slice(edit.to)
  return next.slice(0, edit.caret) + '|' + next.slice(edit.caret)
}

describe('editor keys', () => {
  it('indents with Tab, unless Escape freed it or Shift is held', () => {
    expect(type('|x', 'Tab')).toBe('  |x')
    expect(type('|x', 'Tab', 'asm')).toBe('        |x')
    expect(type('|x', 'Tab', 'js', { free: true })).toBeNull()
    expect(type('|x', 'Tab', 'js', { shift: true })).toBeNull()
  })
  it('keeps the indent on Enter and adds one after a brace', () => {
    expect(type('  a|', 'Enter')).toBe('  a\n  |')
    expect(type('  if (x) {|', 'Enter')).toBe('  if (x) {\n    |')
    expect(type('  {|}', 'Enter')).toBe('  {\n    |\n  }')
    expect(type('next:|', 'Enter', 'asm')).toBe('next:\n|')
  })
  it('closes brackets and types over the one it added', () => {
    expect(type('f|', '(')).toBe('f(|)')
    expect(type('f(|)', ')')).toBe('f()|')
    expect(type('f|x', '(')).toBeNull()
  })
  it('a closing brace on a blank line jumps to the one added earlier', () => {
    expect(type('{\n  a\n  |\n}', '}', 'js', { owed: 1 })).toBe('{\n  a\n}|')
  })
})

describe('highlighter', () => {
  const kinds = (src: string, lang: 'js' | 'asm' | 'sql') => tokens(src, lang)[0].filter(([k]) => k).map(([k, w]) => `${k}:${w}`)
  it('reads JavaScript', () => {
    expect(kinds("const a = f('x', 2) // n", 'js')).toEqual(['kw:const', 'id:a', 'op:=', 'fn:f', 'op:(', "st:'x'", 'op:,', 'nu:2', 'op:)', 'cm:// n'])
  })
  it('reads x86 registers, labels and comments, in any case', () => {
    expect(kinds('again: MOV eax, 0 ; go', 'asm')).toEqual(['fn:again', 'op::', 'kw:MOV', 'rg:eax', 'op:,', 'nu:0', 'cm:; go'])
  })
  it('reads SQL keywords in any case and -- comments', () => {
    expect(kinds('SELECT COUNT(*) -- x', 'sql')).toEqual(['kw:SELECT', 'kw:COUNT', 'op:(', 'op:*', 'op:)', 'cm:-- x'])
  })
})
