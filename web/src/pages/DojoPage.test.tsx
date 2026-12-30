import { QueryClientProvider } from '@tanstack/react-query'
import { configure, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'
import type { DojoCheckIn, DojoDay, DojoItem } from '../features/dojo/dojoApi'
import { CommandsProvider } from '../shell/commands'
import { DojoPage } from './DojoPage'

configure({ asyncUtilTimeout: 8000 })

const item = (over: Partial<DojoItem>): DojoItem => ({
  id: 'natas-0', kind: 'challenge', category: 'web', platform: 'OverTheWire', title: 'Natas 0', url: 'https://overthewire.org/natas0', rung: 1, difficulty: 2,
  estMinutes: 10, requires: [], learn: 'Read the page source.', warnings: [], writeupUrl: null, forItem: null, pairs: [], verified: 'verified', checkedAt: '2026-12-19', source: 'seed', ...over,
})
const checkIn = (itemId: string): DojoCheckIn => ({ id: 7, itemId, date: '2026-12-22', status: 'solved', learned: 'x', stuck: null, minutes: 5, noteId: null, createdAt: '' })

let today: unknown
let reroll: unknown
let calls: { url: string; method: string; body: unknown }[]

const day = (): DojoDay => ({
  date: '2026-12-22', mode: 'solve', category: 'web', rerollUsed: false, blockedBy: [],
  items: [
    { slot: 'challenge', order: 0, item: item({ id: 'n0', title: 'Natas 0' }), checkIn: null },
    { slot: 'writeup', order: 1, item: item({ id: 'n11', title: 'Natas 11', writeupUrl: 'https://example.com/wu', warnings: ['untrusted-binary'] }), checkIn: null },
  ],
})

beforeEach(() => {
  calls = []
  today = day()
  reroll = undefined
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : undefined })
      if (url === '/api/dojo/checkins') today = { ...day(), items: day().items.map((i) => (i.item.id === 'n0' ? { ...i, checkIn: checkIn('n0') } : i)) }
      const data =
        url === '/api/dojo/today' && method === 'GET' ? today
          : url === '/api/dojo/stats' ? { streak: 12, rungs: [{ category: 'web', solved: 3, total: 41 }], heatmap: [], platforms: [{ platform: 'OverTheWire', solved: 3, attempted: 0, stuck: 0 }] }
            : url.startsWith('/api/dojo/techniques') ? [{ checkInId: 1, itemId: 'a', title: 'format-string-1', platform: 'picoCTF', category: 'pwn', kind: 'challenge', url: 'https://example.com/f', text: 'Seventh argument.', date: '2027-03-04' }]
              : url.startsWith('/api/dojo/items') ? [] : url === '/api/dojo/checkins' ? checkIn('n0') : (reroll ?? day())
      return Promise.resolve(new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

const renderPage = () =>
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>
          <CommandsProvider>
            <DojoPage />
          </CommandsProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

describe('DojoPage', () => {
  it('shows the streak, the rack and the latest moves from the API', async () => {
    renderPage()
    expect(await screen.findByText('18 more and the belt changes')).toBeInTheDocument()
    expect(screen.getByText('3 solves, longer plaques were harder')).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Solved challenges per category' })).toHaveTextContent('Web3 of 41')
    expect(await screen.findByText('format-string-1, Pwn, 4 Mar')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'today/web' })).toBeInTheDocument()
    expect(screen.getByText('0 of 2 checked in')).toBeInTheDocument()
  })

  it('checks in with a reflection and keeps the keyboard on the row', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('0 of 2 checked in')
    await new Promise((r) => setTimeout(r, 500))
    await user.click(screen.getByRole('button', { name: 'Check in: Natas 0' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Write one line on what you learned.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('What I learned'), 'View source')
    await user.type(screen.getByLabelText('Minutes spent'), '5')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.find((c) => c.url === '/api/dojo/checkins')?.body).toEqual({ itemId: 'n0', status: 'solved', learned: 'View source', minutes: 5 }))
    expect(await screen.findByText('Bow. That one is on the rack.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save as note' })).toBeInTheDocument()
    const row = screen.getByRole('article', { name: 'Natas 0' })
    expect(row).toHaveClass('isdone')
    // The page is still reachable once the buttons are gone.
    expect(within(row).getByRole('link', { name: /Natas 0/ })).toHaveAttribute('href', 'https://overthewire.org/natas0')
    await waitFor(() => expect(row).toHaveFocus())
  })

  it('links a two-strikes item to its writeup, warning first, and rerolls', async () => {
    const user = userEvent.setup()
    renderPage()
    const link = await screen.findByRole('link', { name: /Open writeup: Natas 11/ })
    expect(link).toHaveAttribute('href', 'https://example.com/wu')
    await user.click(link)
    expect(screen.getByText(/Untrusted binary\. Run it only in your VM/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Reroll: Natas 0' }))
    await waitFor(() => expect(calls.find((c) => c.url === '/api/dojo/today/reroll')?.body).toEqual({ itemId: 'n0' }))
  })

  it('keeps the keyboard on the item that took the rerolled one\u2019s place', async () => {
    const user = userEvent.setup()
    renderPage()
    const button = await screen.findByRole('button', { name: 'Reroll: Natas 0' })
    today = { ...day(), rerollUsed: true, items: [{ slot: 'challenge', order: 0, item: item({ id: 'n1', title: 'Natas 1' }), checkIn: null }, day().items[1]] }
    reroll = today
    await user.click(button)
    await waitFor(() => expect(screen.getByRole('article', { name: 'Natas 1' })).toHaveFocus())
    expect(screen.getByText(/reroll is used/)).toBeInTheDocument()
  })

  it('asks for a mode before the set exists', async () => {
    today = { pending: true, suggestedCategory: 'pwn' }
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Learn' }))
    await user.click(screen.getByRole('button', { name: 'Start today' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ mode: 'learn' }))
  })

  it('shows the finished state once every item is checked in, with the catalog still reachable', async () => {
    today = { ...day(), items: day().items.map((i) => ({ ...i, checkIn: checkIn(i.item.id) })) }
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Hands off the keyboard.' })).toBeInTheDocument()
    expect(screen.getByText('All two done. The next set opens at midnight.')).toBeInTheDocument()
    expect(screen.queryByText('2 of 2 checked in')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Catalog' }))
    expect(await screen.findByText(/No items match/)).toBeInTheDocument()
    await waitFor(() => expect(calls.some((c) => c.url === '/api/dojo/items?category=web')).toBe(true))
  })

  it('keeps the record behind the rack', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Record' }))
    expect(await screen.findByRole('rowheader', { name: 'OverTheWire' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Check-in days in the last 26 weeks/ })).toBeInTheDocument()
  })
})
