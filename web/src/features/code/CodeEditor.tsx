/** The prototype's editor(): a textarea over painted lines. Read-only for trace questions. */
import { useEffect, useRef, useState } from 'react'
import { editKey } from './editorKeys'
import { LANG } from './highlight'
import { Minimap, Paint } from './Paint'
import type { CodeError, Lang } from './types'

interface Props {
  lang: Lang
  src: string
  name?: string
  /** The line a read-only trace is at. */
  line?: number
  error?: CodeError | null
  /** Without these the editor is read-only. */
  onChange?: (src: string) => void
  onRun?: (src: string) => Promise<void>
}

export function CodeEditor({ lang, src, name, line: at = -1, error, onChange, onRun }: Props) {
  const readOnly = !onChange
  const [caret, setCaret] = useState({ line: 0, column: 0 })
  const [busy, setBusy] = useState(false)
  const ta = useRef<HTMLTextAreaElement>(null)
  const owed = useRef(0)
  const free = useRef(false)
  const line = readOnly ? at : caret.line
  const count = src.split('\n').length
  const L = LANG[lang]

  // The box grows with the text, one 24px line each.
  useEffect(() => {
    if (ta.current) ta.current.style.height = `${count * 24}px`
  }, [count])

  function moved() {
    const el = ta.current!
    const before = el.value.slice(0, el.selectionStart).split('\n')
    setCaret({ line: before.length - 1, column: before.at(-1)!.length })
  }

  async function run() {
    if (!onRun || busy) return
    setBusy(true)
    try {
      await onRun(ta.current!.value)
    } finally {
      setBusy(false)
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      void run()
      return
    }
    if (e.key === 'Escape') {
      free.current = true
      return
    }
    const el = e.currentTarget
    const edit = editKey({ value: el.value, start: el.selectionStart, end: el.selectionEnd, key: e.key, lang, owed: owed.current, free: free.current, shift: e.shiftKey, ctrl: e.ctrlKey })
    if (!edit) return
    e.preventDefault()
    owed.current = edit.owed
    if (edit.text || edit.to > edit.from) {
      el.setSelectionRange(edit.from, edit.to)
      // insertText keeps Ctrl Z working; where it is missing, change the text directly.
      if (!document.execCommand?.('insertText', false, edit.text)) {
        el.setRangeText(edit.text, edit.from, edit.to, 'end')
        onChange!(el.value)
      }
    }
    el.setSelectionRange(edit.caret, edit.caret)
    moved()
  }

  return (
    <div className={['ed', readOnly && 'ro', busy && 'busy'].filter(Boolean).join(' ')}>
      <header className="ed-top">
        <span className="ed-tab">
          {name ?? L.f}
          <i />
        </span>
        <span className="ed-sp" />
        {!readOnly && (
          <button type="button" className="ed-lang" aria-pressed="true">
            {L.n}
          </button>
        )}
        {onRun && (
          <button type="button" className="ed-run" disabled={busy} onClick={() => void run()}>
            <svg viewBox="0 0 12 12" width="13" height="13" aria-hidden="true">
              <path fill="currentColor" d="M2 .8 11 6l-9 5.2z" />
            </svg>
            Run <kbd>Ctrl Enter</kbd>
          </button>
        )}
      </header>
      <div className="ed-body">
        <div className="ed-gut" aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={[i === line && 'on', error?.line === i && 'bad'].filter(Boolean).join(' ')}>
              {i + 1}
            </span>
          ))}
        </div>
        <div className="ed-code" tabIndex={readOnly ? 0 : undefined} role={readOnly ? 'region' : undefined} aria-label={readOnly ? `${L.n} code` : undefined}>
          <div className="ed-paint" aria-hidden={!readOnly || undefined}>
            <Paint src={src} lang={lang} current={line} error={error} />
          </div>
          {!readOnly && (
            <textarea
              ref={ta}
              className="ed-in"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              aria-label={`Your ${L.n} code. Press Escape, then Tab, to leave.`}
              value={src}
              onChange={(e) => {
                onChange(e.target.value)
                moved()
              }}
              onClick={moved}
              onKeyUp={moved}
              onFocus={() => {
                free.current = false
              }}
              onKeyDown={onKeyDown}
            />
          )}
        </div>
        <div className="ed-map">
          <Minimap src={src} lang={lang} />
        </div>
      </div>
      <footer className="ed-foot">
        <span className="ed-pos">
          Line {caret.line + 1}, column {caret.column + 1}
        </span>
        <span>Spaces: {lang === 'asm' ? 8 : 2}</span>
        <span>{L.n}</span>
      </footer>
    </div>
  )
}
