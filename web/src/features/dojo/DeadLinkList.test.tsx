import { QueryClientProvider } from '@tanstack/react-query'
import { configure, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import type { DojoItemView } from './dojoApi'
import { DeadLinkList } from './DojoProgress'

configure({ asyncUtilTimeout: 8000 })

const flagged: DojoItemView = {
  item: {
    id: 'mta-2026-02-28', kind: 'challenge', category: 'forensics', platform: 'malware-traffic-analysis', title: 'Easy As 123', url: 'https://example.com/mta',
    rung: 5, difficulty: 2, estMinutes: 60, requires: ['wireshark', 'vm'], learn: 'Find the infected host.', warnings: ['live-malware'], writeupUrl: null, forItem: null, pairs: [],
    verified: 'verified', checkedAt: '2026-12-19', source: 'seed',
  },
  dead: true,
  status: null,
}

let calls: { url: string; method: string }[]
let rows: DojoItemView[]

beforeEach(() => {
  calls = []
  rows = [flagged]
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ url, method })
      if (method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
      return Promise.resolve(new Response(JSON.stringify(rows), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    }),
  )
})
afterEach(() => vi.unstubAllGlobals())

function renderList() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter>
        <DeadLinkList />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('DeadLinkList', () => {
  it('lists every flagged item, any category, and clears one', async () => {
    const user = userEvent.setup()
    renderList()
    expect(await screen.findByText('Easy As 123')).toBeInTheDocument()
    expect(calls[0].url).toBe('/api/dojo/items?dead=true')
    await user.click(screen.getByRole('button', { name: 'Clear dead link: Easy As 123' }))
    await waitFor(() => expect(calls).toContainEqual({ url: '/api/dojo/items/mta-2026-02-28/dead-link', method: 'DELETE' }))
  })

  it('renders nothing when no link is flagged', async () => {
    rows = []
    const { container } = renderList()
    await waitFor(() => expect(calls.length).toBeGreaterThan(0))
    expect(container).toBeEmptyDOMElement()
  })
})
