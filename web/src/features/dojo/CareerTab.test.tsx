import { QueryClientProvider } from '@tanstack/react-query'
import { configure, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { ToastProvider } from '../../components/ui'
import type { CareerItemView } from './careerApi'
import { CareerTab } from './CareerTab'

configure({ asyncUtilTimeout: 8000 })

const view: CareerItemView = {
  item: {
    id: 'portswigger-bscp', kind: 'cert', track: 'offensive', provider: 'PortSwigger', title: 'Burp Suite Certified Practitioner', url: 'https://portswigger.net/web-security/certification',
    level: 'advanced', cost: 'paid', costNote: 'US$99 per exam attempt', credential: 'exam', why: 'Proves web exploitation under time pressure.', dojo: ['web'],
    verified: 'verified', checkedAt: '2026-12-20', source: 'seed',
  },
  progress: { itemId: 'portswigger-bscp', status: 'in-progress', startedOn: '2026-12-01', earnedOn: null, credentialUrl: null, updatedAt: '2026-12-01T00:00:00Z' },
  prepCount: 7,
}

let calls: { url: string; method: string; body: unknown }[]

function stub(routes: (url: string, method: string) => unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url, method, body: init?.body ? JSON.parse(init.body as string) : undefined })
      return Promise.resolve(new Response(JSON.stringify(routes(url, method)), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    }),
  )
}

beforeEach(() => {
  calls = []
})
afterEach(() => vi.unstubAllGlobals())

function renderWith(node: React.ReactNode) {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <ToastProvider>{node}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CareerTab', () => {
  it('shows prep progress, filters, and saves a status change', async () => {
    stub((url, method) => (url.startsWith('/api/dojo/career/resume') ? { text: 'Offensive security\nBSCP, PortSwigger (Dec 2026)' } : method === 'PUT' ? view : [view]))
    const user = userEvent.setup()
    renderWith(<CareerTab />)
    expect(await screen.findByText('7 Web challenges solved since 2026-12-01')).toBeInTheDocument()
    expect(screen.getByText(/US\$99 per exam attempt/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open Burp Suite Certified Practitioner/ })).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByText(/BSCP, PortSwigger \(Dec 2026\)/)).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Track'), 'ai')
    await waitFor(() => expect(calls.some((c) => c.url === '/api/dojo/career/items?track=ai')).toBe(true))

    await user.selectOptions(screen.getAllByLabelText('Status')[0], 'earned')
    await waitFor(() => expect(calls.find((c) => c.method === 'PUT')).toMatchObject({ url: '/api/dojo/career/items/portswigger-bscp/progress', body: { status: 'earned' } }))
  })
})
