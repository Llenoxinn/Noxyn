/** What a key does in the code editor (the prototype's onkeydown), as a change to the text. */
import type { Lang } from './types'

export interface KeyState {
  value: string
  start: number
  end: number
  key: string
  lang: Lang
  /** Closing braces the editor added that have not been typed over yet. */
  owed: number
  /** Escape was pressed: Tab leaves the editor. */
  free: boolean
  shift: boolean
  ctrl: boolean
}

export interface Edit {
  /** Replace value[from, to] with text, then put the caret at `caret`. */
  from: number
  to: number
  text: string
  caret: number
  owed: number
}

/** The edit for this key, or null to let the browser do its usual thing. */
export function editKey({ value, start, end, key, lang, owed, free, shift, ctrl }: KeyState): Edit | null {
  const tab = lang === 'asm' ? '        ' : '  '
  const put = (text: string, caret = start + text.length, more = 0): Edit => ({ from: start, to: end, text, caret, owed: owed + more })
  const none = start === end

  if (key === 'Tab') return free || shift ? null : put(tab)
  if (key === 'Enter') {
    const line = value.slice(0, start).split('\n').at(-1)!
    const indent = line.match(/^\s*/)![0]
    if (/\{\s*$/.test(line) && value[start] === '}') return put(`\n${indent}${tab}\n${indent}`, start + 1 + indent.length + tab.length)
    return put(`\n${indent}${/[{:]\s*$/.test(line) && lang !== 'asm' ? tab : ''}`)
  }
  // Type over the bracket we added.
  if (/^[)\]}"]$/.test(key) && none && value[start] === key) return { from: start, to: start, text: '', caret: start + 1, owed }
  if (key === '}' && owed) {
    const up = value.lastIndexOf('\n', start - 1)
    const next = value.slice(start).match(/^\s*\}/)
    if (next && up >= 0 && !value.slice(up, start).trim()) {
      const text = next[0].includes('\n') ? next[0].slice(next[0].lastIndexOf('\n')) : `\n${next[0]}`
      return { from: up, to: start + next[0].length, text, caret: up + text.length, owed: owed - 1 }
    }
  }
  const pair = ({ '(': ')', '{': '}', '[': ']', '"': '"' } as Record<string, string>)[key]
  if (pair && !ctrl && none && /^\s*$|^[)\]}]/.test(value[start] || '')) return put(key + pair, start + 1, pair === '}' ? 1 : 0)
  return null
}
