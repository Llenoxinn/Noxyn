import { QueryClientProvider } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import type { ScheduleSlot, Semester, TaskItem } from '../api/types'
import { ToastProvider } from '../components/ui'
import { FocusTimerProvider } from '../features/focus/FocusTimerProvider'
import { ShellContext } from '../shell/ShellContext'
import { TodayPage } from './TodayPage'

configure({ asyncUtilTimeout: 8000 })

// Monday 8 March 2027, 13:10 Manila.
const NOW = new Date('2027-03-08T13:10:00+08:00')
const at = (s: string) => new Date(`${s}:00+08:00`).toISOString()

let nextId = 0
const task = (title: string, due: string | null, over: Partial<TaskItem> = {}): TaskItem => ({
  id: ++nextId, title, details: 'kept', courseCode: 'CMSC 127', type: 'project', priority: 'high',
  dueAt: due && at(due), plannedStartAt: null, estimateMinutes: 45, completedAt: null, createdAt: at('2027-03-01T08:00'), updatedAt: at('2027-03-01T08:00'), ...over,
})

interface World {
  tasks: TaskItem[]
  schedule: ScheduleSlot[]
  semester: Semester
  reviewTotal: number
}

const LAB: ScheduleSlot = { id: 1, courseCode: 'CMSC 133', dayOfWeek: 1, startTime: '14:30', endTime: '17:30', room: 'ICS Lab 2', kind: 'lab' }
const courses = ['CMSC 127', 'CMSC 133'].map((code) => ({ code, title: code, type: 'Major', units: 3, credited: true }))

let world: World
/** Set to make a request fail or wait; undefined lets the API answer. */
let intercept: (url: string, method: string) => Promise<Response> | undefined
let qc: QueryClient
let calls: { url: string; method: string; body: Record<string, unknown> | undefined }[]

const late = () => task('DFA problem set 4', '2027-03-06T23:00', { courseCode: 'CMSC 133' })
const normal = (): World => {
  nextId = 0
  return {
    tasks: [
      late(),
      task('ER diagram for library schema', '2027-03-08T14:00'),
      task('MATH 10 quiz 3', '2027-03-08T19:00'),
      task('Lab 5: assembly loops', '2027-03-09T10:00'),
      task('Submit Lab 4 report', '2027-03-08T11:00', { completedAt: at('2027-03-08T10:41') }),
    ],
    schedule: [LAB],
    semester: { startDate: '2027-01-19', endDate: '2027-06-01' },
    reviewTotal: 14,
  }
}

/** A small API that remembers what was ticked, moved and deleted. */
function answer(url: string, method: string, body: Record<string, unknown> | undefined): unknown {
  const path = url.split('?')[0]
  const one = /^\/api\/tasks\/(\d+)(\/\w+)?$/.exec(path)
  if (one) {
    const t = world.tasks.find((x) => x.id === Number(one[1]))!
    if (one[2] === '/complete') Object.assign(t, { completedAt: body!.completed ? NOW.toISOString() : null })
    else if (method === 'PUT') Object.assign(t, body)
    else if (method === 'DELETE') world.tasks = world.tasks.filter((x) => x !== t)
    return t ?? {}
  }
  if (path === '/api/tasks') return world.tasks.map((t) => ({ ...t }))
  if (path === '/api/courses') return courses
  if (path === '/api/schedule') return world.schedule
  if (path === '/api/semester') return world.semester
  if (path === '/api/review/stats') return { total: world.reviewTotal, byCourse: [], boxes: [3, 0, 0, 0, 0], nextDueAt: null }
  if (path === '/api/dojo/stats') return { streak: 2, rungs: [], heatmap: [{ date: '2027-03-07', count: 1 }, { date: '2027-03-08', count: 1 }], platforms: [] }
  if (path === '/api/dojo/today') return { date: '2027-03-08', mode: 'solve', category: 'web', rerollUsed: false, blockedBy: [], items: [{ checkIn: {} }, { checkIn: null }, { checkIn: null }] }
  if (path === '/api/focus') return [{ courseCode: 'CMSC 127', startedAt: at('2027-03-08T09:00'), endedAt: at('2027-03-08T10:15') }]
  return []
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  world = normal()
  calls = []
  intercept = () => undefined
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(init.body as string) : undefined
      calls.push({ url, method, body })
      const instead = intercept(url, method)
      if (instead) return instead
      return Promise.resolve(Response.json(answer(url, method, body)))
    }),
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const openTaskSheet = vi.fn()
function renderToday() {
  qc = createQueryClient(false)
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ToastProvider>
          <ShellContext.Provider value={{ openTaskSheet, openSearch: vi.fn(), openShortcuts: vi.fn() }}>
            <FocusTimerProvider>
              <Routes>
                <Route path="/" element={<TodayPage />} />
                <Route path="*" element={<p>elsewhere</p>} />
              </Routes>
            </FocusTimerProvider>
          </ShellContext.Provider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const hero = () => screen.findByRole('heading', { level: 1 })
const list = (name: string) => screen.getByRole('heading', { name }).closest('header')!.nextElementSibling as HTMLElement
const titles = (name: string) => [...list(name).querySelectorAll('b')].map((b) => b.textContent)
const puts = () => calls.filter((c) => c.method === 'PUT')
const slip = () => document.getElementById('toast') as HTMLElement
const undoSlip = () => fireEvent.click(within(slip()).getByRole('button', { name: 'Undo' }))
/** Lets the 5 s fuse burn out (jsdom has no Web Animations, so the fuse runs on a timer). */
async function burnOut(press: () => void) {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(NOW)
  press()
  await act(async () => void (await vi.advanceTimersByTimeAsync(5000)))
  // The answers are delivered on timers too: let them land before the clock goes back.
  await act(async () => void (await vi.advanceTimersByTimeAsync(100)))
  vi.useRealTimers()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
}

describe('an ordinary day', () => {
  it('derives the hero from the tasks and the next class', async () => {
    renderToday()
    expect((await hero()).textContent).toBe('One thing beforeyour CMSC 133 lab.')
    expect(screen.getByText('Mon 8 Mar, 13:10')).toBeInTheDocument()
    expect(screen.getByText('1 h 20 m free. ICS Lab 2 at 14:30.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Focus on ER diagram' })).toHaveAttribute('href', '/focus')
    expect(screen.getByRole('button', { name: '1 carried over' })).toBeInTheDocument()
    expect(titles('today/')).toEqual(['ER diagram for library schema', 'MATH 10 quiz 3'])
    expect(titles('done-today/')).toEqual(['Submit Lab 4 report'])
    expect(titles('later/')).toEqual(['Lab 5: assembly loops'])
    expect(screen.getByRole('img', { name: 'The week of 8 March' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open calendar' })).toHaveAttribute('href', '/calendar')
  })

  it('shows real counts in practice', async () => {
    renderToday()
    const practice = () => screen.getByRole('heading', { name: 'practice/' }).closest('section')!
    await waitFor(() => expect(practice().querySelector('a[href="/review"]')).toHaveTextContent('14 to reviewabout 9 minutesStart'))
    await waitFor(() => expect(practice().querySelector('a[href="/dojo"]')).toHaveTextContent('Day 2 on the mat2 of 3 left todayBow in'))
    await waitFor(() => expect(practice().querySelector('a[href="/focus"]')).toHaveTextContent('1 h 15 m in 7 days1 block todayFocus'))
    expect(practice().querySelectorAll('.sheet')).toHaveLength(1)
  })

  it('starts the focus timer on the first task due', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('link', { name: 'Focus on ER diagram' }))
    expect(screen.getByText('elsewhere')).toBeInTheDocument()
    expect(JSON.stringify(localStorage)).toContain('\\"taskId\\":2')
  })

  it('Mark it done can be taken back while the fuse burns', async () => {
    renderToday()
    const button = await screen.findByRole('button', { name: 'Mark it done' })
    fireEvent.click(button)
    expect(button).toHaveClass('armed')
    fireEvent.click(button)
    expect(button).not.toHaveClass('armed')
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
  })

  it('Mark it done ticks it when the fuse is out, with an Undo in the slip', async () => {
    renderToday()
    const button = await screen.findByRole('button', { name: 'Mark it done' })
    await burnOut(() => fireEvent.click(button))
    await waitFor(() => expect(titles('done-today/')).toContain('ER diagram for library schema'))
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ url: '/api/tasks/2/complete', body: { completed: true } })
    undoSlip()
    await waitFor(() => expect(titles('today/')).toContain('ER diagram for library schema'))
    expect(calls.filter((c) => c.method === 'PATCH')[1].body).toEqual({ completed: false })
  })

  it('a ticked row moves to done-today, and its Undo brings it back with the keyboard on it', async () => {
    renderToday()
    const box = await screen.findByRole('button', { name: 'Mark MATH 10 quiz 3 done' })
    await burnOut(() => fireEvent.click(box))
    await waitFor(() => expect(titles('done-today/')).toContain('MATH 10 quiz 3'))
    expect(titles('today/')).toEqual(['ER diagram for library schema'])
    fireEvent.click(screen.getByRole('button', { name: 'Undo MATH 10 quiz 3' }))
    await waitFor(() => expect(titles('today/')).toContain('MATH 10 quiz 3'))
    expect(screen.getByRole('button', { name: 'Mark MATH 10 quiz 3 done' })).toHaveFocus()
  })

  it('Move to today puts carried-over work at 21:00, whole task and all, and Undo puts it back', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'Move to today' }))
    await waitFor(() => expect(within(slip()).getByText('Moved to tonight, 21:00')).toBeInTheDocument())
    expect(puts()).toHaveLength(1)
    expect(puts()[0].body).toMatchObject({ dueAt: at('2027-03-08T21:00'), details: 'kept', priority: 'high', estimateMinutes: 45, plannedStartAt: null })
    await waitFor(() => expect(screen.queryByRole('button', { name: '1 carried over' })).not.toBeInTheDocument())
    undoSlip()
    await waitFor(() => expect(puts()).toHaveLength(2))
    expect(puts()[1].body).toMatchObject({ dueAt: at('2027-03-06T23:00'), estimateMinutes: 45 })
  })

  it('a row’s Tomorrow moves it, and the slip’s Undo works', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'More for ER diagram for library schema' }))
    fireEvent.click(within(list('today/')).getAllByRole('button', { name: 'Tomorrow' })[0])
    await waitFor(() => expect(within(slip()).getByText('Moved to Tue 9')).toBeInTheDocument())
    expect(puts()[0].body).toMatchObject({ dueAt: at('2027-03-09T14:00') })
    await waitFor(() => expect(titles('later/')).toContain('ER diagram for library schema'))
    undoSlip()
    await waitFor(() => expect(titles('today/')).toContain('ER diagram for library schema'))
  })

  it('keeps the old overdue choices behind the carried-over count', async () => {
    renderToday()
    const count = await screen.findByRole('button', { name: '1 carried over' })
    expect(screen.queryByRole('group', { name: 'Overdue triage' })).not.toBeInTheDocument()
    fireEvent.click(count)
    expect(screen.getByRole('button', { name: 'Mark DFA problem set 4 done' })).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('group', { name: 'Overdue triage' })).getByRole('button', { name: 'Tomorrow' }))
    await waitFor(() => expect(puts()[0].body).toMatchObject({ dueAt: at('2027-03-09T23:59') }))
  })

  it('Delete drops a task and Undo restores the same one', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'More for MATH 10 quiz 3' }))
    fireEvent.click(within(screen.getByRole('button', { name: 'More for MATH 10 quiz 3' }).closest('li')!).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(within(slip()).getByText('Deleted')).toBeInTheDocument())
    expect(calls.some((c) => c.method === 'DELETE' && c.url === '/api/tasks/3')).toBe(true)
    undoSlip()
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/tasks/3/restore')).toBe(true))
  })
})

describe('the keyboard is never dropped', () => {
  const box = (title: string) => screen.getByRole('button', { name: `Mark ${title} done` })

  it('goes to the next row when a row is moved or deleted', async () => {
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'More for ER diagram for library schema' }))
    const tomorrow = within(list('today/')).getAllByRole('button', { name: 'Tomorrow' })[0]
    tomorrow.focus()
    fireEvent.click(tomorrow)
    expect(box('MATH 10 quiz 3')).toHaveFocus()
    await waitFor(() => expect(titles('later/')).toContain('ER diagram for library schema'))
  })

  it('goes to the next row when a ticked row leaves', async () => {
    renderToday()
    const ticked = await screen.findByRole('button', { name: 'Mark ER diagram for library schema done' })
    ticked.focus()
    await burnOut(() => fireEvent.click(ticked))
    expect(box('MATH 10 quiz 3')).toHaveFocus()
  })

  it('goes to the page when the hero’s task is marked done', async () => {
    renderToday()
    const button = await screen.findByRole('button', { name: 'Mark it done' })
    const main = Object.assign(document.createElement('div'), { id: 'main', tabIndex: -1 })
    document.body.appendChild(main)
    button.focus()
    await burnOut(() => fireEvent.click(button))
    expect(main).toHaveFocus()
    main.remove()
  })
})

const heading = (name: string) => screen.queryByRole('heading', { name })
const BREAK: Semester = { startDate: '2027-03-19', endDate: '2027-07-30' }

const gone = () => Promise.resolve(new Response('', { status: 502 }))

describe('when something fails', () => {
  it('keeps the page when a later fetch fails', async () => {
    renderToday()
    await hero()
    intercept = gone
    await act(async () => void (await qc.refetchQueries()))
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))))
    expect(screen.queryByRole('heading', { name: 'That fell apart.' })).not.toBeInTheDocument()
    expect(titles('today/')).toContain('MATH 10 quiz 3')
  })

  const twoLate = () => world.tasks.push(task('Reading: Sipser ch. 2', '2027-03-07T18:00'))
  const firstFails = (url: string, method: string) => (method === 'PUT' && url === '/api/tasks/1' ? gone() : undefined)

  it('Move to today says how many did not save, and Undo takes back the ones that moved', async () => {
    twoLate()
    intercept = firstFails
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'Move to today' }))
    await waitFor(() => expect(within(slip()).getByText('Moved to tonight, 21:00. 1 did not save')).toBeInTheDocument())
    calls = []
    undoSlip()
    await waitFor(() => expect(puts()).toHaveLength(1))
    expect(puts()[0].url).not.toBe('/api/tasks/1')
  })

  it('Move to today says so when nothing saved', async () => {
    intercept = (_, method) => (method === 'PUT' ? gone() : undefined)
    renderToday()
    fireEvent.click(await screen.findByRole('button', { name: 'Move to today' }))
    await waitFor(() => expect(within(slip()).getByText('That did not save')).toBeInTheDocument())
  })

  const rescheduleAll = async () => {
    fireEvent.click(await screen.findByRole('button', { name: /carried over/ }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Overdue triage' })).getByRole('button', { name: 'Tomorrow' }))
  }

  it('Reschedule all says so when nothing saved', async () => {
    intercept = (_, method) => (method === 'PUT' ? gone() : undefined)
    renderToday()
    await rescheduleAll()
    await waitFor(() => expect(within(slip()).getByText('That did not save')).toBeInTheDocument())
  })

  it('Reschedule all reports the part that did not save, and Undo covers what moved', async () => {
    twoLate()
    intercept = firstFails
    renderToday()
    await rescheduleAll()
    await waitFor(() => expect(within(slip()).getByText(/to tomorrow. 1 did not save$/)).toBeInTheDocument())
    calls = []
    undoSlip()
    await waitFor(() => expect(puts()).toHaveLength(1))
  })

  it('an older answer on its way cannot bring a ticked row back', async () => {
    renderToday()
    const box = await screen.findByRole('button', { name: 'Mark MATH 10 quiz 3 done' })
    const stale = JSON.stringify(world.tasks)
    let land = () => {}
    intercept = (url, method) => {
      if (method === 'PATCH') return new Promise<Response>(() => {})
      if (url.startsWith('/api/tasks')) return new Promise<Response>((r) => void (land = () => r(new Response(stale, { headers: { 'content-type': 'application/json' } }))))
      return undefined
    }
    act(() => void qc.refetchQueries({ queryKey: ['tasks'] }))
    await burnOut(() => fireEvent.click(box))
    await act(async () => {
      land()
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(titles('done-today/')).toContain('MATH 10 quiz 3')
  })
})

describe('undated tasks', () => {
  it('are counted under later, with a way to them', async () => {
    world.tasks.push(task('Return the library book', null), task('Buy index cards', null), task('Old errand', null, { completedAt: at('2027-03-01T10:00') }))
    renderToday()
    await hero()
    expect(screen.getByRole('link', { name: '2 with no date' })).toHaveAttribute('href', '/tasks')
  })

  it('get no line when there are none', async () => {
    renderToday()
    await hero()
    expect(screen.queryByRole('link', { name: /with no date/ })).not.toBeInTheDocument()
  })
})

describe('a day with nothing due keeps the page', () => {
  const only = () => [task('Lab 5: assembly loops', '2027-03-09T10:00')]

  it.each([
    ['a class day', 'Nothing due. Suspicious.', [LAB]],
    ['a free day', 'Monday. Nothing. Keep it that way.', []],
  ])('on %s the state takes the hero’s place', async (_, title, schedule) => {
    world.tasks = only()
    world.schedule = schedule
    renderToday()
    expect((await hero()).textContent).toBe(title)
    expect((await hero()).closest('.cols')).toContainElement(screen.getByRole('heading', { name: 'week/' }))
    expect(titles('later/')).toEqual(['Lab 5: assembly loops'])
    expect(heading('practice/')).toBeInTheDocument()
    expect(heading('today/')).not.toBeInTheDocument()
  })

  it('a free day with nothing later fills the page', async () => {
    world.tasks = [task('Old', '2027-03-01T10:00', { completedAt: at('2027-03-01T10:00') })]
    world.schedule = []
    renderToday()
    expect((await hero()).textContent).toBe('Monday. Nothing. Keep it that way.')
    expect(heading('week/')).not.toBeInTheDocument()
  })
})

describe('a break with work left', () => {
  beforeEach(() => void (world.semester = BREAK))

  it('lists the carried-over, today and later work under the break screen, with its actions', async () => {
    renderToday()
    await waitFor(async () => expect((await hero()).textContent).toBe('Fourteen cards,then you\'re free.'))
    expect(titles('today/')).toEqual(['ER diagram for library schema', 'MATH 10 quiz 3'])
    expect(titles('done-today/')).toEqual(['Submit Lab 4 report'])
    expect(titles('later/')).toEqual(['Lab 5: assembly loops'])
    // Late ones first, what was done last.
    const order = [screen.getByRole('button', { name: '1 carried over' }), screen.getByRole('heading', { name: 'today/' }), screen.getByRole('heading', { name: 'done-today/' })]
    order.slice(1).forEach((el, i) => expect(order[i].compareDocumentPosition(el)).toBe(Node.DOCUMENT_POSITION_FOLLOWING))
    fireEvent.click(screen.getByRole('button', { name: '1 carried over' }))
    expect(screen.getByRole('button', { name: 'Mark DFA problem set 4 done' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Move to today' }))
    await waitFor(() => expect(puts()[0].body).toMatchObject({ dueAt: at('2027-03-08T21:00') }))
  })

  it('does not say all done while work is late or due today', async () => {
    world.reviewTotal = 0
    renderToday()
    await waitFor(async () => expect((await hero()).textContent).toBe('Three things lefttonight.'))
  })

  it('says all done when only later work is left', async () => {
    world.reviewTotal = 0
    world.tasks = [task('Lab 5: assembly loops', '2027-03-09T10:00')]
    renderToday()
    await waitFor(async () => expect((await hero()).textContent).toBe('All done.Go outside.'))
    expect(titles('later/')).toEqual(['Lab 5: assembly loops'])
  })

  it('adds nothing below when no dated work is open', async () => {
    world.tasks = [task('Old', '2027-03-01T10:00', { completedAt: at('2027-03-01T10:00') })]
    renderToday()
    await hero()
    expect(heading('today/')).not.toBeInTheDocument()
    expect(heading('later/')).not.toBeInTheDocument()
  })
})

describe('when the only open tasks have no date', () => {
  const done = () => task('Old', '2027-03-01T10:00', { completedAt: at('2027-03-01T10:00') })
  const onlyUndated = () => [done(), task('Return the library book', null)]
  const link = () => screen.getByRole('link', { name: '1 with no date' })

  it('a free day keeps the link under the state, with no empty lists', async () => {
    world.tasks = onlyUndated()
    world.schedule = []
    renderToday()
    expect((await hero()).textContent).toBe('Monday. Nothing. Keep it that way.')
    expect(link()).toHaveAttribute('href', '/tasks')
    expect(heading('later/')).not.toBeInTheDocument()
    expect(heading('week/')).not.toBeInTheDocument()
  })

  it('a break keeps the link, with no empty lists', async () => {
    world.semester = BREAK
    world.tasks = onlyUndated()
    renderToday()
    await hero()
    expect(link()).toHaveAttribute('href', '/tasks')
    expect(heading('today/')).not.toBeInTheDocument()
    expect(heading('later/')).not.toBeInTheDocument()
  })

  it('a break with no card due does not claim all done', async () => {
    world.semester = BREAK
    world.reviewTotal = 0
    world.tasks = onlyUndated()
    renderToday()
    await waitFor(async () => expect((await hero()).textContent).toBe('Nothing due.Suspicious.'))
  })
})

describe('the quiet days', () => {
  it('first run: no task was ever added', async () => {
    world.tasks = []
    renderToday()
    expect((await hero()).textContent).toBe('Two courses. Zero excuses.')
    fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
    expect(openTaskSheet).toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Bring in Classroom' })).toHaveAttribute('href', '/classroom')
  })

  it('all done: everything due today is ticked', async () => {
    world.tasks = [task('Submit Lab 4 report', '2027-03-08T11:00', { completedAt: at('2027-03-08T10:41') })]
    world.schedule = []
    renderToday()
    expect((await hero()).textContent).toBe('All done.Go outside.')
    expect(screen.getByText('Nothing left. Suspicious.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Make a poster of it' })).toBeInTheDocument()
  })

  it('nothing due on a class day names what is next', async () => {
    world.tasks = [task('Lab 5: assembly loops', '2027-03-09T10:00')]
    renderToday()
    expect((await hero()).textContent).toBe('Nothing due. Suspicious.')
    expect(screen.getByText('Next up is Lab 5, Tue 10:00. Start it now and tomorrow is free too.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start Lab 5' })).toHaveAttribute('href', '/focus')
  })

  it('a day with no class and nothing due is free', async () => {
    world.tasks = [task('Lab 5: assembly loops', '2027-03-09T10:00')]
    world.schedule = []
    renderToday()
    expect((await hero()).textContent).toBe('Monday. Nothing. Keep it that way.')
  })

  it('a break counts the cards and lists what is ready for the next semester', async () => {
    world.semester = { startDate: '2027-03-19', endDate: '2027-07-30' }
    renderToday()
    await waitFor(async () => expect((await hero()).textContent).toBe('Fourteen cards,then you\'re free.'))
    expect(screen.getByText('No classes until Fri 19 Mar.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start review' })).toHaveAttribute('href', '/review')
    const ready = list('get-ready/')
    expect(within(ready).getByText('19 Mar to 30 Jul 2027')).toBeInTheDocument()
    expect(within(ready).getByText('Check your 2 courses')).toBeInTheDocument()
    expect(within(ready).getByText('1 of 2 courses')).toBeInTheDocument()
    expect([...ready.querySelectorAll('li.isdone b')].map((b) => b.textContent)).toEqual(['Set the semester dates'])
    expect(within(ready).getByRole('button', { name: 'Set the semester dates, done' })).toBeInTheDocument()
    expect(within(ready).getByRole('button', { name: 'Add class times' })).toBeInTheDocument()
  })

  it('after the semester ends, the next one still has to be set up', async () => {
    world.semester = { startDate: '2026-08-10', endDate: '2027-01-15' }
    renderToday()
    await hero()
    expect(screen.getByText('No classes on the calendar.')).toBeInTheDocument()
    const ready = list('get-ready/')
    expect(within(ready).getByText('not set')).toBeInTheDocument()
    expect(within(ready).getByText('0 of 2 courses')).toBeInTheDocument()
    expect(ready.querySelectorAll('li.isdone')).toHaveLength(0)
  })
})

describe('TodayPage, pressed twice or too soon', () => {
  const settle = () => act(() => new Promise((done) => setTimeout(done, 300)))
  const open = async (title: string) => {
    renderToday()
    await screen.findByText(title, { selector: '.task b' })
    await act(() => new Promise((done) => setTimeout(done, 500)))
    fireEvent.click(screen.getByRole('button', { name: `More for ${title}` }))
    return screen.getByText(title, { selector: '.task b' }).closest('li')!
  }
  const sent = (method: string) => calls.filter((c) => c.method === method)

  it('Delete pressed twice deletes once, and shows no error', async () => {
    let deletes = 0
    intercept = (_url, method) => (method === 'DELETE' && ++deletes > 1 ? Promise.resolve(new Response(null, { status: 404 })) : undefined)
    const row = await open('MATH 10 quiz 3')
    const button = within(row).getByRole('button', { name: 'Delete' })
    fireEvent.click(button)
    fireEvent.click(button)
    await settle()
    expect(sent('DELETE')).toHaveLength(1)
    expect(screen.queryByText('That did not save')).not.toBeInTheDocument()
  })

  it('Tomorrow pressed twice moves the task once', async () => {
    const row = await open('MATH 10 quiz 3')
    const button = within(row).getByRole('button', { name: /Tomorrow|A day later/ })
    fireEvent.click(button)
    fireEvent.click(button)
    await settle()
    expect(sent('PUT')).toHaveLength(1)
  })
})
