/** The prototype's small highlighter: one line in, its coloured pieces out. */
import type { Lang } from './types'

export const LANG: Record<Lang, { n: string; f: string; c: string; kw: string }> = {
  js: { n: 'JavaScript', f: 'accepts.js', c: '//', kw: 'function return let const var if else for while of in new true false null break continue' },
  asm: { n: 'x86', f: 'sum.asm', c: ';', kw: 'mov add sub inc dec cmp jmp je jne jz jnz jg jge jl jle loop imul xor and or test push pop nop ret' },
  sql: { n: 'SQL', f: 'query.sql', c: '--', kw: 'select from where group by order having join left right inner on as and or not null count sum avg min max distinct insert into values create table limit' },
}

export type Kind = '' | 'cm' | 'st' | 'nu' | 'kw' | 'rg' | 'fn' | 'id' | 'op'
export type Token = [Kind, string]

export function tokens(src: string, lang: Lang): Token[][] {
  const L = LANG[lang]
  const kw = new Set(L.kw.split(' '))
  const cm = L.c.replace(/[/\-*]/g, '\\$&')
  const re = new RegExp(`(${cm}.*)|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*')|\\b(\\d+(?:\\.\\d+)?|0x[\\da-f]+)\\b|([A-Za-z_]\\w*)|(\\s+)|(.)`, 'gi')
  return src.split('\n').map((l) =>
    [...l.matchAll(re)].map((m): Token => {
      const w = m[0]
      if (m[1]) return ['cm', w]
      if (m[2]) return ['st', w]
      if (m[3]) return ['nu', w]
      if (m[4]) {
        if (kw.has(lang === 'sql' || lang === 'asm' ? w.toLowerCase() : w)) return ['kw', w]
        if (lang === 'asm' && /^e?(ax|bx|cx|dx|si|di)$/i.test(w)) return ['rg', w]
        const next = l.slice(m.index + w.length)
        return [/^\s*\(/.test(next) || (lang === 'asm' && /^:/.test(next)) ? 'fn' : 'id', w]
      }
      return [m[5] ? '' : 'op', w]
    }),
  )
}
