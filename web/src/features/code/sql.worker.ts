/** Runs SQL off the page, so a query that never ends can be stopped. */
import initSqlJs from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url'
import { runSqlCases, tablesOf } from './sqlRun'
import type { SqlTest } from './types'

const ready = initSqlJs({ locateFile: () => wasmUrl })
ready.then(
  () => self.postMessage('ready'),
  () => self.postMessage('failed'),
)

export type SqlJob = { setup: string } | { src: string; tests: SqlTest[]; ordered?: boolean }

self.onmessage = async (e: MessageEvent<SqlJob>) => {
  const SQL = await ready
  self.postMessage('setup' in e.data ? tablesOf(SQL, e.data.setup) : runSqlCases(SQL, e.data.src, e.data.tests, e.data.ordered))
}
