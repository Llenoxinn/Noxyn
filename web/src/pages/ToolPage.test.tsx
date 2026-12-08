import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'
import { TOOLS } from '../data/tools'

vi.setConfig({ testTimeout: 30000 })

function renderAt(path: string) {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json([]))))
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

afterEach(() => vi.unstubAllGlobals())

describe('ToolPage', () => {
  it('lazy-loads the requested tool', async () => {
    renderAt('/tools/base-converter')
    expect(await screen.findByRole('heading', { level: 1, name: 'Base converter' })).toBeInTheDocument()
    expect(await screen.findByLabelText('Number')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'CMSC 133' })).toHaveAttribute('href', '/courses/CMSC%20133')
  })

  it('shows a not-found state for an unknown tool', async () => {
    renderAt('/tools/nope')
    expect(await screen.findByText('There is no tool with that name')).toBeInTheDocument()
  })

  it('registers one tool per course with unique ids', () => {
    expect(new Set(TOOLS.map((t) => t.id)).size).toBe(TOOLS.length)
    expect(TOOLS.map((t) => t.courseCode).sort()).toEqual(['CMSC 106', 'CMSC 127', 'CMSC 133', 'CMSC 141'])
  })
})
