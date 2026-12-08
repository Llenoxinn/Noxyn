import { SCHEMA_SQL } from './sql'
import type { SqlDatabase } from './sql'

/**
 * Loads sql.js on demand (its own chunk) and opens a fresh in-memory database with the sample schema.
 * The wasm file is bundled by Vite (`?url`), so nothing is fetched from outside localhost.
 */
export async function openSampleDatabase(): Promise<SqlDatabase> {
  const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([
    import('sql.js'),
    import('sql.js/dist/sql-wasm.wasm?url'),
  ])
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const db = new SQL.Database()
  db.run(SCHEMA_SQL)
  return db as unknown as SqlDatabase
}
