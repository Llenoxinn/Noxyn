import { useEffect, useId, useState } from 'react'
import { isDarkTheme, useTheme } from '../../lib/theme'
import { loadMermaid } from './loadMermaid'

type State = { status: 'loading' } | { status: 'ready'; svg: string } | { status: 'error'; message: string }

/** Renders one Mermaid diagram. The library is imported only when a block exists; failures show inline. */
export function MermaidBlock({ code }: { code: string }) {
  const id = 'mmd' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const { theme } = useTheme()
  const dark = isDarkTheme(theme)
  const renderKey = `${dark ? 'dark' : 'light'}:${code}`
  const [result, setResult] = useState<{ key: string; state: State } | null>(null)
  const state: State = result?.key === renderKey ? result.state : { status: 'loading' }

  useEffect(() => {
    let cancelled = false
    const setState = (next: State) => setResult({ key: renderKey, state: next })
    loadMermaid()
      .then(async (mermaid) => {
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: dark ? 'dark' : 'default',
          fontFamily: 'inherit',
        })
        const { svg } = await mermaid.render(id, code)
        if (!cancelled) setState({ status: 'ready', svg })
      })
      .catch((error: unknown) => {
        document.getElementById('d' + id)?.remove() // mermaid leaves an error node behind
        if (!cancelled) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) })
      })
    return () => {
      cancelled = true
    }
  }, [code, dark, id, renderKey])

  if (state.status === 'error') {
    return (
      <div className="md-mermaid md-mermaid--error" role="alert">
        <strong>Diagram could not be rendered.</strong>
        <pre>{state.message}</pre>
      </div>
    )
  }
  if (state.status === 'loading') {
    return (
      <div className="md-mermaid md-mermaid--loading" aria-busy="true">
        Rendering diagram…
      </div>
    )
  }
  return <div className="md-mermaid" role="img" aria-label="Diagram" dangerouslySetInnerHTML={{ __html: state.svg }} />
}
