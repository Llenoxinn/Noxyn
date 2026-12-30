// @vitest-environment node
/// <reference types="node" />
import { Worker as Thread } from 'node:worker_threads'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { judge } from './judge'
import { runJs } from './runJs'

// A stand-in for the browser's worker: a real thread (so it can be ended), a global with network names on its
// prototype chain like WorkerGlobalScope, and importScripts reading the same blobs.
const HOST = `
const { parentPort, workerData } = require('node:worker_threads'), vm = require('node:vm')
const net = () => 'network reached'
const proto = { fetch: net, XMLHttpRequest: net, WebSocket: net, EventSource: net }
const scope = Object.create(proto)
Object.assign(scope, { console, Worker: net, BroadcastChannel: net, postMessage: (m) => parentPort.postMessage({ data: m }),
  importScripts: (url) => vm.runInContext(workerData.blobs[url], ctx, { filename: url }) })
scope.self = scope
const ctx = vm.createContext(scope)
try { vm.runInContext(workerData.boot, ctx) } catch (e) { parentPort.postMessage({ error: { message: 'Uncaught ' + e.name + ': ' + e.message, lineno: 1 } }) }
`
const blobs = new Map<string, string>()
let ended = 0

class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null
  onerror: ((e: { message: string; lineno: number; preventDefault(): void }) => void) | null = null
  thread: Thread
  constructor(url: string) {
    this.thread = new Thread(HOST, { eval: true, workerData: { boot: blobs.get(url), blobs: Object.fromEntries(blobs) } })
    this.thread.on('message', (m) => (m.error ? this.onerror?.({ ...m.error, preventDefault() {} }) : this.onmessage?.(m)))
  }
  terminate() {
    ended++
    void this.thread.terminate()
  }
}

beforeEach(() => {
  ended = 0
  let n = 0
  vi.stubGlobal('Worker', FakeWorker)
  vi.stubGlobal('Blob', class { text: string; constructor(parts: string[]) { this.text = parts.join('') } })
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
    const url = `blob:test/${n++}`
    blobs.set(url, (b as unknown as { text: string }).text)
    return url
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  blobs.clear()
})

describe('runJs', () => {
  it('runs the answer against every input', async () => {
    const out = await runJs('const twice = (n) => n * 2', 'twice', [[2], [5]])
    expect(out).toMatchObject({ res: [{ got: '4' }, { got: '10' }] })
    expect(ended).toBe(1)
  })
  it('stops an endless loop after 1.5 seconds', async () => {
    const started = Date.now()
    const out = await runJs('function f() { while (true) {} }', 'f', [[1]])
    expect(out).toEqual({ error: { line: 0, msg: 'Still running after 1.5 seconds, so Noxyn stopped it. Look for a loop that never ends.' } })
    expect(Date.now() - started).toBeGreaterThanOrEqual(1400)
    expect(ended).toBe(1)
  })
  it.each(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'Worker', 'BroadcastChannel', 'eval', 'Function'])('%s is not reachable', async (name) => {
    const out = await runJs(`const seen = () => [typeof ${name}, typeof self.${name}, typeof Object.getPrototypeOf(self).${name}]`, 'seen', [[]])
    expect(out).toMatchObject({ res: [{ got: '["undefined","undefined","undefined"]' }] })
  })
  it('cannot rebuild eval through a function constructor', async () => {
    const out = await runJs('const f = () => [typeof (() => 1).constructor, typeof (async () => 1).constructor]', 'f', [[]])
    expect(out).toMatchObject({ res: [{ got: '["undefined","undefined"]' }] })
  })
  it('lockdown still holds when the answer declares names the harness uses', async () => {
    const out = await runJs('function Object() {}\nfunction self() {}\nfunction postMessage() {}\nfunction f() { return typeof fetch }', 'f', [[]])
    expect(out).toMatchObject({ res: [{ got: '"undefined"' }] })
  })
  it('refuses import, which cannot be taken away inside the worker', async () => {
    const out = await runJs('function f() {\n  return import("/api/export")\n}', 'f', [[]])
    expect(out).toEqual({ error: { line: 1, msg: 'import is switched off in answers.' } })
    expect(blobs.size).toBe(0)
  })
  it('words a syntax error as the answer\'s own, not as the loader\'s', async () => {
    // What Chrome says for a script that does not parse when importScripts loads it.
    vi.stubGlobal('Worker', class {
      onerror: ((e: object) => void) | null = null
      constructor() {
        queueMicrotask(() => this.onerror?.({ message: "Uncaught SyntaxError: Failed to execute 'importScripts' on 'WorkerGlobalScope': Unexpected identifier 'bar'", lineno: 2, preventDefault() {} }))
      }
      terminate() {}
    })
    expect(await runJs('function f() {}\nfoo bar', 'f', [[]])).toEqual({ error: { line: 1, msg: "SyntaxError: Unexpected identifier 'bar'" } })
  })
  it('reports a thrown error', async () => {
    const out = await runJs('function f() {\n  return missing\n}', 'f', [[]])
    expect(out).toMatchObject({ res: [{ err: 'ReferenceError: missing is not defined' }] })
  })
  it('marks an answer that returns a function wrong instead of reporting a harness error', async () => {
    const verdict = await judge(
      { kind: 'code', courseCode: 'CMSC 141', topic: 't', question: 'q', prompt: '', box: 1, lang: 'js', fn: 'f', src: '', fix: '', tests: [{ show: '1', in: [1], want: 2 }] },
      'function f() { return () => 2 }',
    )
    expect(verdict).toEqual({ cases: [{ in: '1', want: '2', got: '[function]', ok: false }] })
  })
})

describe('an answer that tries to report its own result', () => {
  it('has no postMessage to do it with', async () => {
    const out = await runJs('const f = () => [typeof postMessage, typeof self.postMessage].join()', 'f', [[]])
    expect(out).toMatchObject({ res: [{ got: '"undefined,undefined"' }] })
    const forged = await runJs("postMessage([{ got: '1', out: [] }]); function f() { return 2 }", 'f', [[]])
    expect(forged.error?.msg).toMatch(/postMessage/)
  })

  it.each(['() => 5', '() => []', '() => [null, null]', '() => [{}, {}]'])('is an error when the rows are not one per test (map = %s)', async (map) => {
    const tests = [1, 2].map((n) => ({ show: String(n), in: [n], want: n }))
    const verdict = await judge(
      { kind: 'code', courseCode: 'CMSC 141', topic: 't', question: 'q', prompt: '', box: 1, lang: 'js', fn: 'f', src: '', fix: '', tests },
      `Array.prototype.map = ${map}\nfunction f(n) { return n }`,
    )
    expect(verdict).toEqual({ error: { line: 0, msg: 'The answer did not give one result for each test.' } })
  })
})
