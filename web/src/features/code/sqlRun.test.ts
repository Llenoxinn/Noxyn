// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import initSqlJs from 'sql.js'
import type { SqlJsStatic } from 'sql.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { runSqlCases, tablesOf } from './sqlRun'

let SQL: SqlJsStatic
beforeAll(async () => {
  const wasm = readFileSync(createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'))
  SQL = await initSqlJs({ wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer })
})

const setup = "CREATE TABLE t (n INTEGER, s TEXT); INSERT INTO t VALUES (2, 'b'), (1, 'a');"
const test = { setup, show: 'two rows', want: [[1, 'a'], [2, 'b']] }

describe('runSqlCases', () => {
  it('compares rows, in any order unless the question asks for one', () => {
    expect(runSqlCases(SQL, 'SELECT n, s FROM t', [test])).toEqual({ cases: [{ in: 'two rows', want: '[[1,"a"],[2,"b"]]', got: '[[2,"b"],[1,"a"]]', ok: true }] })
    expect(runSqlCases(SQL, 'SELECT n, s FROM t', [test], true)).toMatchObject({ cases: [{ ok: false }] })
    expect(runSqlCases(SQL, 'SELECT n, s FROM t ORDER BY n', [test], true)).toMatchObject({ cases: [{ ok: true }] })
    expect(runSqlCases(SQL, 'SELECT n, s FROM t WHERE n = 1', [test])).toMatchObject({ cases: [{ ok: false }] })
  })
  it('starts from a fresh database every time', () => {
    const count = { setup, show: 'count', want: [[2]] }
    runSqlCases(SQL, 'DELETE FROM t', [count])
    expect(runSqlCases(SQL, 'SELECT COUNT(*) FROM t', [count, count])).toMatchObject({ cases: [{ ok: true }, { ok: true }] })
  })
  it('points at the line of a mistake when SQLite names the word', () => {
    expect(runSqlCases(SQL, 'SELECT n\nFRMO t', [test])).toEqual({ error: { line: 1, msg: expect.stringContaining('syntax error') } })
    expect(runSqlCases(SQL, '  ', [test])).toEqual({ error: { line: 0, msg: 'Type a query first.' } })
  })
})

describe('tablesOf', () => {
  it('lists each table a setup makes, NULLs spelled out, empty ones with their headings', () => {
    expect(tablesOf(SQL, "CREATE TABLE a (id INTEGER, note TEXT); INSERT INTO a VALUES (1, NULL); CREATE TABLE b (x);")).toEqual([
      ['a', ['id', 'note'], [['1', 'NULL']]],
      ['b', ['x'], []],
    ])
    expect(tablesOf(SQL, 'CREATE TABLE (')).toEqual([])
  })
})
