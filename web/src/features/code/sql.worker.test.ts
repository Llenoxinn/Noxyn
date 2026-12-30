import { describe, expect, it, vi } from 'vitest'

vi.mock('sql.js', () => ({ default: () => Promise.reject(new Error('no wasm')) }))

describe('sql.worker', () => {
  it('reports that SQLite did not load', async () => {
    const postMessage = vi.fn()
    vi.stubGlobal('self', { postMessage })
    await import('./sql.worker')
    await vi.waitFor(() => expect(postMessage).toHaveBeenCalledWith('failed'))
    expect(postMessage).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })
})
