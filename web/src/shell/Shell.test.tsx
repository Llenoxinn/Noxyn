import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import type { Course } from '../api/types'
import { ToastProvider } from '../components/ui'
import { DEFAULT_MARKS, setCourseLooks } from '../design/courseLooks'
import { MARKS } from '../design/marks'
import { Sound } from '../lib/sound'

const course = (code: string, title: string, type: Course['type'] = 'Major'): Course => ({ code, title, type, units: 3, credited: true })
const courses = [course('CMSC 127', 'File Processing and Database Systems'), course('CMSC 141', 'Automata and Language Theory'), course('DOJO', 'Dojo practice', 'Practice')]

const data: Record<string, unknown> = {
  '/api/courses': courses,
  '/api/tasks': [{ id: 1, title: 'Reading: Sipser ch. 2', courseCode: 'CMSC 141', type: 'reading', priority: 'normal', dueAt: null, completedAt: null }],
  '/api/notes': [{ id: 7, courseCode: 'CMSC 127', title: 'Normal forms', tags: ['bcnf'], updatedAt: '2027-03-01T00:00:00Z', excerpt: '' }],
  '/api/notes/7': { id: 7, courseCode: 'CMSC 127', title: 'Normal forms', tags: ['bcnf'], body: 'BCNF notes', createdAt: '2027-03-01T00:00:00Z', updatedAt: '2027-03-01T00:00:00Z' },
  '/api/review/stats': { total: 20, byCourse: [{ courseCode: 'CMSC 127', due: 9 }, { courseCode: 'CMSC 141', due: 5 }], nextDueAt: null },
  '/api/semester': { startDate: '2027-01-19', endDate: '2027-06-01' },
  '/api/schedule': [{ id: 1, courseCode: 'CMSC 141', dayOfWeek: 1, startTime: '14:30', endTime: '16:00', room: 'ICS Lec 2', kind: 'lecture' }],
}

function mockApi(overrides: Record<string, unknown> = {}) {
  const answers = { ...data, ...overrides }
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => Promise.resolve(Response.json(answers[String(url).split('?')[0]] ?? []))),
  )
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

const main = () => screen.getByRole('navigation', { name: 'Main' })
const menu = () => document.getElementById('menu') as HTMLElement
const heading = (name: string) => screen.findByRole('heading', { level: 1, name })

beforeEach(() => {
  localStorage.clear()
  Sound.on = false
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('bar and section tabs', () => {
  it('shows the five words, with the cards due on Study', async () => {
    mockApi()
    renderApp()
    expect(within(main()).getAllByRole('link').map((a) => a.querySelector('span')?.textContent)).toEqual(['Today', 'Tasks', 'Calendar', 'Study', 'Dojo'])
    expect(within(main()).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
    expect(await within(main()).findByRole('link', { name: 'Study14' })).toHaveAttribute('href', '/notes')
    expect(document.getElementById('sub')).toHaveAttribute('hidden')
    expect(document.getElementById('app')).toHaveAttribute('data-r', 'today')
  })

  it('hides the count when nothing is due', async () => {
    mockApi({ '/api/review/stats': { total: 3, byCourse: [], nextDueAt: null } })
    renderApp('/review')
    await heading('Brain full. Go eat.')
    expect(within(main()).getByRole('link', { name: 'Study' }).querySelector('em')).toBeNull()
  })

  it('shows the section tabs of the place', async () => {
    mockApi()
    renderApp('/review')
    const sub = screen.getByRole('navigation', { name: 'Section' })
    expect(within(sub).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/notes', '/files', '/review', '/focus', '/exam'])
    expect(await within(sub).findByRole('link', { name: 'Review14' })).toHaveAttribute('aria-current', 'page')
    expect(within(main()).getByRole('link', { name: /Study/ })).toHaveAttribute('aria-current', 'page')
  })

  it('keeps a course page under Today', async () => {
    mockApi()
    renderApp('/courses/CMSC%20141')
    expect(await heading('Automata and Language Theory')).toBeInTheDocument()
    expect(within(main()).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
  })

  it('still draws with the API down', () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('down'))))
    renderApp()
    expect(within(main()).getAllByRole('link')).toHaveLength(5)
    expect(document.getElementById('walk')).toBeEmptyDOMElement()
  })

  it('turns sound on, remembers it, and says so', async () => {
    mockApi()
    const play = vi.spyOn(Sound, 'play')
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: 'Turn sounds on' }))
    expect(screen.getByRole('button', { name: 'Turn sounds off' })).toHaveAttribute('title', 'Sounds on')
    expect(localStorage.getItem('nx-snd')).toBe('true')
    expect(play).toHaveBeenCalledWith('done')
    await user.click(within(main()).getByRole('link', { name: 'Tasks' }))
    await waitFor(() => expect(play).toHaveBeenCalledWith('tap'))
  })

  it('cross-fades to the new page where the browser can', async () => {
    mockApi()
    const start = vi.fn((paint: () => void) => {
      queueMicrotask(paint)
      return { ready: Promise.resolve() }
    })
    Object.assign(document, { startViewTransition: start })
    try {
      const user = userEvent.setup()
      renderApp()
      await user.click(within(main()).getByRole('link', { name: 'Tasks' }))
      expect(await heading('Tasks')).toBeInTheDocument()
      expect(start).toHaveBeenCalled()
    } finally {
      delete (document as { startViewTransition?: unknown }).startViewTransition
    }
  })
})

describe('walk', () => {
  it('walks to the next class', async () => {
    // Monday 8 March 2027, 13:10 in Manila.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-08T05:10:00Z') })
    mockApi()
    renderApp()
    const walk = await screen.findByRole('timer', { name: '1 h 20 m until CMSC 141, ICS Lec 2, 14:30' })
    expect(walk).toHaveClass('walk', 'far')
    expect(walk.querySelectorAll('.walk-path i')).toHaveLength(24)
    expect(walk.querySelector('.walk-path i.here .walker svg.mark')).not.toBeNull()
  })
})

describe('menu', () => {
  it('uses the saved name of the semester in the menu', async () => {
    mockApi({ '/api/semester': { startDate: '2027-01-19', endDate: '2027-06-01', name: 'Second Sem 2026' } })
    vi.useFakeTimers({ now: new Date('2027-03-08T13:10:00+08:00'), shouldAdvanceTime: true })
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Noxyn menu' }))
    expect(await within(menu()).findByText('Second Sem 2026, week 8 of 20')).toBeInTheDocument()
  })

  it('draws a course in its saved mark and colour everywhere, and back to the default for none', async () => {
    mockApi({ '/api/courses': [{ ...courses[1], mark: 'book', color: '#5a7d00' }] })
    renderApp()
    await waitFor(() => expect(document.documentElement.style.getPropertyValue('--cmsc141')).toBe('#5a7d00'))
    expect(MARKS.cmsc141).toEqual(DEFAULT_MARKS.book)
    setCourseLooks([courses[1]])
    expect(MARKS.cmsc141).toEqual(DEFAULT_MARKS.cmsc141)
  })

  it('opens with four links, and picking one goes there and closes it', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-08T05:10:00Z') })
    mockApi()
    const user = userEvent.setup()
    renderApp()
    const logo = screen.getByRole('button', { name: 'Noxyn menu' })
    expect(menu()).not.toBeVisible()
    await user.click(logo)
    expect(logo).toHaveAttribute('aria-expanded', 'true')
    expect([...menu().querySelectorAll('.mgrid a')].map((a) => a.getAttribute('href'))).toEqual(['/poster', '/files', '/settings', '/apps'])
    expect(await within(menu()).findByText('2nd Semester, week 8 of 20')).toBeInTheDocument()
    expect(within(menu()).getByRole('link', { name: 'Design system' })).toHaveAttribute('href', '/dev/system')

    await user.click(within(menu()).getByRole('link', { name: /Apps/ }))
    expect(await screen.findByRole('heading', { name: 'apps/' })).toBeInTheDocument()
    expect(menu()).not.toBeVisible()
    expect(logo).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes on Escape and on a click outside', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    const logo = screen.getByRole('button', { name: 'Noxyn menu' })
    await user.click(logo)
    await user.keyboard('{Escape}')
    expect(menu()).not.toBeVisible()
    expect(logo).toHaveFocus()
    await user.click(logo)
    await user.click(menu().querySelector('.mfoot') as HTMLElement)
    expect(menu()).toBeVisible()
    await user.click(document.getElementById('main') as HTMLElement)
    expect(menu()).not.toBeVisible()
  })
})

describe('search', () => {
  const open = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.keyboard('{Control>}k{/Control}')
    return screen.findByRole('combobox', { name: 'Search' })
  }
  const results = () => [...document.querySelectorAll('#qr a')]
  const labels = () => results().map((a) => a.querySelector('b')?.textContent)

  it('starts with eight places, the first marked', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    const input = await open(user)
    expect(input).toHaveFocus()
    expect(labels()).toEqual(['Today', 'Tasks', 'Calendar', 'Study', 'Dojo', 'Review', 'Focus', 'Files'])
    expect(results()[0]).toHaveClass('on')
    await user.keyboard('{ArrowDown}')
    expect(results()[1]).toHaveClass('on')
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(results()[7]).toHaveClass('on')
  })

  it('finds a place and goes there with Enter', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    const input = await open(user)
    await user.type(input, 'calen')
    expect(labels()).toEqual(['Calendar'])
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('group', { name: 'View' })).toBeInTheDocument()
    expect(document.getElementById('app')).toHaveAttribute('data-r', 'calendar')
    expect(document.getElementById('dlg')).not.toHaveAttribute('open')
  })

  it('finds courses, tasks, notes and commands, but not the practice area', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    const input = await open(user)
    await user.type(input, 'cmsc 141')
    await waitFor(() => expect(labels()).toContain('CMSC 141 Automata and Language Theory'))
    expect(labels()).toContain('Reading: Sipser ch. 2')

    await user.clear(input)
    await user.type(input, 'bcnf')
    await waitFor(() => expect(labels()).toEqual(['Normal forms']))

    await user.clear(input)
    await user.type(input, 'dojo practice')
    expect(labels()).toEqual([])

    await user.clear(input)
    await user.type(input, 'new ')
    expect(labels()).toEqual(['New task', 'New note'])
  })

  it('runs a command', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    const input = await open(user)
    await user.type(input, 'theme: dark')
    await user.keyboard('{Enter}')
    expect(localStorage.getItem('nx-theme')).toBe('"dark"')
  })

  it('says so when nothing matches, and closes on the backdrop', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    const input = await open(user)
    await user.type(input, 'Pumpng')
    expect(screen.getByText('No sign of “pumpng”.')).toBeInTheDocument()
    expect(screen.getByText('Three letters are enough. Search looks through tasks, notes, files and cards.')).toBeInTheDocument()
    fireEvent.click(document.getElementById('dlg') as HTMLElement)
    expect(document.getElementById('dlg')).not.toHaveAttribute('open')
  })

  it('opens from the bar button', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(await screen.findByRole('combobox', { name: 'Search' })).toHaveFocus()
  })

  it('opens with its field when the page has been up for a while, and empties after it fades out', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    await act(() => new Promise((done) => setTimeout(done, 400)))
    await open(user)
    await act(() => new Promise((done) => setTimeout(done, 100)))
    expect(screen.getByRole('combobox', { name: 'Search' })).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.getElementById('dlg')).toBeEmptyDOMElement())
  })
})

describe('keyboard shortcuts', () => {
  it('N opens the task sheet', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('n')
    expect(await screen.findByRole('dialog', { name: 'New task' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'New task' })).not.toBeInTheDocument()
  })

  it('does not fire while typing', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    await user.keyboard('n?gk')
    expect(screen.queryByRole('dialog', { name: 'New task' })).not.toBeInTheDocument()
    expect(document.getElementById('app')).toHaveAttribute('data-r', 'today')
    input.remove()
  })

  it('g then a letter goes there', async () => {
    mockApi()
    // Freeze Date so the 900 ms window cannot run out on a slow machine.
    vi.useFakeTimers({ toFake: ['Date'] })
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('gk')
    expect(await heading('Tasks')).toBeInTheDocument()
    await user.keyboard('gn')
    expect(await screen.findByRole('heading', { level: 1, name: 'Normal forms' }, { timeout: 10_000 })).toBeInTheDocument()
    await user.keyboard('gr')
    expect(await heading('Brain full. Go eat.')).toBeInTheDocument()
    await user.keyboard('gl')
    expect(await screen.findByRole('heading', { name: 'Your modules are still in the portal.' })).toBeInTheDocument()
    expect(document.getElementById('app')).toHaveAttribute('data-r', 'files')
  })

  it('forgets g after 900 ms', async () => {
    mockApi()
    vi.useFakeTimers({ toFake: ['Date'] })
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('g')
    act(() => void vi.setSystemTime(Date.now() + 1000))
    await user.keyboard('k')
    expect(within(main()).getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
  })

  it('? opens the shortcuts sheet', async () => {
    mockApi()
    const user = userEvent.setup()
    renderApp()
    await user.keyboard('?')
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(within(dialog).getByText('Go to Files')).toBeInTheDocument()
  })
})
