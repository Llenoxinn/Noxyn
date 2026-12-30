import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { api } from '../api/client'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'
import { Asleep } from './Asleep'
import { PageGuard } from './PageGuard'

function renderApp(path: string) {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const asleep = () => screen.queryByRole('heading', { name: 'Noxyn is asleep.' })
let answer: (url: string) => Promise<Response>

beforeEach(() => {
  localStorage.clear()
  answer = () => Promise.resolve(Response.json([]))
  vi.stubGlobal('fetch', vi.fn((url: string) => answer(String(url))))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('the API is not running', () => {
  it.each([
    ['the request never arrives', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the dev proxy answers 502', () => Promise.resolve(new Response('', { status: 502 }))],
  ])('says Noxyn is asleep when %s, and Try again brings the page back', async (_, down) => {
    answer = down
    renderApp('/apps')
    expect(await screen.findByRole('heading', { name: 'Noxyn is asleep.' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Apps' })).not.toBeInTheDocument()

    answer = () => Promise.resolve(Response.json([]))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Apps' })).toBeInTheDocument()
    expect(asleep()).not.toBeInTheDocument()
  })

  it('does not call an API that answered with an error asleep', async () => {
    answer = () => Promise.resolve(new Response('', { status: 500 }))
    renderApp('/apps')
    expect(await screen.findByRole('heading', { level: 1, name: 'Apps' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(asleep()).not.toBeInTheDocument()
  })
})

describe('what Asleep goes by', () => {
  const gone = () => Promise.resolve(new Response('', { status: 502 }))
  const ok = () => Promise.resolve(Response.json([]))
  function Ask({ path }: { path: string }) {
    const q = useQuery({ queryKey: [path], queryFn: () => api<unknown[]>(path) })
    return <p>{`${path} ${q.data ? 'loaded' : 'empty'} ${q.isError ? 'failed' : 'fine'}`}</p>
  }
  function renderAsleep(qc: QueryClient, ...paths: string[]) {
    render(
      <QueryClientProvider client={qc}>
        <Asleep>
          {paths.map((p) => (
            <Ask key={p} path={p} />
          ))}
        </Asleep>
      </QueryClientProvider>,
    )
  }

  it('stays asleep when another query then fails some other way', async () => {
    const qc = createQueryClient(false)
    let fail = () => {}
    answer = (url) => (url.endsWith('/a') ? gone() : new Promise((r) => void (fail = () => r(new Response('', { status: 500 })))))
    renderAsleep(qc, '/a', '/b')
    expect(await screen.findByRole('heading', { name: 'Noxyn is asleep.' })).toBeInTheDocument()
    fail()
    await screen.findByText('/b empty failed')
    expect(asleep()).toBeInTheDocument()
  })

  it('fetches what failed with old data again once the API answers', async () => {
    const qc = createQueryClient(false)
    answer = ok
    renderAsleep(qc, '/a')
    await screen.findByText('/a loaded fine')
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    answer = gone
    await act(async () => void (await qc.refetchQueries()))
    await screen.findByText('/a loaded failed')
    expect(asleep()).not.toBeInTheDocument()
    answer = ok
    await act(async () => void (await vi.advanceTimersByTimeAsync(5000)))
    expect(await screen.findByText('/a loaded fine')).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('stops looking once the API answers again', async () => {
    vi.useFakeTimers()
    answer = gone
    const qc = createQueryClient(false)
    renderAsleep(qc, '/a')
    const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
    await pass(100)
    expect(asleep()).toBeInTheDocument()
    answer = ok
    await pass(5000)
    expect(asleep()).not.toBeInTheDocument()
    const calls = vi.mocked(fetch).mock.calls.length
    const looks = vi.spyOn(qc, 'refetchQueries')
    await pass(20_000)
    expect(fetch).toHaveBeenCalledTimes(calls)
    expect(looks).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})

describe('a page that throws', () => {
  function Bomb({ armed }: { armed: boolean }) {
    if (armed) throw new Error('boom')
    return <p>the page</p>
  }

  it('says it fell apart, offers Reload and Go to Today', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    function Page() {
      const [armed, setArmed] = useState(true)
      return (
        <MemoryRouter>
          <button type="button" onClick={() => setArmed(false)}>fix</button>
          <PageGuard>
            <Bomb armed={armed} />
          </PageGuard>
        </MemoryRouter>
      )
    }
    render(<Page />)
    expect(screen.getByRole('heading', { name: 'That fell apart.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'fix' }))
    fireEvent.click(screen.getByRole('link', { name: 'Go to Today' }))
    expect(screen.getByText('the page')).toBeInTheDocument()
  })
})

describe('an address with nothing behind it', () => {
  it('shows the 404 state, and Search for it opens the search', async () => {
    renderApp('/nowhere')
    expect(await screen.findByRole('heading', { name: 'This page cut class.' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Search for it' }))
    expect(await screen.findByRole('combobox', { name: 'Search' })).toBeInTheDocument()
  })
})
