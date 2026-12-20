import { QueryClientProvider } from '@tanstack/react-query'
import { configure, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { ToastProvider } from '../../components/ui'
import type { DojoDay, DojoItem } from './dojoApi'
import { DojoTodayCard } from './DojoTodayCard'

configure({ asyncUtilTimeout: 8000 })

const item = (over: Partial<DojoItem>): DojoItem => ({
  id: 'natas-0', kind: 'challenge', category: 'web', platform: 'overthewire', title: 'Natas 0', url: 'https://overthewire.org/wargames/natas/natas0.html',
  rung: 1, difficulty: 1, estMinutes: 10, requires: [], learn: 'Read the page source.', warnings: [], writeupUrl: null, forItem: null, pairs: [],
  verified: 'verified', checkedAt: '2026-12-19', source: 'seed', ...over,
})

const day: DojoDay = {
  date: '2026-12-14', mode: 'solve', category: 'forensics', rerollUsed: false, blockedBy: [],
  items: [
    { slot: 'challenge', order: 0, item: item({ id: 'mta-1', category: 'forensics', platform: 'malware-traffic-analysis', title: 'Pcap with payload', url: 'https://example.com/mta', warnings: ['live-malware'] }), checkIn: null },
    { slot: 'writeup', order: 1, item: item({ id: 'wu-1', kind: 'writeup', title: 'xz backdoor', url: 'https://example.com/xz' }), checkIn: null },
  ],
}

let today: unknown
let calls: { url: string; method: string; body: unknown }[]

beforeEach(() => {
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : undefined })
      const data = url === '/api/dojo/today' && method === 'GET' ? today
        : url.endsWith('/promote') ? { id: 42, courseCode: 'DOJO', title: 'x', body: '', tags: [] }
        : url === '/api/dojo/checkins' ? { id: 7, itemId: 'mta-1', status: 'attempted' }
        : method === 'POST' ? day : {}
      return Promise.resolve(new Response(JSON.stringify(data), { status: method === 'POST' ? 201 : 200, headers: { 'Content-Type': 'application/json' } }))
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

function renderCard() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>
          <DojoTodayCard />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('DojoTodayCard', () => {
  it('starts the day with the picked mode, keeping the suggested category implicit', async () => {
    today = { pending: true, suggestedCategory: 'web' }
    const user = userEvent.setup()
    renderCard()
    expect(await screen.findByText(/Today is/)).toHaveTextContent('Today is Web')
    await user.click(screen.getByRole('radio', { name: 'Learn' }))
    expect(screen.getByText(/One lesson/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start today' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({ url: '/api/dojo/today', body: { mode: 'learn' } })
  })

  it('sends a category override', async () => {
    today = { pending: true, suggestedCategory: 'web' }
    const user = userEvent.setup()
    renderCard()
    await user.selectOptions(await screen.findByLabelText('Category'), 'pwn')
    await user.click(screen.getByRole('button', { name: 'Start today' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ mode: 'solve', category: 'pwn' }))
  })

  it('shows warning badges and confirms before opening live malware', async () => {
    today = day
    const user = userEvent.setup()
    renderCard()
    expect(await screen.findByText('Live malware')).toBeInTheDocument()

    const link = screen.getByRole('link', { name: /Open: Pcap with payload/ })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    await user.click(link)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/only inside your analysis VM/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('checkbox', { name: /Don't show again/ }))
    await user.click(within(dialog).getByRole('link', { name: /Open anyway/ }))
    expect(JSON.parse(localStorage.getItem('noxyn.dojo.warningAck') ?? '[]')).toEqual(['mta-1'])
  })

  it('validates the check-in before sending it', async () => {
    today = day
    const user = userEvent.setup()
    renderCard()
    await user.click(await screen.findByRole('button', { name: 'Check in: Pcap with payload' }))
    const sheet = await screen.findByRole('dialog')
    await user.click(within(sheet).getByRole('radio', { name: 'Attempted' }))
    await user.click(within(sheet).getByRole('button', { name: 'Save' }))
    expect(within(sheet).getByText('Write one line on what you learned.')).toBeInTheDocument()
    expect(within(sheet).getByText('Write where you got stuck.')).toBeInTheDocument()
    expect(calls.some((c) => c.url === '/api/dojo/checkins')).toBe(false)

    await user.type(within(sheet).getByLabelText('What I learned'), 'Follow the TCP stream.')
    await user.type(within(sheet).getByLabelText('Where I got stuck'), 'Could not find the C2.')
    await user.type(within(sheet).getByLabelText('Minutes spent'), '40')
    await user.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.find((c) => c.url === '/api/dojo/checkins')?.body).toEqual({
      itemId: 'mta-1', status: 'attempted', learned: 'Follow the TCP stream.', stuck: 'Could not find the C2.', minutes: 40,
    }))
  })

  it('confirms a saved note even though the sheet has closed', async () => {
    today = day
    const user = userEvent.setup()
    renderCard()
    await user.click(await screen.findByRole('button', { name: 'Check in: xz backdoor' }))
    const sheet = await screen.findByRole('dialog')
    await user.type(within(sheet).getByLabelText("The technique I'm stealing"), 'Diff the tarball against git.')
    await user.type(within(sheet).getByLabelText('Minutes spent'), '15')
    await user.click(within(sheet).getByRole('button', { name: 'Save' }))
    // The sheet has unmounted before the toast's action is used: that is the case this test guards.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(await screen.findByRole('button', { name: 'Save as note' }))
    expect(await screen.findByText('Saved to DOJO notes')).toBeInTheDocument()
    expect(calls.some((c) => c.url === '/api/dojo/checkins/7/promote')).toBe(true)
  })

  it('offers writeups only Read or Skip, asking for the stolen technique', async () => {
    today = day
    const user = userEvent.setup()
    renderCard()
    await user.click(await screen.findByRole('button', { name: 'Check in: xz backdoor' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Read', 'Skip'])
    expect(within(sheet).getByLabelText("The technique I'm stealing")).toBeInTheDocument()
  })
})
