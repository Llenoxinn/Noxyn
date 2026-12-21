import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient, useClassSchedule } from './hooks'

const slot = { id: 1, courseCode: 'CMSC 141', dayOfWeek: 2, startTime: '09:00', endTime: '10:00', room: null, kind: 'lecture', startDate: null, endDate: null }

function stub(semester: () => Promise<Response>) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => (url.startsWith('/api/semester') ? semester() : Promise.resolve(Response.json([slot])))),
  )
}

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createQueryClient(false)}>{children}</QueryClientProvider>
}

afterEach(() => vi.unstubAllGlobals())

describe('useClassSchedule', () => {
  it('stays pending until the semester has loaded, then fills in its dates', async () => {
    let release!: (r: Response) => void
    stub(() => new Promise((resolve) => (release = resolve)))
    const { result } = renderHook(() => useClassSchedule(), { wrapper })

    await waitFor(() => expect(release).toBeDefined())
    // Let the schedule itself finish loading; only the semester is still out.
    await new Promise((r) => setTimeout(r, 50))
    expect(result.current.isPending).toBe(true)
    expect(result.current.data).toBeUndefined()

    release(Response.json({ startDate: '2026-01-26', endDate: '2026-05-29' }))
    await waitFor(() => expect(result.current.isPending).toBe(false))
    expect(result.current.data![0]).toMatchObject({ startDate: '2026-01-26', endDate: '2026-05-29' })
  })

  it('reports an error instead of showing classes without their end dates when the semester fails', async () => {
    stub(() => Promise.resolve(new Response('{}', { status: 500 })))
    const { result } = renderHook(() => useClassSchedule(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.data).toBeUndefined()
  })
})
