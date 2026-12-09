import { useMemo, useState } from 'react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import type { Components } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import 'katex/dist/katex.min.css'
import { MermaidBlock } from './MermaidBlock'
import { SPOILER_CLASS, remarkSpoiler } from './remarkSpoiler'
import './notes.css'
import './highlight.css'

const REHYPE = [[rehypeKatex, { throwOnError: false }], [rehypeHighlight, { ignoreMissing: true }]] as never

interface HastLike {
  type?: string
  value?: string
  tagName?: string
  properties?: { className?: string[] }
  children?: HastLike[]
}

function hastText(node: HastLike): string {
  if (node.type === 'text') return node.value ?? ''
  return (node.children ?? []).map(hastText).join('')
}

function Spoiler({ children }: { children?: ReactNode }) {
  const [shown, setShown] = useState(false)
  return (
    <button
      type="button"
      className="md-spoiler"
      aria-expanded={shown}
      aria-label={shown ? undefined : 'Hidden answer, press to reveal'}
      onClick={() => setShown(true)}
    >
      <span className="md-spoiler__text" aria-hidden={!shown}>
        {children}
      </span>
    </button>
  )
}

const components: Components = {
  span({ node: _node, className, children, ...rest }: ComponentPropsWithoutRef<'span'> & { node?: unknown }) {
    if (className?.split(' ').includes(SPOILER_CLASS)) return <Spoiler>{children}</Spoiler>
    return (
      <span className={className} {...rest}>
        {children}
      </span>
    )
  },
  pre({ node, children, ...rest }: ComponentPropsWithoutRef<'pre'> & { node?: HastLike }) {
    const code = node?.children?.[0]
    if (code?.tagName === 'code' && code.properties?.className?.includes('language-mermaid')) {
      return <MermaidBlock code={hastText(code).trim()} />
    }
    return <pre {...rest}>{children}</pre>
  },
  table({ node: _node, children, ...rest }: ComponentPropsWithoutRef<'table'> & { node?: unknown }) {
    return (
      <div className="md-table-wrap" tabIndex={0} role="region" aria-label="Table">
        <table {...rest}>{children}</table>
      </div>
    )
  },
}

/**
 * Renders note Markdown: GFM, KaTeX math, highlighted code, lazy Mermaid. Raw HTML is not
 * enabled (no rehype-raw), so note content cannot inject markup. `review` blurs `||text||`.
 */
export function MarkdownView({ source, review = false }: { source: string; review?: boolean }) {
  const remarkPlugins = useMemo(() => (review ? [remarkGfm, remarkMath, remarkSpoiler] : [remarkGfm, remarkMath]), [review])
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={remarkPlugins} rehypePlugins={REHYPE} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  )
}
