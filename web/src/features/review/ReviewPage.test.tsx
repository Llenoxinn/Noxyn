import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import type { ReviewCard, ReviewStats } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { ReviewPage } from '../../pages/ReviewPage'

const card = (n: number, courseCode = 'CMSC 141'): ReviewCard => ({
  cardKey: `key${n}`,
  noteId: 1,
  noteTitle: 'DFA basics',
  courseCode,
  question: `Question ${n}?`,
  answer: `Answer ${n}`,
  box: 1,
  dueAt: '2026-12-09T00:00:00Z',
})

const trace = (n: number): ReviewCard => ({
  ...card(n),
  question: `What is left ${n}?`,
  answer: 'MOV.',
  kind: 'trace',
  payload: JSON.stringify({ lang: 'asm', src: 'mov eax, 4', out: 'eax', answer: '4' }),
})

const courses = [
  { code: 'CMSC 141', title: 'Theory', type: 'Major', units: 3, credited: true },
  { code: 'PE 2', title: '', type: 'PE', units: 2, credited: false },
]

type Stats = Omit<ReviewStats, 'byCourse'> & { byCourse?: ReviewStats['byCourse'] }

function stub(due: ReviewCard[], stats: Partial<Stats> = {}, notes: { id: number }[] = [], post?: (url: string) => Promise<Response>) {
  const all: ReviewStats = { total: due.length, byCourse: [], nextDueAt: null, boxes: [due.length, 0, 0, 0, 0], coming: Array<number>(14).fill(0), questions: 0, ...stats }
  const fn = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'POST') return post ? post(url) : Promise.resolve(Response.json(due[0]))
    if (url.startsWith('/api/review/due')) return Promise.resolve(Response.json(due))
    if (url.startsWith('/api/review/stats')) return Promise.resolve(Response.json(all))
    if (url.startsWith('/api/courses')) return Promise.resolve(Response.json(courses))
    if (url.startsWith('/api/notes')) return Promise.resolve(Response.json(notes))
    return Promise.resolve(Response.json([]))
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>
}

function renderAt(path: string, ui = <ReviewPage />) {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>{ui}</ToastProvider>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('ReviewPage', () => {
  it('reveals with Space, grades with 1 and 2, then summarizes with the next due date', async () => {
    const fn = stub([card(1), card(2)], { nextDueAt: '2026-12-11T04:00:00Z' })
    const user = userEvent.setup()
    renderAt('/review')

    expect(await screen.findByText('Question 1?')).toBeInTheDocument()
    expect(screen.queryByText('Answer 1')).not.toBeInTheDocument()
    await user.keyboard(' ')
    expect(screen.getByText('Answer 1')).toBeInTheDocument()
    await user.keyboard('2')

    expect(await screen.findByText('Question 2?')).toBeInTheDocument()
    await user.keyboard(' ')
    await user.keyboard('1')

    expect(await screen.findByText('Brain full. Go eat.')).toBeInTheDocument()
    expect(await screen.findByText('2 cards in 1 minute, one missed. The next 0 come tomorrow.')).toBeInTheDocument()
    expect(screen.getByText(/Next review/)).toHaveTextContent('Dec 11')
    const posts = fn.mock.calls.filter(([, init]) => init?.method === 'POST')
    expect(posts.map(([url, init]) => [url, JSON.parse(String(init?.body))])).toEqual([
      ['/api/review/key1', { result: 'good' }],
      ['/api/review/key2', { result: 'again' }],
    ])
  })

  it('ignores 1 and 2 until the answer is shown', async () => {
    stub([card(1)])
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.keyboard('2')
    expect(screen.getByText('Question 1?')).toBeInTheDocument()
    expect(screen.queryByText('Brain full. Go eat.')).not.toBeInTheDocument()
  })

  it('filters by the course query parameter', async () => {
    const fn = stub([card(1)])
    renderAt('/review?course=CMSC%20141')
    await screen.findByText('Question 1?')
    expect(fn.mock.calls.some(([url]) => String(url) === '/api/review/due?courseCode=CMSC+141')).toBe(true)
    expect(fn.mock.calls.some(([url]) => String(url) === '/api/review/stats?course=CMSC+141')).toBe(true)
    expect(fn.mock.calls.some(([url]) => String(url).startsWith('/api/export'))).toBe(false)
  })

  it('shows an empty state when nothing is due, with the next date', async () => {
    stub([], { nextDueAt: '2026-12-12T00:00:00Z', boxes: [0, 0, 1, 0, 0] })
    renderAt('/review')
    expect(await screen.findByText('Brain full. Go eat.')).toBeInTheDocument()
    expect(screen.queryByText(/0 cards/)).not.toBeInTheDocument()
    expect(screen.getByText(/Next review/)).toHaveTextContent('Sat, Dec 12')
    expect(screen.queryByText(/Q: and A:/)).not.toBeInTheDocument()
  })

  it('says how cards are made when there are none at all', async () => {
    stub([])
    renderAt('/review')
    expect(await screen.findByText('Write Q: and A: lines in a note and they become cards.')).toBeInTheDocument()
  })

  it('names the box and the wait on the grade buttons, stopping at box 5', async () => {
    stub([{ ...card(1), box: 2 }, { ...card(2), box: 5 }])
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.click(screen.getByRole('button', { name: /Turn it over/ }))
    expect(await screen.findByRole('button', { name: /Got it/ })).toHaveTextContent('box 3, back in 4 days')
    expect(screen.getByRole('button', { name: /Again/ })).toHaveTextContent('box 1, back today')
    // The keyboard stays on the card, then moves to the next card's button.
    expect(screen.getByRole('button', { name: 'Answer' })).toHaveFocus()
    await user.click(screen.getByRole('button', { name: /Got it/ }))
    await screen.findByText('Question 2?')
    expect(screen.getByRole('button', { name: /Turn it over/ })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('button', { name: /Got it/ })).toHaveTextContent('box 5, back in 16 days')
  })

  it('turns the card with Space after the page has been up a while', async () => {
    stub([card(1)])
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await new Promise((r) => setTimeout(r, 600))
    await user.keyboard(' ')
    expect(screen.getByText('Answer 1')).toBeInTheDocument()
  })

  const posted = (fn: ReturnType<typeof stub>) => fn.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => url)
  const refused = () => Response.json({ title: 'no' }, { status: 500 })

  /** A view transition that waits to be told to draw, as the real one waits for the next frame. */
  function held() {
    const frames: (() => void)[] = []
    Object.assign(document, { startViewTransition: (draw: () => void) => void frames.push(draw) })
    return { draw: () => act(() => frames.splice(0).forEach((f) => f())), restore: () => Reflect.deleteProperty(document, 'startViewTransition') }
  }

  it('sends one grade per card when the key arrives twice before the next card is drawn', async () => {
    const fn = stub([card(1), card(2)])
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    const frames = held()
    await user.keyboard(' ')
    await user.keyboard('11')
    frames.draw()
    frames.restore()
    expect(posted(fn)).toEqual(['/api/review/key1'])
    expect(screen.getByText('Question 2?')).toBeInTheDocument()
    await user.keyboard(' 2')
    // The missed round asks card 1 again: it can be graded again.
    await user.click(await screen.findByRole('button', { name: 'Review 1 missed' }))
    await user.keyboard(' 2')
    expect(await screen.findByText('1 card in 1 minute, none missed. The next 0 come tomorrow.')).toBeInTheDocument()
    expect(posted(fn)).toEqual(['/api/review/key1', '/api/review/key2', '/api/review/key1'])
  })

  it('brings a card back when its grade could not be saved, even after the done screen', async () => {
    let refuse: (() => void) | undefined
    const fn = stub([card(1), card(2)], {}, [], (url) =>
      url.endsWith('key1') && !refuse ? new Promise((reply) => (refuse = () => reply(refused()))) : Promise.resolve(Response.json(card(1))),
    )
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.keyboard(' 1')
    await screen.findByText('Question 2?')
    await user.keyboard(' 2')
    expect(await screen.findByRole('button', { name: 'Review 1 missed' })).toBeInTheDocument()

    await act(async () => refuse!())
    expect(await screen.findByText('Could not save that answer')).toBeInTheDocument()
    expect(screen.getByText('Question 1?')).toBeInTheDocument()
    expect(screen.queryByText('Brain full. Go eat.')).not.toBeInTheDocument()
    await user.keyboard(' 2')
    expect(await screen.findByText('2 cards in 1 minute, none missed. The next 0 come tomorrow.')).toBeInTheDocument()
    expect(posted(fn)).toEqual(['/api/review/key1', '/api/review/key2', '/api/review/key1'])
  })

  it('leaves the card on screen alone when an earlier grade fails, and asks that one last', async () => {
    let refuse: (() => void) | undefined
    stub([card(1), card(2), card(3)], {}, [], () =>
      refuse ? Promise.resolve(Response.json(card(1))) : new Promise((reply) => (refuse = () => reply(refused()))),
    )
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.keyboard(' 2')
    await screen.findByText('Question 2?')
    await user.keyboard(' ')
    await act(async () => refuse!())
    expect(screen.getByText('Answer 2')).toBeInTheDocument()
    await user.keyboard('2')
    await screen.findByText('Question 3?')
    await user.keyboard(' 2')
    expect(await screen.findByText('Question 1?')).toBeInTheDocument()
  })

  it('keeps a card whose grade failed before the next one was drawn', async () => {
    let calls = 0
    stub([card(1)], {}, [], () => Promise.resolve(calls++ ? Response.json(card(1)) : refused()))
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    const frames = held()
    await user.keyboard(' 2')
    expect(await screen.findByText('Could not save that answer')).toBeInTheDocument()
    frames.draw()
    frames.restore()
    expect(screen.getByText('Question 1?')).toBeInTheDocument()
    await user.keyboard(' 2')
    expect(await screen.findByText('Brain full. Go eat.')).toBeInTheDocument()
    expect(calls).toBe(2)
  })

  it('skips a card that disappeared mid-session (404) so the session can finish', async () => {
    const fn = stub([card(1), card(2)], {}, [], (url) =>
      Promise.resolve(url.endsWith('key1') ? Response.json({ title: 'Not Found' }, { status: 404 }) : Response.json(card(2))),
    )
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.keyboard(' 2')
    expect(await screen.findByText('That card is no longer in its note, so it was skipped.')).toBeInTheDocument()
    await screen.findByText('Question 2?')
    await user.keyboard(' 2')
    expect(await screen.findByText('Brain full. Go eat.')).toBeInTheDocument()
    expect(posted(fn)).toEqual(['/api/review/key1', '/api/review/key2'])
  })

  it('runs the missed cards again', async () => {
    const fn = stub([card(1), card(2)])
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.keyboard(' 1')
    await screen.findByText('Question 2?')
    await user.keyboard(' 2')
    await user.click(await screen.findByRole('button', { name: 'Review 1 missed' }))
    expect(await screen.findByText('Question 1?')).toBeInTheDocument()
    expect(screen.getByText('1 of 1')).toBeInTheDocument()
    await user.keyboard(' 2')
    expect(await screen.findByText('1 card in 1 minute, none missed. The next 0 come tomorrow.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /missed/ })).not.toBeInTheDocument()
    expect(fn.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(3)
  })

  it('says there are no code questions yet, and keeps the place in the cards', async () => {
    stub([card(1), card(2)])
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.keyboard(' 2')
    await screen.findByText('Question 2?')
    for (const tab of [/^Code/, /^Trace/]) {
      await user.click(screen.getByRole('button', { name: tab }))
      expect(screen.getByText('No code questions yet.')).toBeInTheDocument()
      expect(screen.queryByText('Question 2?')).not.toBeInTheDocument()
    }
    await user.keyboard(' 2')
    await user.click(screen.getByRole('button', { name: /^All/ }))
    expect(screen.getByText('Question 2?')).toBeInTheDocument()
    expect(screen.queryByText('Answer 2')).not.toBeInTheDocument()
  })

  it('shows the next fourteen days from the stats', async () => {
    const coming = Array<number>(14).fill(0)
    coming[0] = 2
    coming[3] = 5
    stub([card(1)], { coming })
    renderAt('/review')
    expect(await screen.findByText('7 in 14 days')).toBeInTheDocument()
    expect(screen.getByText('tomorrow, 2')).toBeInTheDocument()
  })

  it('counts and asks the code questions, and grades them like cards', async () => {
    const fn = stub([card(1), trace(2), trace(3)], { questions: 2 })
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    expect(screen.getByRole('button', { name: /^Cards/ })).toHaveTextContent('1')
    expect(screen.getByRole('button', { name: /^Trace/ })).toHaveTextContent('2')
    await user.click(screen.getByRole('button', { name: /^Trace/ }))
    expect(screen.getByRole('heading', { name: 'What is left 2?' })).toBeInTheDocument()
    expect(screen.getByText('1 of 2')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: 'Your answer' }), '4{Enter}')
    await user.click(await screen.findByRole('button', { name: /Got it/ }))
    await user.type(await screen.findByRole('textbox', { name: 'Your answer' }), '4{Enter}')
    expect(screen.getByText('2 of 2')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /Again/ }))
    // The last of its kind: back to what is left.
    expect(await screen.findByText('Question 1?')).toBeInTheDocument()
    expect(screen.getByText('3 of 3')).toBeInTheDocument()
    await user.keyboard(' 2')
    expect(await screen.findByText('3 cards in 1 minute, one missed. The next 0 come tomorrow.')).toBeInTheDocument()
    expect(fn.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => url)).toEqual(['/api/review/key2', '/api/review/key3', '/api/review/key1'])
    await user.click(screen.getByRole('button', { name: 'Review 1 missed' }))
    expect(await screen.findByRole('textbox', { name: 'Your answer' })).toHaveValue('')
  })

  it.each([
    [[{ id: 7 }, { id: 3 }], '/notes/7'],
    [[], '/notes'],
  ])('opens a note to write a question in (%j)', async (notes, where) => {
    stub([card(1)], {}, notes)
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.click(screen.getByRole('button', { name: /^Code/ }))
    await new Promise((r) => setTimeout(r, 50))
    await user.click(screen.getByRole('button', { name: 'Write one' }))
    expect(screen.getByTestId('where')).toHaveTextContent(where)
  })

  it('does not say there are no code questions when some are only not due', async () => {
    stub([card(1)], { questions: 3 })
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.click(screen.getByRole('button', { name: /^Code/ }))
    expect(screen.getByRole('heading', { name: 'Brain full. Go eat.' })).toBeInTheDocument()
    expect(screen.queryByText('No code questions yet.')).not.toBeInTheDocument()
  })

  it('offers each course that has cards due, and filters to it', async () => {
    const fn = stub([card(1)], { total: 3, byCourse: [{ courseCode: 'CMSC 127', due: 2 }, { courseCode: 'CMSC 141', due: 1 }], nextDueAt: null })
    const user = userEvent.setup()
    renderAt('/review')
    await screen.findByText('Question 1?')
    await user.click(await screen.findByRole('button', { name: /CMSC 127/ }))
    await waitFor(() => expect(fn.mock.calls.some(([url]) => String(url) === '/api/review/due?courseCode=CMSC+127')).toBe(true))
    expect(await screen.findByRole('button', { name: /CMSC 127/ })).toHaveAttribute('aria-pressed', 'true')
  })
})
