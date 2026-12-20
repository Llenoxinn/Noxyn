import { QueryClientProvider } from '@tanstack/react-query'
import { configure, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import { SidebarNav } from './SidebarNav'

configure({ asyncUtilTimeout: 8000 })

afterEach(() => vi.unstubAllGlobals())

describe('SidebarNav', () => {
  it('links to Dojo and keeps the DOJO practice area out of the course list', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify([
      { code: 'CMSC 141', title: 'Automata', type: 'Major', units: 3, credited: true },
      { code: 'DOJO', title: 'Dojo', type: 'Practice', units: 0, credited: false },
    ]), { status: 200, headers: { 'Content-Type': 'application/json' } }))))
    render(
      <QueryClientProvider client={createQueryClient(false)}>
        <MemoryRouter>
          <SidebarNav onNewTask={() => {}} />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByText('CMSC 141')).toBeInTheDocument()
    expect(screen.queryByText('DOJO')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Dojo/ })).toHaveAttribute('href', '/dojo')
  })
})
