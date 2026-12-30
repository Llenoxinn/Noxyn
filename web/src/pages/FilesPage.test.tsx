import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { createQueryClient } from '../api/hooks'
import { ToastProvider } from '../components/ui'
import type { StoredFile } from '../features/files/api'
import { Sound } from '../lib/sound'

const courses = ['ARTS 1', 'MATH 10', 'CMSC 106', 'CMSC 127', 'CMSC 133', 'CMSC 141', 'PE 2'].map((code) => ({ code, title: code, type: 'Major', units: 3, credited: true }))
const file = (over: Partial<StoredFile>): StoredFile => ({ id: 1, courseCode: 'CMSC 127', name: 'Module 8: Normalization', kind: 'pdf', week: 8, isSyllabus: false, pageCount: 41, currentPage: 12, size: 10, addedAt: '2027-03-01T00:00:00Z', missing: false, ...over })
const syllabus = file({ id: 9, name: 'CMSC 127 syllabus', isSyllabus: true, week: null, currentPage: 0, pageCount: 2 })
const read = { weeks: ['Files and records', 'The relational model', 'ER diagrams', 'Midterm'], grade: [{ label: 'Exercises', percent: 40 }, { label: 'Final', percent: 60 }], dates: [{ title: 'Midterm', date: '2027-03-10', type: 'exam' }], unreadWeeks: [] as string[], unreadGrade: [] as string[] }

interface Call {
  method: string
  url: string
  body: unknown
}

let calls: Call[] = []

function mockApi(files: StoredFile[], extra: Record<string, unknown> = {}) {
  const answers: Record<string, unknown> = {
    'GET /api/courses': courses,
    'GET /api/files': files,
    'GET /api/semester': { startDate: '2027-01-19', endDate: '2027-06-01' },
    'GET /api/files/9/syllabus': read,
    'GET /api/review/stats': { total: 0, byCourse: [], nextDueAt: null },
    'GET /api/files/1/pages/12/text': { page: 12, width: 100, height: 130, lines: [] },
    ...extra,
  }
  calls = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body })
      const key = `${method} ${url.split('?')[0]}`
      const answer = key in answers ? answers[key] : method === 'GET' ? [] : {}
      return typeof answer === 'function' ? (answer as () => Promise<Response>)() : Promise.resolve(Response.json(answer))
    }),
  )
}

const sent = (method: string, path: string) => calls.filter((c) => c.method === method && c.url.split('?')[0] === path)

function open(path: string) {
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

/** The lesson from the shell: act after the page has been up a while, not at once. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 500)))

beforeEach(() => {
  localStorage.clear()
  Sound.on = false
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-03-08T05:10:00Z') })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the shelf', () => {
  it('says the modules are still in the portal when there are none', async () => {
    mockApi([])
    open('/files')
    expect(await screen.findByRole('heading', { name: 'Your modules are still in the portal.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose files' })).toBeInTheDocument()
  })

  it('shows the binders, the week plan and the modules by week', async () => {
    mockApi([file({}), file({ id: 2, name: 'Module 7: Joins', week: 7, currentPage: 26, pageCount: 26 }), syllabus])
    open('/files/cmsc127')
    expect(await screen.findByRole('button', { name: /CMSC 127/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /CMSC 127/ })).toHaveTextContent('2')
    expect(screen.getByRole('heading', { name: 'This week' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Module 8: Normalization/ })).toHaveTextContent('page 12 of 41')
    expect(screen.getByRole('link', { name: /Module 7: Joins/ })).toHaveTextContent('26 pages, read')
    // Week 8 of the semester is past the end of this four-week plan, so no week is marked as this one.
    expect(await screen.findByText('week 8 of 20')).toBeInTheDocument()
    expect(screen.getByText('All 4 weeks')).toBeInTheDocument()
    expect(screen.getByText('Midterm Wed 10 Mar')).toBeInTheDocument()
  })

  it('takes a moved syllabus off the shelf from the shelf itself', async () => {
    mockApi([file({}), { ...syllabus, missing: true }], { 'DELETE /api/files/9': { trashId: 'abc' } })
    const user = userEvent.setup()
    open('/files/cmsc127')
    await user.click(await screen.findByRole('button', { name: 'Take it off' }))
    await waitFor(() => expect(sent('DELETE', '/api/files/9')).toHaveLength(1))
  })

  it('leaves an unread week blank and shows its row word for word', async () => {
    const partly = { weeks: [null, 'The relational model', 'ER diagrams', 'Weak entities', 'Mapping', 'Select', 'Joins', null], grade: [], dates: [], unreadWeeks: ['Week I : Files and records'], unreadGrade: ['Exercises 20%'] }
    mockApi([syllabus], { 'GET /api/files/9/syllabus': partly })
    open('/files/cmsc127')
    expect(await screen.findByText('Week I : Files and records')).toBeInTheDocument()
    expect(screen.getByText('Exercises 20%')).toBeInTheDocument()
    // Week 8 is this week and was not read: no heading is made up for it.
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.getByTitle('Week 1')).toBeInTheDocument()
  })

  it('leaves a date outside the semester unticked', async () => {
    const dates = [{ title: 'Midterm', date: '2027-03-10', type: 'exam' }, { title: 'Old final', date: '2026-05-25', type: 'exam' }]
    mockApi([syllabus], { 'GET /api/files/9/syllabus': { ...read, dates } })
    const user = userEvent.setup()
    open('/files/cmsc127')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add to Tasks' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Add to Tasks' }))
    const dialog = screen.getByRole('dialog', { name: 'Check the dates' })
    expect(within(dialog).getByRole('button', { name: 'Midterm' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByRole('button', { name: 'Old final' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('does not add dates while the task list is loading', async () => {
    mockApi([syllabus], { 'GET /api/tasks': () => new Promise<Response>(() => {}) })
    open('/files/cmsc127')
    expect(await screen.findByRole('button', { name: 'Add to Tasks' })).toBeDisabled()
  })

  it('does not add dates when the task list failed, and says so', async () => {
    mockApi([syllabus], { 'GET /api/tasks': () => Promise.resolve(new Response(null, { status: 500 })) })
    open('/files/cmsc127')
    expect(await screen.findByText('Your tasks did not load, so these dates cannot be added yet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add to Tasks' })).toBeDisabled()
  })

  it('shows the rows of a plan too short to draw', async () => {
    mockApi([syllabus], { 'GET /api/files/9/syllabus': { ...read, weeks: [], unreadWeeks: ['Week 1: Files and records'] } })
    open('/files/cmsc127')
    expect(await screen.findByText('Week 1: Files and records')).toBeInTheDocument()
    expect(screen.queryByText(/has no week plan/)).not.toBeInTheDocument()
    expect(screen.queryByText('grading only')).not.toBeInTheDocument()
  })

  it.each([
    ['CMSC 141 syllabus.pdf', true],
    ['CMSC 141 syllabus.docx', false],
  ])('promises to read %s only if it is a PDF', async (name, promised) => {
    mockApi([file({})])
    const user = userEvent.setup()
    open('/files/cmsc141')
    await screen.findByRole('button', { name: /Drop files here/ })
    await user.upload(screen.getByLabelText('Choose files'), new File(['x'], name))
    const dialog = screen.getByRole('dialog', { name: 'Add to the shelf' })
    expect(within(dialog).getByText('This is the syllabus')).toBeInTheDocument()
    expect(within(dialog).queryByText(/reads its weeks, grading and dates/) !== null).toBe(promised)
  })

  it('says a course without files came without paperwork', async () => {
    mockApi([file({})])
    open('/files/pe2')
    expect(await screen.findByRole('heading', { name: 'PE 2 came without paperwork.' })).toBeInTheDocument()
  })

  it('asks for the course and week, then sends the file itself', async () => {
    mockApi([file({})], { 'POST /api/files': file({ id: 3 }) })
    const user = userEvent.setup()
    open('/files/cmsc141')
    await screen.findByRole('button', { name: /Drop files here/ })
    await settle()

    const pdf = new File(['%PDF-1.4'], 'Module 3.pdf', { type: 'application/pdf' })
    await user.upload(screen.getByLabelText('Choose files'), pdf)
    const dialog = screen.getByRole('dialog', { name: 'Add to the shelf' })
    expect(within(dialog).getByRole('button', { name: /CMSC 141/ })).toHaveAttribute('aria-pressed', 'true')
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Week' }), '3')
    await user.click(within(dialog).getByRole('button', { name: 'Add to the shelf' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const [post] = sent('POST', '/api/files')
    expect(post.url).toBe('/api/files?courseCode=CMSC+141&name=Module+3.pdf&week=3')
    expect(post.body).toBe(pdf)
  })

  it('checks the dates before adding them, due at the end of the Manila day, and can undo', async () => {
    mockApi([syllabus], { 'POST /api/tasks': { id: 41 }, 'GET /api/tasks': [] })
    const user = userEvent.setup()
    open('/files/cmsc127')
    // The button is there before it works: it waits for the task list, so a date is not added twice.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Add to Tasks' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Add to Tasks' }))
    expect(sent('POST', '/api/tasks')).toHaveLength(0)

    const dialog = screen.getByRole('dialog', { name: 'Check the dates' })
    fireEvent.change(within(dialog).getByLabelText('Date of Midterm'), { target: { value: '2027-03-12' } })
    await user.click(within(dialog).getByRole('button', { name: 'Add to Tasks' }))

    expect(await screen.findByText('1 date added')).toBeInTheDocument()
    expect(sent('POST', '/api/tasks')[0].body).toEqual({ title: 'Midterm', courseCode: 'CMSC 127', type: 'exam', priority: 'normal', dueAt: '2027-03-12T15:59:00.000Z' })
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(sent('DELETE', '/api/tasks/41')).toHaveLength(1))
  })

  it('shows Added when every date is already a task', async () => {
    mockApi([syllabus], { 'GET /api/tasks': [{ id: 1, title: 'Midterm', dueAt: '2027-03-10T15:59:00Z' }] })
    open('/files/cmsc127')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Added' })).toBeDisabled())
  })
})

describe('the reader', () => {
  it('turns a page and saves where you are', async () => {
    mockApi([file({})])
    const user = userEvent.setup()
    open('/files/cmsc127/1')
    expect(await screen.findByText('12 of 41')).toBeInTheDocument()
    await settle()

    await user.click(screen.getByRole('button', { name: 'Page after' }))

    expect(await screen.findByText('13 of 41')).toBeInTheDocument()
    expect(sent('PATCH', '/api/files/1')[0].body).toEqual({ currentPage: 13 })
    expect(screen.getByRole('img')).toHaveAttribute('src', '/api/files/1/pages/13?v=10')
    expect(screen.getByRole('button', { name: 'Page 13' })).toHaveAttribute('aria-current', 'page')
  })

  it('counts opening a PDF as reading page 1', async () => {
    mockApi([file({ currentPage: 0 })])
    open('/files/cmsc127/1')
    await waitFor(() => expect(sent('PATCH', '/api/files/1')[0]?.body).toEqual({ currentPage: 1 }))
  })

  it('takes a file off the shelf and puts it back with Undo', async () => {
    mockApi([file({})], { 'DELETE /api/files/1': { trashId: 'abc' } })
    const user = userEvent.setup()
    open('/files/cmsc127/1')
    await user.click(await screen.findByRole('button', { name: 'Take it off the shelf' }))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(sent('POST', '/api/files/trash/abc/restore')).toHaveLength(1))
  })

  it('asks for the page count again once the first page of an uncounted PDF is drawn', async () => {
    const files = [file({ pageCount: null, currentPage: 0 })]
    mockApi(files, { 'GET /api/files/1/pages/1/text': { page: 1, width: 100, height: 130, lines: [] } })
    open('/files/cmsc127/1')
    const image = await screen.findByRole('img')
    expect(screen.queryByRole('button', { name: 'Page after' })).not.toBeInTheDocument()

    files[0] = file({ pageCount: 3, currentPage: 0 })
    fireEvent.load(image)

    expect(await screen.findByText('1 of 3')).toBeInTheDocument()
  })

  it('adds a card as Q and A lines to the note last written in', async () => {
    mockApi([file({})], {
      'GET /api/notes': [{ id: 5, courseCode: 'CMSC 127', title: 'Normal forms', tags: [] }],
      'GET /api/notes/5': { id: 5, courseCode: 'CMSC 127', title: 'Normal forms', body: 'BCNF', tags: ['x'] },
      'PUT /api/notes/5': { id: 5, title: 'Normal forms', tags: [] },
    })
    const user = userEvent.setup()
    open('/files/cmsc127/1')
    await user.click(await screen.findByRole('button', { name: 'Drop it in' }))
    expect(await screen.findByText('A card needs both sides.')).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Question' }), 'What is BCNF?')
    await user.type(screen.getByRole('textbox', { name: 'Answer' }), 'Every determinant is a key.')
    await user.click(screen.getByRole('button', { name: 'Drop it in' }))

    await waitFor(() => expect(sent('PUT', '/api/notes/5')).toHaveLength(1))
    expect(sent('PUT', '/api/notes/5')[0].body).toEqual({ courseCode: 'CMSC 127', title: 'Normal forms', body: 'BCNF\n\nQ: What is BCNF?\nA: Every determinant is a key.\n', tags: ['x'] })
    expect(await screen.findByText('card, box 1')).toBeInTheDocument()
    expect(screen.getByText('In box 1. Due today.')).toBeInTheDocument()
  })

  it('starts a note named after the file when the course has none', async () => {
    mockApi([file({})], { 'POST /api/notes': { id: 6, title: 'Module 8: Normalization', tags: [] } })
    const user = userEvent.setup()
    open('/files/cmsc127/1')
    await user.type(await screen.findByRole('textbox', { name: 'Question' }), 'q')
    await user.type(screen.getByRole('textbox', { name: 'Answer' }), 'a')
    await user.click(screen.getByRole('button', { name: 'Drop it in' }))
    await waitFor(() => expect(sent('POST', '/api/notes')[0]?.body).toEqual({ courseCode: 'CMSC 127', title: 'Module 8: Normalization', body: 'Q: q\nA: a\n', tags: [] }))
  })

  it('highlights the words selected on the page', async () => {
    mockApi([file({})], {
      'GET /api/files/1/pages/12/text': { page: 12, width: 100, height: 130, lines: [{ text: 'keep splitting', x: 0.1, y: 0.2, w: 0.5, h: 0.03 }] },
      'POST /api/files/1/highlights': { id: 3 },
    })
    const user = userEvent.setup()
    open('/files/cmsc127/1')
    const line = await screen.findByText('keep splitting')
    await settle()

    const range = document.createRange()
    range.selectNodeContents(line)
    act(() => {
      document.getSelection()!.removeAllRanges()
      document.getSelection()!.addRange(range)
      document.dispatchEvent(new Event('selectionchange'))
    })
    await user.click(screen.getByRole('button', { name: 'Highlight' }))

    expect(await screen.findByText('Saved with this file, not inside it.')).toBeInTheDocument()
    expect(sent('POST', '/api/files/1/highlights')[0].body).toEqual({ page: 12, text: 'keep splitting', position: [0.1, 0.2, 0.5, 0.03] })
  })

  it('says a file moved when its copy is gone', async () => {
    mockApi([file({ missing: true })])
    open('/files/cmsc127/1')
    expect(await screen.findByRole('heading', { name: 'That file moved out.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Find it' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Take it off' })).toBeInTheDocument()
  })
})
