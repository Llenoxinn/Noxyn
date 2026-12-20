import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import type { Course } from '../api/types'
import { ToastProvider } from '../components/ui'

const courses: Course[] = [
  { code: 'ARTS 1', title: 'Critical Perspectives in the Arts', type: 'GE', units: 3, credited: true },
  { code: 'MATH 10', title: 'Mathematics, Culture and Society', type: 'GE', units: 3, credited: true },
  { code: 'CMSC 106', title: 'Research Methods for Computer Science', type: 'Major', units: 3, credited: true },
  { code: 'CMSC 127', title: 'File Processing and Database Systems', type: 'Major', units: 3, credited: true },
  { code: 'CMSC 133', title: 'Introduction to Computer Organization, Architecture, and Machine-level Programming', type: 'Major', units: 3, credited: true },
  { code: 'CMSC 141', title: 'Introduction to the Theory of Computation', type: 'Major', units: 3, credited: true },
  { code: 'PE 2', title: '', type: 'PE', units: 2, credited: false },
]

function mockFetch(response: Response | Error) {
  // Only /api/courses gets the canned response; every other endpoint (notes, tasks...) is an empty list.
  const fn = vi.fn((url: string) => {
    if (response instanceof Error) return Promise.reject(response)
    return Promise.resolve(String(url).startsWith('/api/courses') ? response.clone() : Response.json([]))
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function renderApp(path = '/') {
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

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Shell navigation', () => {
  it('renders the nav items and the 7 courses from the API', async () => {
    const fetchMock = mockFetch(Response.json(courses))
    renderApp()

    const main = screen.getByRole('navigation', { name: 'Main' })
    for (const label of ['Today', 'Tasks', 'Calendar', 'Notes', 'Review', 'Classroom', 'Apps']) {
      expect(within(main).getByRole('link', { name: label })).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Courses' })
    const links = await within(nav).findAllByRole('link')
    expect(links).toHaveLength(7)
    expect(links[0]).toHaveTextContent('ARTS 1')
    expect(links[0]).toHaveTextContent('Critical Perspectives in the Arts')
    expect(links[6]).toHaveTextContent('PE 2')
    expect(links[6]).toHaveTextContent('(2)')
    expect(links[0]).not.toHaveTextContent('(3)')
    expect(fetchMock).toHaveBeenCalledWith('/api/courses', expect.anything())
  })

  it('shows a loading state, then an error when the fetch fails', async () => {
    mockFetch(new Error('network down'))
    renderApp()
    expect(screen.getByText(/loading courses/i)).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load courses/i)
  })

  it('shows an error when the API answers non-OK', async () => {
    mockFetch(new Response('boom', { status: 500 }))
    renderApp()
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load courses/i)
  })

  it('renders a stub page per route and a 404', async () => {
    mockFetch(Response.json(courses))
    renderApp('/courses/CMSC%20141')
    expect(await screen.findByRole('heading', { level: 1, name: 'CMSC 141' })).toBeInTheDocument()
  })

  it('renders the not-found page', async () => {
    mockFetch(Response.json(courses))
    renderApp('/nope')
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument()
  })
})

describe('Keyboard shortcuts', () => {
  it('N opens the task sheet', async () => {
    mockFetch(Response.json(courses))
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('n')
    expect(await screen.findByRole('dialog', { name: 'New task' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not fire while typing in an input', async () => {
    mockFetch(Response.json(courses))
    const user = userEvent.setup()
    renderApp()
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    await user.keyboard('n?gk')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
    input.remove()
  })

  it('g then k goes to Tasks; g then n goes to Notes', async () => {
    // Real pages fetch their own resources: only /courses returns courses, the rest are empty lists.
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => Promise.resolve(Response.json(url.startsWith('/api/courses') ? courses : []))),
    )
    // Freeze Date so the 1 s "g then key" window cannot expire on a slow machine.
    vi.useFakeTimers({ toFake: ['Date'] })
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('gk')
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument()
    await user.keyboard('gn')
    expect(await screen.findByRole('heading', { level: 1, name: 'Notes' })).toBeInTheDocument()
    await user.keyboard('gr')
    expect(await screen.findByRole('heading', { level: 1, name: 'Review' })).toBeInTheDocument()
  })

  it('ignores the second key once the sequence window has passed', async () => {
    mockFetch(Response.json(courses))
    vi.useFakeTimers({ toFake: ['Date'] })
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('g')
    vi.setSystemTime(Date.now() + 2000)
    await user.keyboard('k')
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
  })

  it('? opens the shortcuts sheet', async () => {
    mockFetch(Response.json(courses))
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('?')
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(within(dialog).getByText('New task')).toBeInTheDocument()
  })
})

describe('Command palette', () => {
  it('opens with Ctrl+K, filters, navigates with arrows and Enter', async () => {
    mockFetch(Response.json(courses))
    const user = userEvent.setup()
    renderApp()
    await screen.findAllByRole('link', { name: /CMSC 141/ })

    await user.keyboard('{Control>}k{/Control}')
    const input = await screen.findByRole('combobox', { name: 'Search commands' })
    expect(input).toHaveFocus()
    expect(screen.getByRole('option', { name: 'New task' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Go to CMSC 141' })).toBeInTheDocument()

    await user.type(input, 'calendar')
    expect(screen.getAllByRole('option')).toHaveLength(1)
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 1, name: 'Calendar' })).toBeInTheDocument()
  })

  it('moves the active option with ArrowDown', async () => {
    mockFetch(Response.json(courses))
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('{Control>}k{/Control}')
    const input = await screen.findByRole('combobox', { name: 'Search commands' })
    const options = await screen.findAllByRole('option')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowDown}')
    expect(options[1]).toHaveAttribute('aria-selected', 'true')
    expect(input).toHaveAttribute('aria-activedescendant', options[1].id)
  })
})
