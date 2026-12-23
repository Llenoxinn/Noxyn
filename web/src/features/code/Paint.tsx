/** The coloured code and its minimap: the prototype's paintCode() and minimap(). */
import type { CodeError, Lang } from './types'
import { tokens } from './highlight'

export function Paint({ src, lang, current, error }: { src: string; lang: Lang; current: number; error?: CodeError | null }) {
  return tokens(src, lang).map((line, i) => {
    const bad = error?.line === i
    const cls = [i === current && 'cur', bad && 'bad'].filter(Boolean).join(' ')
    return (
      <div key={i} className={cls || undefined}>
        {line.length === 0 ? ' ' : line.map(([kind, word], j) => (kind ? <span key={j} className={`k-${kind}`}>{word}</span> : word))}
        {bad && <em>{error.msg}</em>}
      </div>
    )
  })
}

export function Minimap({ src, lang }: { src: string; lang: Lang }) {
  const lines = tokens(src, lang)
  return (
    <svg className="mmap" viewBox={`0 0 48 ${Math.max(60, lines.length * 3)}`} preserveAspectRatio="xMinYMin meet" aria-hidden="true">
      {lines.map((line, y) => {
        let x = 0
        return line.map(([kind, word], j) => {
          const at = x
          x += word.length
          return kind ? <rect key={`${y}-${j}`} className={`k-${kind}`} x={at} y={y * 3} width={word.length} height="1.7" /> : null
        })
      })}
    </svg>
  )
}
