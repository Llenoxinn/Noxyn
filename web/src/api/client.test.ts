import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, queryString } from './client'

afterEach(() => vi.unstubAllGlobals())

describe('queryString', () => {
  it('skips empty values', () => {
    expect(queryString({ courseCode: 'ARTS 1', status: undefined, q: '' })).toBe('?courseCode=ARTS+1')
    expect(queryString({})).toBe('')
  })
})

describe('api', () => {
  it('returns parsed JSON and sends a JSON body', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json({ id: 1 }, { status: 201 })))
    vi.stubGlobal('fetch', fetchMock)
    await expect(api('/tasks', { method: 'POST', body: { title: 'x' } })).resolves.toEqual({ id: 1 })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/tasks',
      expect.objectContaining({ method: 'POST', body: '{"title":"x"}' }),
    )
  })

  it('returns undefined for 204', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))))
    await expect(api('/tasks/1', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it('throws ApiError carrying ValidationProblemDetails on 400', async () => {
    const problem = { title: 'One or more validation errors occurred.', status: 400, errors: { Title: ['Required'] } }
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json(problem, { status: 400 }))))
    const error = await api('/tasks', { method: 'POST', body: {} }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(400)
    expect((error as ApiError).problem).toEqual(problem)
    expect((error as ApiError).fieldErrors).toEqual({ Title: 'Required' })
  })

  it('throws ApiError with null problem on empty 404', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(null, { status: 404 }))))
    const error = await api('/tasks/9').catch((e: unknown) => e)
    expect((error as ApiError).status).toBe(404)
    expect((error as ApiError).problem).toBeNull()
  })
})
