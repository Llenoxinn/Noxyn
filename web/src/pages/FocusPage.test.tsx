import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'

let posts: unknown[]

beforeEach(() => {
  localStorage.clear()
  posts = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(JSON.parse(init.body as string))
        return Promise.resolve(Response.json({}))
      }
      if (url.startsWith('/api/focus/stats')) {
        return Promise.resolve(
          Response.json({
            totalMinutes: 75,
            byCourse: [
              { courseCode: 'CMSC 141', minutes: 50 },
              { courseCode: null, minutes: 25 },
            ],
            byDay: [],
          }),
        )
      }
      return Promise.resolve(Response.json([]))
    }),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
})

function renderAt(path: string) {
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

describe('FocusPage', () => {
  it('shows this week as labelled bars', async () => {
    renderAt('/focus')
    expect(await screen.findByText('1 h 15 min')).toBeInTheDocument()
    expect(screen.getByText('50 min')).toBeInTheDocument()
    expect(screen.getByText('No course', { selector: '.focus-bars__label' })).toBeInTheDocument()
  })

  it('starts, shows the pill on another page, and Stop ends the block', async () => {
    const user = userEvent.setup()
    renderAt('/focus')
    await user.click(await screen.findByRole('button', { name: 'Start' }))
    expect(within(screen.getByRole('main')).getByRole('timer')).toHaveTextContent(/^2[45]:\d\d$/)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    expect(localStorage.getItem('noxyn.focus.timer')).toContain('"running"')

    await user.click(screen.getAllByRole('link', { name: 'Tasks' })[0])
    await user.click(await screen.findByRole('link', { name: /^Focus timer, 2[45]:\d\d left/ }))

    await user.click(await screen.findByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Stop' }))
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument()
    expect(localStorage.getItem('noxyn.focus.timer')).toBeNull()
  })

  it('g then f opens the page and Focus is in the nav', async () => {
    const user = userEvent.setup()
    renderAt('/')
    await screen.findByRole('link', { name: 'Today' })
    await user.keyboard('gf')
    expect(await screen.findByRole('heading', { name: 'Focus' })).toBeInTheDocument()
  })
})
