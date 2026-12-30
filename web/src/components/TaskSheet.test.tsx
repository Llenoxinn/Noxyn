import { QueryClientProvider } from '@tanstack/react-query'
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import type { TaskItem } from '../api/types'
import { TaskSheet } from './TaskSheet'
import { ToastProvider } from './ui'

configure({ asyncUtilTimeout: 8000 })

const courses = [{ code: 'CMSC 141', title: 'Theory', type: 'Major', units: 3, credited: true }]
let posts: { method: string; url: string; body?: unknown }[] = []
let failRestore = false
let semesterEnd: string | null = '2027-06-01'
// Tue 9, Thu 11 and Tue 16 Mar at 23:59 Manila, as the API would answer.
const seriesReply = [
  { id: 1, dueAt: '2027-03-09T15:59:00Z' },
  { id: 2, dueAt: '2027-03-11T15:59:00Z' },
  { id: 3, dueAt: '2027-03-16T15:59:00Z' },
]

const json = (data: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } }))

function setup(task?: TaskItem, answer?: (url: string, init?: RequestInit) => Promise<Response> | undefined) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (method !== 'GET') posts.push({ method, url, ...(init?.body ? { body: JSON.parse(init.body as string) } : {}) })
      const own = answer?.(url, init)
      if (own) return own
      if (failRestore && url.endsWith('/restore')) return json({}, 500)
      if (url.startsWith('/api/courses')) return json(courses)
      if (url === '/api/semester') return json({ startDate: null, endDate: semesterEnd })
      if (method === 'DELETE') return json({ ids: [7, 8] })
      if (url === '/api/tasks/series') return json(seriesReply)
      return json(method === 'GET' ? [] : {})
    }),
  )
  const onClose = vi.fn()
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <ToastProvider>
        <TaskSheet open onClose={onClose} task={task} />
      </ToastProvider>
    </QueryClientProvider>,
  )
  return onClose
}

beforeEach(() => {
  posts = []
  failRestore = false
  semesterEnd = '2027-06-01'
  // Mon 8 Mar 2027, 13:10 Manila.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-08T05:10:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const title = () => screen.getByRole('textbox', { name: 'Title' })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) => user.click(button(name))
const day = (name: string) => within(screen.getByRole('group', { name: 'Day' })).getByRole('button', { name })

const task = (extra: Partial<TaskItem> = {}): TaskItem => ({
  id: 7, title: 'Essay', details: 'draft', courseCode: 'CMSC 141', type: 'project', priority: 'low',
  dueAt: '2027-03-12T09:00:00Z', completedAt: null, createdAt: '', updatedAt: '', ...extra,
})
const seriesTask = task({ title: 'Lab report', dueAt: '2027-03-12T15:59:00Z', seriesId: 'abc' })

describe('new task', () => {
  it('reads course, day, hour and priority out of the title into the pickers', async () => {
    const user = userEvent.setup()
    const onClose = setup()
    await screen.findByRole('button', { name: 'CMSC 141' })
    await user.type(title(), 'DFA set fri 5pm #cmsc141 !high')
    expect(button('CMSC 141')).toHaveAttribute('aria-pressed', 'true')
    expect(day('Fri 12')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Fri 12, 17:00')).toBeInTheDocument()
    await press(user, 'Add task')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({
      method: 'POST', url: '/api/tasks',
      body: { title: 'DFA set', courseCode: 'CMSC 141', priority: 'high', dueAt: '2027-03-12T09:00:00.000Z' },
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(await screen.findByText('Added')).toBeInTheDocument()
  })

  it('is for tomorrow 23:59 unless told otherwise, and picks up a course code in the title', async () => {
    const user = userEvent.setup()
    setup()
    await screen.findByRole('button', { name: 'CMSC 141' })
    expect(screen.getByText('Tue 9, 23:59')).toBeInTheDocument()
    await user.type(title(), 'Review cmsc141 notes')
    await user.keyboard('{Enter}')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ body: { title: 'Review cmsc141 notes', courseCode: 'CMSC 141', dueAt: '2027-03-09T15:59:00.000Z' } })
  })

  it('takes the time from the wheel', async () => {
    const user = userEvent.setup()
    setup()
    await user.type(title(), 'Quiz')
    screen.getByRole('spinbutton', { name: 'Hour' }).focus()
    await user.keyboard('{ArrowDown}')
    expect(await screen.findByText('Tue 9, 00:59')).toBeInTheDocument()
  })

  it('can have no date, or one past this week, from More', async () => {
    const user = userEvent.setup()
    setup()
    await user.type(title(), 'Someday')
    await press(user, 'More')
    fireEvent.change(screen.getByLabelText('Another day'), { target: { value: '2027-04-02' } })
    expect(screen.getByText('Fri 2 Apr, 23:59')).toBeInTheDocument()
    await press(user, 'No date')
    expect(screen.getByText('no date')).toBeInTheDocument()
    await press(user, 'Add task')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ body: { dueAt: null } })
  })

  it('will not add a task without a name', async () => {
    const user = userEvent.setup()
    setup()
    await press(user, 'Add task')
    expect(await screen.findByRole('alert')).toHaveTextContent('It needs a name first.')
    expect(title()).toHaveAttribute('placeholder', 'It needs a name first.')
    expect(title()).toHaveFocus()
    expect(posts).toHaveLength(0)
  })
})

describe('repeating', () => {
  it('makes the series until the end of the semester, leaving out the skipped date', async () => {
    const user = userEvent.setup()
    const onClose = setup()
    await user.type(title(), 'Lab report')
    await press(user, 'Every Tue')
    await press(user, 'Every Thu')
    expect(await screen.findByRole('button', { name: 'Add 25 tasks' })).toBeInTheDocument()
    expect(screen.getByText('until Tue 1 Jun, at 23:59')).toBeInTheDocument()
    await press(user, 'Thu 11 Mar')
    expect(button('Thu 11 Mar')).toHaveAttribute('aria-pressed', 'false')
    await press(user, 'Add 24 tasks')
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(posts).toHaveLength(1) // nothing is created only to be deleted
    expect(posts[0]).toMatchObject({ url: '/api/tasks/series', body: { title: 'Lab report', days: [2, 4], time: '23:59', startDate: '2027-03-09', endDate: '2027-06-01', excludeDates: ['2027-03-11'] } })
    expect(await screen.findByText('Added 3 tasks')).toBeInTheDocument() // as many as the API says it made
  })

  it('Sunday is day 0 for the API', async () => {
    const user = userEvent.setup()
    setup()
    await user.type(title(), 'Reading')
    await press(user, 'More')
    await press(user, 'Every Sun')
    await press(user, 'Add 12 tasks')
    await waitFor(() => expect(posts.length).toBeGreaterThan(0))
    expect(posts[0]).toMatchObject({ body: { days: [0] } })
  })

  it('Every day and Weekdays fill the repeat row', async () => {
    const user = userEvent.setup()
    setup()
    await press(user, 'More')
    await press(user, 'Every Mon')
    await press(user, 'Every day')
    for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) expect(button(`Every ${d}`)).toHaveAttribute('aria-pressed', 'true')
    await press(user, 'Weekdays')
    expect(button('Every Sat')).toHaveAttribute('aria-pressed', 'false')
    expect(button('Every Fri')).toHaveAttribute('aria-pressed', 'true')
  })

  it('asks for an end date when the semester has none, and for a day', async () => {
    semesterEnd = null
    const user = userEvent.setup()
    setup()
    await user.type(title(), 'Lab report')
    await press(user, 'Every Tue')
    await screen.findByLabelText('Until')
    await press(user, 'Add task')
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose when the series ends.')
    await press(user, 'More')
    await press(user, 'No date')
    await press(user, 'Add task')
    expect(await screen.findByRole('alert')).toHaveTextContent('Set a due date and time for the first one.')
    expect(posts).toHaveLength(0)
  })

  it('shows what the server says is wrong', async () => {
    const user = userEvent.setup()
    setup(undefined, (url) =>
      url === '/api/tasks/series' ? json({ title: 'Invalid', status: 400, errors: { days: ['None of the chosen weekdays falls between the start and end dates.'] } }, 400) : undefined,
    )
    await user.type(title(), 'Lab report')
    await press(user, 'Every Tue')
    await press(user, /^Add \d+ tasks$/)
    expect(await screen.findByRole('alert')).toHaveTextContent('None of the chosen weekdays')
  })
})

describe('editing', () => {
  it('is prefilled and saves every field with the fold button', async () => {
    const user = userEvent.setup()
    const onClose = setup(task())
    expect(title()).toHaveValue('Essay')
    expect(title()).toHaveAttribute('maxlength', '200') // same limit as the API
    expect(screen.getByText('Fri 12, 17:00')).toBeInTheDocument()
    await press(user, 'Save')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({
      method: 'PUT', url: '/api/tasks/7',
      body: { title: 'Essay', details: 'draft', courseCode: 'CMSC 141', type: 'project', priority: 'low', dueAt: '2027-03-12T09:00:00Z' },
    })
    expect(await screen.findByText('Saved', {}, { timeout: 8000 })).toBeInTheDocument()
    await waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 8000 })
  })

  it('keeps the planned block the dialog has no fields for, and moves the day', async () => {
    const user = userEvent.setup()
    setup(task({ plannedStartAt: '2027-03-12T11:00:00Z', estimateMinutes: 90 }))
    await user.click(day('Wed 10'))
    await press(user, 'Save')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ method: 'PUT', body: { dueAt: '2027-03-10T09:00:00.000Z', plannedStartAt: '2027-03-12T11:00:00Z', estimateMinutes: 90 } })
  })

  it('says so when the save fails', async () => {
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const onClose = setup(task(), (_url, init) => (init?.method === 'PUT' ? json({}, 500) : undefined))
    await press(user, 'Save')
    expect(await screen.findByText("That didn't save. Try again", {}, { timeout: 8000 })).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('a one-off task has no repeat, series choice or delete', () => {
    setup(task({ seriesId: null }))
    expect(screen.queryByRole('group', { name: 'Repeat' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Change' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
  })

  it('a repeating task asks this one or this and later', async () => {
    const user = userEvent.setup()
    setup(seriesTask)
    expect(screen.getByRole('radio', { name: /Only this one/ })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: /This one and later/ }))
    await user.clear(title())
    await user.type(title(), 'Lab report v2')
    await press(user, 'Save')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ method: 'PUT', url: '/api/tasks/7?scope=later', body: { title: 'Lab report v2' } })
  })

  it('preselects "this and later" when the owner chose that habit', () => {
    localStorage.setItem('nx-series', '"later"')
    setup(seriesTask)
    expect(screen.getByRole('radio', { name: /This one and later/ })).toBeChecked()
    localStorage.removeItem('nx-series')
  })

  it('this one only saves without a scope', async () => {
    const user = userEvent.setup()
    setup(seriesTask)
    await press(user, 'Save')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ method: 'PUT', url: '/api/tasks/7' })
  })

  it('deletes this and later, and Undo restores every deleted task', async () => {
    const user = userEvent.setup()
    const onClose = setup(seriesTask)
    await user.click(screen.getByRole('radio', { name: /This one and later/ }))
    await press(user, 'Delete this and later')
    await waitFor(() => expect(posts).toContainEqual({ method: 'DELETE', url: '/api/tasks/7?scope=later' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(posts.filter((p) => p.url.endsWith('/restore')).map((p) => p.url)).toEqual(['/api/tasks/7/restore', '/api/tasks/8/restore']))
  })

  it('deletes only this one by default, and says so when Undo fails', async () => {
    const user = userEvent.setup()
    setup(seriesTask)
    await press(user, 'Delete this task')
    await waitFor(() => expect(posts).toContainEqual({ method: 'DELETE', url: '/api/tasks/7' }))
    failRestore = true
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Could not undo. Try again.')).toBeInTheDocument()
  })
})

describe('slips of the hand', () => {
  it('clearing the date field keeps the due date; only No date removes it', async () => {
    const user = userEvent.setup()
    setup(task())
    await press(user, 'More')
    const field = screen.getByLabelText('Another day')
    fireEvent.change(field, { target: { value: '' } })
    expect(field).toHaveValue('') // still empty, so another date can be typed
    expect(screen.getByText('Fri 12, 17:00')).toBeInTheDocument()
    fireEvent.blur(field)
    expect(field).toHaveValue('2027-03-12')
    await press(user, 'Save')
    await waitFor(() => expect(posts).toHaveLength(1))
    expect(posts[0]).toMatchObject({ body: { dueAt: '2027-03-12T09:00:00Z' } })
  })

  it('closes on the backdrop only when the press began there', async () => {
    const onClose = setup()
    const dialog = screen.getByRole('dialog')
    // A drag out of the title box ends as a click on the dialog itself.
    fireEvent.pointerDown(title())
    fireEvent.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.pointerDown(dialog)
    fireEvent.click(dialog)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('never offers to add 0 tasks when the semester ends before the chosen day', async () => {
    semesterEnd = '2027-03-01'
    const user = userEvent.setup()
    setup()
    await user.type(title(), 'Lab report')
    await press(user, 'Every Tue')
    await screen.findByLabelText('Until')
    expect(screen.queryByRole('button', { name: 'Add 0 tasks' })).not.toBeInTheDocument()
    expect(screen.queryByText(/^until Mon 1 Mar/)).not.toBeInTheDocument()
    await press(user, 'Add task')
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose when the series ends.')
    expect(posts).toHaveLength(0)
  })

  it('pressing Delete twice sends one delete and shows no error', async () => {
    const onClose = setup(seriesTask)
    fireEvent.click(button('Delete this task'))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    // The dialog is still fading out, with the button under the pointer.
    fireEvent.click(button('Delete this task'))
    await new Promise((done) => setTimeout(done, 50))
    expect(posts.filter((p) => p.method === 'DELETE')).toHaveLength(1)
  })
})
