/** The prototype's "API down" mode: when the app on this computer does not answer, say so instead of the page. */
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { State } from '../nx/State'
import { unreachable } from './unreachable'

/** "Run start.ps1 and this page wakes up by itself": how often it looks. */
const LOOK_MS = 5000

export function Asleep({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  // Every query the API did not answer, by hash. A retry clears a query's error, so it is remembered here until it succeeds.
  const [unanswered] = useState(() => new Set<string>())
  const [{ failing, asleep }, setLook] = useState({ failing: false, asleep: false })

  useEffect(() => {
    const cache = qc.getQueryCache()
    return cache.subscribe((event) => {
      const hash = event.query.queryHash
      if (event.type === 'removed') unanswered.delete(hash)
      else if (event.type !== 'updated') return
      else if (event.action.type === 'error' && unreachable(event.action.error)) unanswered.add(hash)
      else if (event.action.type === 'error' || (event.action.type === 'success' && !event.action.manual)) unanswered.delete(hash)
      else return
      // Asleep only with nothing to show: a page that already has its data keeps it.
      const asleep = [...unanswered].some((h) => cache.get(h)?.state.data === undefined)
      setLook({ failing: unanswered.size > 0, asleep })
    })
  }, [qc, unanswered])

  // Fetches what has nothing to show, and what is showing old data.
  const wake = useCallback(
    () => void qc.refetchQueries({ predicate: (q) => q.state.fetchStatus === 'idle' && (q.state.data === undefined || unanswered.has(q.queryHash)) }),
    [qc, unanswered],
  )
  useEffect(() => {
    if (!failing) return
    const id = window.setInterval(wake, LOOK_MS)
    return () => window.clearInterval(id)
  }, [failing, wake])

  // The page stays mounted, only out of sight, so nothing typed into it is thrown away.
  return (
    <>
      {asleep && <State kind="asleep" on={[wake]} />}
      <div hidden={asleep}>{children}</div>
    </>
  )
}
