import { QueryClientProvider } from '@tanstack/react-query'
import { configure, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'
import type { CareerItemView, CareerStatus } from '../features/dojo/careerApi'
import { CommandsProvider } from '../shell/commands'
import { CareerPage } from './CareerPage'

configure({ asyncUtilTimeout: 8000 })

const view = (id: string, title: string, status: CareerStatus | null): CareerItemView => ({
  item: {
    id, kind: 'cert', track: 'offensive', provider: 'PortSwigger', title, url: 'https://portswigger.net/web-security/certification',
    level: 'advanced', cost: 'paid', costNote: 'US$99 per exam attempt', credential: 'exam', why: 'Proves web exploitation under time pressure.', dojo: ['web'],
    verified: 'verified', checkedAt: '2026-12-20', source: 'seed',
  },
  progress: status ? { itemId: id, status, startedOn: '2026-12-01', earnedOn: status === 'earned' ? '2026-12-20' : null, credentialUrl: null, updatedAt: '2026-12-01T00:00:00Z' } : null,
  prepCount: 7,
})

let items: CareerItemView[]
let calls: { url: string; method: string; body: unknown }[]

beforeEach(() => {
  calls = []
  items = [view('bscp', 'Burp Suite Certified Practitioner', 'in-progress'), view('oscp', 'OSCP+', null)]
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(init.body as string) : undefined
      calls.push({ url, method, body })
      if (method === 'PUT') items = [view('bscp', 'Burp Suite Certified Practitioner', body.status), items[1]]
      const data = url.startsWith('/api/dojo/career/resume') ? { text: 'Offensive security\nBSCP, PortSwigger (Dec 2026)' } : method === 'PUT' ? items[0] : items
      return Promise.resolve(new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

const renderPage = () =>
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>
          <CommandsProvider>
            <CareerPage />
          </CommandsProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

const ticket = () => screen.getByRole('region', { name: 'Selected stop' })

describe('CareerPage', () => {
  it('counts the stops, shows the picked one and keeps its link plain', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Zero stops done, one train moving.' })).toBeInTheDocument()
    expect(screen.getByText('0 planned, 1 open')).toBeInTheDocument()
    expect(within(ticket()).getByText('7 Web challenges solved since 2026-12-01')).toBeInTheDocument()
    expect(within(ticket()).getByText(/US\$99 per exam attempt/)).toBeInTheDocument()
    const link = within(ticket()).getByRole('link', { name: /Open the course/ })
    expect(link).toHaveAttribute('href', 'https://portswigger.net/web-security/certification')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')

    await user.click(screen.getByRole('button', { name: 'OSCP+, open' }))
    expect(within(ticket()).getByRole('heading', { name: 'OSCP+' })).toBeInTheDocument()
  })

  it('marks a stop earned, then offers its date and link, and the stop turns solid', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'Earned' }))
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ url: '/api/dojo/career/items/bscp/progress', body: { status: 'earned' } }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Burp Suite Certified Practitioner, earned' })).toHaveClass('s3'))
    expect(screen.getByRole('button', { name: 'Burp Suite Certified Practitioner, earned' })).toHaveAttribute('aria-pressed', 'true')

    await user.type(screen.getByLabelText('Credential link'), 'https://x.test/c')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'PUT')[1].body).toEqual({ status: 'earned', earnedOn: '2026-12-20', credentialUrl: 'https://x.test/c' }))
  })

  it('does not send a tracked stop back to open', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('radio', { name: 'Open' }))
    expect(screen.getByRole('radio', { name: 'On the way' })).toBeChecked()
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)
  })

  it('keeps the filters and the résumé lines a click away', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Filter the map' }))
    await user.selectOptions(screen.getByLabelText('Track'), 'ai')
    await waitFor(() => expect(calls.some((c) => c.url === '/api/dojo/career/items?track=ai')).toBe(true))
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: 'Résumé lines' }))
    expect(await screen.findByText(/BSCP, PortSwigger \(Dec 2026\)/)).toBeInTheDocument()
  })

  it('says to pick a line while nothing is planned', async () => {
    items = [view('oscp', 'OSCP+', null)]
    renderPage()
    expect(await screen.findByRole('heading', { name: 'Pick a line, any line.' })).toBeInTheDocument()
  })
})
