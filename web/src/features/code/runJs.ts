/**
 * Runs a JavaScript answer in a worker that is thrown away after 1.5 seconds. The local API has no login, so the
 * worker loses every way to reach it before the answer is loaded.
 */
import type { CodeError } from './types'

export const TIMEOUT_MS = 1500
const STILL_RUNNING = 'Still running after 1.5 seconds, so Noxyn stopped it. Look for a loop that never ends.'

/** Taken off the global and every prototype under it: network, other workers, stored data, code from strings. */
const GONE = [
  'fetch', 'XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'RTCPeerConnection', 'importScripts', 'Worker', 'SharedWorker',
  'BroadcastChannel', 'indexedDB', 'caches', 'navigator', 'FontFace', 'fonts', 'eval', 'Function', 'setTimeout', 'setInterval',
]

export type JsRow = { got: string; out: string[]; err?: undefined } | { err: string; line: number; out: string[] }
export type JsRun = { res: JsRow[]; error?: undefined } | { error: CodeError }

/**
 * The first script of the worker. The answer is a second script, loaded only after the lockdown, so nothing it
 * declares can get in front of it.
 */
function boot(answerUrl: string, fn: string, inputs: unknown[][]) {
  return `(() => {
  const __load = importScripts.bind(self), __post = postMessage.bind(self), __json = JSON.stringify, __str = String, __own = Object.prototype.hasOwnProperty, __up = Object.getPrototypeOf, __def = Object.defineProperty
  for (const name of ${JSON.stringify(GONE)}) {
    for (let o = self; o; o = __up(o)) if (__own.call(o, name)) delete o[name]
    __def(self, name, { value: undefined, writable: false, configurable: false })
  }
  // The way to send a result goes too. No placeholder: an answer may have a function of its own by that name.
  for (let o = self; o; o = __up(o)) if (__own.call(o, 'postMessage')) delete o.postMessage
  for (const f of [function () {}, async function () {}, function* () {}, async function* () {}]) __def(__up(f), 'constructor', { value: undefined })
  const __line = (e) => { const m = /:(\\d+):\\d+\\)?$/m.exec(e.stack || ''); return m ? m[1] - 1 : 0 }
  __load(${JSON.stringify(answerUrl)})
  __post(${JSON.stringify(inputs)}.map((a) => {
    const out = []
    console.log = (...x) => out.push(x.join(' '))
    try { const g = ${fn}(...a), s = __json(g); return { got: s === undefined ? (typeof g === 'function' ? '[function]' : __str(g)) : s, out } }
    catch (e) { return { err: e.name + ': ' + e.message, line: __line(e), out } }
  }))
})()`
}

export function runJs(src: string, fn: string, inputs: unknown[][]): Promise<JsRun> {
  // import() is syntax, so it cannot be deleted. Without eval the word has to be in the source.
  const lines = src.split('\n')
  const banned = lines.findIndex((l) => /\bimport\b/.test(l))
  if (banned >= 0) return Promise.resolve({ error: { line: banned, msg: 'import is switched off in answers.' } })

  return new Promise((done) => {
    const blob = (text: string) => URL.createObjectURL(new Blob([text], { type: 'text/javascript' }))
    const answer = blob(src)
    const url = blob(boot(answer, fn, inputs))
    const worker = new Worker(url)
    const end = (run: JsRun) => {
      clearTimeout(timer)
      worker.terminate()
      URL.revokeObjectURL(url)
      URL.revokeObjectURL(answer)
      done(run)
    }
    const timer = setTimeout(() => end({ error: { line: 0, msg: STILL_RUNNING } }), TIMEOUT_MS)
    worker.onmessage = (e) => end({ res: e.data as JsRow[] })
    worker.onerror = (e) => {
      e.preventDefault()
      end({ error: { line: Math.max(0, Math.min((e.lineno || 1) - 1, lines.length - 1)), msg: e.message.replace('Uncaught ', '').replace("Failed to execute 'importScripts' on 'WorkerGlobalScope': ", '') } })
    }
  })
}
