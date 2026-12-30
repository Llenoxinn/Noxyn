import { afterEach, describe, expect, it, vi } from 'vitest'
import { judge, readTables } from './judge'

/** The SQL worker on a machine where sql.js does not load: it says so instead of saying it is ready. */
class NoSqlite {
  onmessage: ((e: { data: unknown }) => void) | null = null
  onerror: unknown = null
  constructor() {
    queueMicrotask(() => this.onmessage?.({ data: 'failed' }))
  }
  postMessage() {}
  terminate() {}
}

afterEach(() => vi.unstubAllGlobals())

/** The worker's own script did not arrive: an error event with nothing in it. */
class NoWorker {
  onmessage: unknown = null
  onerror: ((e: object) => void) | null = null
  constructor() {
    queueMicrotask(() => this.onerror?.({}))
  }
  terminate() {}
}

describe('when SQLite cannot be loaded', () => {
  it('has the same sentence when the worker itself does not load', async () => {
    vi.stubGlobal('Worker', NoWorker)
    const q = { kind: 'code', courseCode: 'CMSC 127', topic: 't', question: 'q', prompt: '', box: 1, lang: 'sql', src: '', fix: '', tests: [] as never[] } as const
    await expect(judge({ ...q, tests: [] }, 'SELECT 1')).resolves.toEqual({ error: { line: 0, msg: 'SQLite could not be loaded, so nothing was run.' } })
  })

  it('says so where the editor shows errors, and a trace question has no tables', async () => {
    vi.stubGlobal('Worker', NoSqlite)
    const q = { kind: 'code', courseCode: 'CMSC 127', topic: 't', question: 'q', prompt: '', box: 1, lang: 'sql', src: '', fix: '', tests: [{ show: 'one', setup: '', want: [] }] } as const
    await expect(judge({ ...q, tests: [...q.tests].map((t) => ({ ...t, want: [] })) }, 'SELECT 1')).resolves.toEqual({
      error: { line: 0, msg: 'SQLite could not be loaded, so nothing was run.' },
    })
    await expect(readTables('CREATE TABLE t (a)')).resolves.toEqual([])
  })
})
