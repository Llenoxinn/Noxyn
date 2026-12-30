import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Loading } from '../../nx/icons'
import { errorText, filesKey, pageUrl, usePageText } from './api'
import type { Highlight, PageText, StoredFile } from './api'

export interface Picked {
  text: string
  /** x, y, width, height quadruples, each a fraction of the page. */
  position: number[]
}

const MAX_BOXES = 100
const clamp = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000

/** What is selected on the page: the words, and one box per line of them. */
function read(layer: HTMLElement, selection: Selection | null): Picked | null {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  const page = layer.getBoundingClientRect()
  const words: string[] = []
  const position: number[] = []
  for (const span of layer.querySelectorAll('span')) {
    const node = span.firstChild
    if (!node || !range.intersectsNode(node)) continue
    const part = document.createRange()
    part.setStart(node, node === range.startContainer ? range.startOffset : 0)
    part.setEnd(node, node === range.endContainer ? range.endOffset : (node.textContent?.length ?? 0))
    const text = part.toString()
    if (!text.trim()) continue
    words.push(text.trim())
    const box = part.getBoundingClientRect?.()
    if (box && page.width && position.length < MAX_BOXES * 4) {
      position.push(clamp((box.left - page.left) / page.width), clamp((box.top - page.top) / page.height), clamp(box.width / page.width), clamp(box.height / page.height))
    } else if (!page.width) {
      position.push(Number(span.dataset.x), Number(span.dataset.y), Number(span.dataset.w), Number(span.dataset.h))
    }
  }
  return words.length ? { text: words.join(' '), position } : null
}

/** Invisible words over the picture, placed and stretched to match it, so they can be selected like a real page. */
function TextLayer({ lines, onPick }: { lines: PageText['lines']; onPick: (picked: Picked | null) => void }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const layer = ref.current!
    const fit = () => {
      for (const span of layer.querySelectorAll('span')) {
        const width = span.offsetWidth
        if (width) span.style.transform = `scaleX(${(Number(span.dataset.w) * layer.clientWidth) / width})`
      }
    }
    fit()
    if (!window.ResizeObserver) return
    const watcher = new ResizeObserver(fit)
    watcher.observe(layer)
    return () => watcher.disconnect()
  }, [lines])

  useEffect(() => {
    // A click elsewhere empties the selection; the words picked stay until others are picked on the page.
    const changed = () => {
      const picked = ref.current && read(ref.current, document.getSelection())
      if (picked) onPick(picked)
    }
    document.addEventListener('selectionchange', changed)
    return () => document.removeEventListener('selectionchange', changed)
  }, [onPick])

  return (
    <div className="page-text" ref={ref}>
      {lines.map((l, i) => (
        <span key={i} data-x={l.x} data-y={l.y} data-w={l.w} data-h={l.h} style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%`, fontSize: `${l.h * 100}cqh` }}>
          {l.text}
        </span>
      ))}
    </div>
  )
}

export function Page({ file, page, highlights, onPick }: { file: StoredFile; page: number; highlights: Highlight[]; onPick: (picked: Picked | null) => void }) {
  const qc = useQueryClient()
  const text = usePageText(file, page)
  const [shown, setShown] = useState(false)
  const [failed, setFailed] = useState(false)
  function drawn() {
    setShown(true)
    // The API counts the pages of an uncounted PDF when it draws one: ask again, so the stepper appears.
    if (file.pageCount === null) void qc.invalidateQueries({ queryKey: filesKey })
  }
  const size = text.data?.width ? `${text.data.width} / ${text.data.height}` : undefined

  if (failed) {
    return (
      <article className="paperp">
        <p role="alert">{text.isError ? errorText(text.error, 'This page could not be drawn.') : 'This page could not be drawn.'}</p>
      </article>
    )
  }

  return (
    <article className="paperp page-img" style={{ aspectRatio: size }}>
      {!shown && <Loading />}
      <img src={pageUrl(file, page)} alt={`${file.name}, page ${page}`} onLoad={drawn} onError={() => setFailed(true)} />
      {highlights
        .filter((h) => h.page === page)
        .flatMap((h) =>
          Array.from({ length: h.position.length / 4 }, (_, i) => {
            const [x, y, w, height] = h.position.slice(i * 4, i * 4 + 4)
            return <mark key={`${h.id}-${i}`} aria-hidden="true" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${height * 100}%` }} />
          }),
        )}
      {text.data?.lines && <TextLayer lines={text.data.lines} onPick={onPick} />}
    </article>
  )
}
