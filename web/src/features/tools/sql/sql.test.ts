// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import initSqlJs from 'sql.js'
import { describe, expect, it } from 'vitest'
import { DEFAULT_QUERY, SCHEMA_SQL, displayValue, runSql } from './sql'
import type { SqlDatabase } from './sql'

const require = createRequire(import.meta.url)

async function realDb(): Promise<SqlDatabase> {
  const wasmBinary = readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm'))
  const SQL = await initSqlJs({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) as ArrayBuffer })
  const db = new SQL.Database()
  db.run(SCHEMA_SQL)
  return db as unknown as SqlDatabase
}

describe('sample database', () => {
  it('has the seeded rows and the default query returns CMSC 127 enrollees', async () => {
    const db = await realDb()
    const count = runSql(db, 'SELECT COUNT(*) FROM enrollments')
    expect(count).toMatchObject({ ok: true })
    expect(count.ok && count.tables[0].rows[0][0]).toBe(10)
    const r = runSql(db, DEFAULT_QUERY)
    expect(r.ok && r.tables[0].rows).toHaveLength(4)
    expect(r.ok && r.tables[0].columns).toEqual(['name', 'code', 'grade'])
  })

  it('reports syntax errors instead of throwing', async () => {
    const r = runSql(await realDb(), 'SELEC nothing')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error).toMatch(/syntax error/i)
  })

  it('reports rows changed for writes and enforces foreign keys', async () => {
    const db = await realDb()
    const ok = runSql(db, "UPDATE students SET year_level = 3 WHERE id = 1")
    expect(ok.ok && ok.message).toBe('Statement ran. 1 row changed.')
    const bad = runSql(db, "INSERT INTO enrollments VALUES (99, 'CMSC 127', 1.0)")
    expect(bad.ok).toBe(false)
  })

  it('rejects an empty query and formats values', async () => {
    expect(runSql(await realDb(), '  ').ok).toBe(false)
    expect(displayValue(null)).toBe('NULL')
    expect(displayValue(1.5)).toBe('1.5')
    expect(displayValue(new Uint8Array(3))).toBe('<3 bytes>')
  })
})
