import { QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import type { ScheduleSlot, Semester, TaskItem } from '../api/types'
import { ToastProvider } from '../components/ui'
import { CommandsProvider } from '../shell/commands'
import { CalendarPage } from './CalendarPage'

const task = (over: Partial<TaskItem>): TaskItem => ({
  id: 1, title: 'Task', details: null, courseCode: 'CMSC 141', type: 'reading', priority: 'normal',
  dueAt: null, completedAt: null, createdAt: '2027-03-01T00:00:00Z', updatedAt: '2027-03-01T00:00:00Z', ...over,
})
const at = (day: string, hhmm: string) => `${day}T${hhmm}:00+08:00`
const slot = (id: number, courseCode: string, dayOfWeek: number, startTime: string, endTime: string, over: Partial<ScheduleSlot> = {}): ScheduleSlot => ({
  id, courseCode, dayOfWeek: dayOfWeek as ScheduleSlot['dayOfWeek'], startTime, endTime, room: null, kind: 'lecture', ...over,
})
const SLOTS = [slot(1, 'CMSC 133', 1, '14:30', '17:30', { kind: 'lab', room: 'ICS Lab 2' }), slot(2, 'ARTS 1', 4, '08:30', '10:00')]
const SEMESTER: Semester = { startDate: '2027-01-19', endDate: '2027-06-01' }
const TASKS = () => [
  task({ id: 1, title: 'Reading: Sipser ch. 2', details: 'pp 40-60', priority: 'high', dueAt: at('2027-03-07', '18:00') }),
  task({ id: 2, title: 'Fitness log', courseCode: 'PE 2', estimateMinutes: 30 }),
  task({ id: 3, title: 'ER diagram', courseCode: 'CMSC 127', type: 'project', plannedStartAt: at('2027-03-08', '11:30'), estimateMinutes: 90, dueAt: at('2027-03-08', '14:00') }),
]

let tasks: TaskItem[] = []
let puts: Record<string, unknown>[] = []
let failPut = false

function setup({ slots = SLOTS, semester = SEMESTER, list = TASKS() } = {}) {
  tasks = list
  puts = []
  failPut = false
  const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const body = JSON.parse(init.body as string)
      puts.push(body)
      if (failPut) return json({ title: 'no' }, 500)
      const id = Number(url.split('/').pop())
      tasks = tasks.map((t) => (t.id === id ? { ...t, ...body } : t))
      return json(tasks.find((t) => t.id === id))
    }
    if (url.startsWith('/api/schedule')) return json(slots)
    if (url.startsWith('/api/semester')) return json(semester)
    return json(tasks)
  }))
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <ToastProvider>
        <CommandsProvider>
          <MemoryRouter>
            <CalendarPage />
          </MemoryRouter>
        </CommandsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-08T13:10:00+08:00'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const ready = () => screen.findByRole('heading', { name: '8 to 14 Mar' })
const column = (day: string) => document.querySelector<HTMLElement>(`.day[data-d="${day}"]`)!
const block = (id: number) => document.querySelector<HTMLElement>(`[data-plan="${id}"]`)!
const toast = () => document.querySelector<HTMLElement>('#toast')!

/** Drags from an element to an hour of a day. The grid's top is y=100, 46 px an hour from 07:00. */
function drag(from: Element, day: string, hour: number, { drop = true } = {}) {
  const col = column(day)
  vi.spyOn(col.querySelector('[data-slots]')!, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect)
  document.elementsFromPoint = () => [col]
  const point = { clientX: 300, clientY: 100 + (hour - 7) * 46 }
  fireEvent.pointerDown(from, { button: 0, clientX: 0, clientY: 0 })
  fireEvent.pointerMove(window, point)
  if (drop) fireEvent.pointerUp(window, point)
}
const settle = () => act(() => new Promise((r) => setTimeout(r, 30)))

describe('Calendar week', () => {
  it('draws the Monday week with classes, plans, due times and totals', async () => {
    setup()
    await ready()
    expect([...document.querySelectorAll('.day header > span')].map((e) => e.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(within(column('2027-03-08')).getByRole('link', { name: /CMSC 133 lab/ })).toHaveAttribute('href', '/courses/CMSC%20133')
    expect(column('2027-03-08').querySelector('header small')).toHaveTextContent('3 h of class')
    expect(block(3)).toHaveTextContent('11:30 to 13:00')
    expect(column('2027-03-08').querySelector('.duec')).toHaveTextContent('ER diagram14:00')
    expect(document.querySelector('.rail dl')).toHaveTextContent('In class4.5 hPlanned1.5 hDue1')
    expect(document.querySelector('.nowt')).toHaveTextContent('13:10')
    expect(document.querySelector('.inbox .sec span')).toHaveTextContent('2 without a time')
  })

  it("keeps a class to its own dates, else the semester's", async () => {
    setup({ slots: [slot(1, 'MATH 10', 1, '10:00', '11:00', { endDate: '2027-03-09' }), slot(2, 'CMSC 106', 1, '13:00', '14:00')], semester: { startDate: '2027-01-19', endDate: '2027-03-14' } })
    await ready()
    expect(column('2027-03-08').querySelectorAll('a.blk')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Week after' }))
    expect(await screen.findByRole('heading', { name: '15 to 21 Mar' })).toBeInTheDocument()
    expect(column('2027-03-15').querySelectorAll('a.blk')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'This week' }))
    expect(await ready()).toBeInTheDocument()
  })

  it('refuses a drop on a class and says who has the hour', async () => {
    setup()
    await ready()
    const source = screen.getByText('Reading: Sipser ch. 2', { selector: '.inbox b' })
    drag(source, '2027-03-08', 15, { drop: false })
    expect(document.querySelector('.blk.ghost.no')).toHaveTextContent('CMSC 133 is there')
    fireEvent.pointerUp(window)
    await settle()
    expect(puts).toHaveLength(0)
    expect(toast()).toHaveTextContent('CMSC 133 already has that hourDrop it on a free gap.')
  })

  it('plans a dropped task without touching its due time, and Undo takes it back off', async () => {
    setup()
    await ready()
    await new Promise((r) => setTimeout(r, 550))
    drag(screen.getByText('Reading: Sipser ch. 2', { selector: '.inbox b' }), '2027-03-11', 11)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toEqual({
      title: 'Reading: Sipser ch. 2', details: 'pp 40-60', courseCode: 'CMSC 141', type: 'reading', priority: 'high',
      dueAt: at('2027-03-07', '18:00'), plannedStartAt: '2027-03-11T02:30:00.000Z', estimateMinutes: 60,
    })
    expect(within(column('2027-03-11')).getByRole('group')).toHaveTextContent('10:30 to 11:30')
    await waitFor(() => expect(toast()).toHaveTextContent('Thu 11, 10:30 to 11:30Reading: Sipser ch. 2'))
    fireEvent.click(within(toast()).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toMatchObject({ plannedStartAt: null, estimateMinutes: null, dueAt: at('2027-03-07', '18:00') })
    expect(column('2027-03-11').querySelector('[data-plan]')).toBeNull()
  })

  it('moves a planned block by dragging it, and Escape or a drop outside saves nothing', async () => {
    setup()
    await ready()
    drag(block(3), '2027-03-10', 12, { drop: false })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.pointerUp(window)
    fireEvent.pointerDown(block(3), { button: 0, clientX: 0, clientY: 0 })
    document.elementsFromPoint = () => []
    fireEvent.pointerMove(window, { clientX: 90, clientY: 90 })
    fireEvent.pointerUp(window)
    await settle()
    expect(puts).toHaveLength(0)

    drag(block(3), '2027-03-10', 12)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ plannedStartAt: '2027-03-10T03:30:00.000Z', estimateMinutes: 90, dueAt: at('2027-03-08', '14:00') })
    expect(column('2027-03-10').querySelector('[data-plan="3"]')).not.toBeNull()
  })

  it('on touch, only the grip starts a drag from the inbox', async () => {
    setup()
    await ready()
    const col = column('2027-03-11')
    vi.spyOn(col.querySelector('[data-slots]')!, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect)
    document.elementsFromPoint = () => [col]
    const point = { clientX: 300, clientY: 100 + 4 * 46, pointerId: 5, pointerType: 'touch' }
    const row = document.querySelector('[data-in="1"]')!
    const swipe = (from: Element) => {
      fireEvent.pointerDown(from, { button: 0, clientX: 0, clientY: 0, pointerId: 5, pointerType: 'touch' })
      fireEvent.pointerMove(window, point)
    }
    swipe(row.querySelector('b')!)
    expect(document.querySelector('.blk.ghost')).toBeNull()
    fireEvent.pointerUp(window, point)
    swipe(row.querySelector('.griphit')!)
    expect(document.querySelector('.blk.ghost')).not.toBeNull()
    fireEvent.pointerUp(window, point)
    await waitFor(() => expect(puts).toHaveLength(1))
  })

  it('follows only the pointer that started the drag', async () => {
    setup()
    await ready()
    drag(block(3), '2027-03-10', 12, { drop: false })
    const other = { pointerId: 9, clientX: 300, clientY: 100 + 9 * 46 }
    fireEvent.pointerDown(screen.getByText('Fitness log', { selector: '.inbox b' }), { button: 0, ...other })
    fireEvent.pointerMove(window, other)
    fireEvent.pointerUp(window, other)
    fireEvent.pointerCancel(window, other)
    await settle()
    expect(puts).toHaveLength(0)
    expect(document.querySelector('.blk.ghost')).toHaveTextContent('ER diagram')
    fireEvent.pointerUp(window)
    await waitFor(() => expect(puts).toHaveLength(1))
  })

  it('cancels, never drops, when the window loses focus', async () => {
    setup()
    await ready()
    drag(block(3), '2027-03-10', 12, { drop: false })
    fireEvent.blur(window)
    expect(document.querySelector('.blk.ghost')).toBeNull()
    fireEvent.pointerUp(window)
    await settle()
    expect(puts).toHaveLength(0)
  })

  it('cancels when the mouse moves with no button held', async () => {
    setup()
    await ready()
    drag(block(3), '2027-03-10', 12, { drop: false })
    fireEvent.pointerMove(window, { pointerType: 'mouse', buttons: 0, clientX: 300, clientY: 400 })
    expect(document.querySelector('.blk.ghost')).toBeNull()
    fireEvent.pointerUp(window)
    await settle()
    expect(puts).toHaveLength(0)
  })

  it('cancels a touch drag when pointer capture is lost so it never stays stuck', async () => {
    setup()
    await ready()
    const col = column('2027-03-11')
    vi.spyOn(col.querySelector('[data-slots]')!, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect)
    document.elementsFromPoint = () => [col]
    const row = document.querySelector('[data-in="1"]')!
    fireEvent.pointerDown(row.querySelector('.griphit')!, { button: 0, buttons: 1, clientX: 0, clientY: 0, pointerId: 7, pointerType: 'touch' })
    fireEvent.pointerMove(window, { buttons: 1, clientX: 300, clientY: 100 + 4 * 46, pointerId: 7, pointerType: 'touch' })
    expect(document.querySelector('.blk.ghost')).not.toBeNull()
    fireEvent(row, Object.assign(new Event('lostpointercapture'), { pointerId: 7 }))
    expect(document.querySelector('.blk.ghost')).toBeNull()
    await settle()
    expect(puts).toHaveLength(0)
  })

  it('never shortens a late block with Shift and Down', async () => {
    const user = userEvent.setup()
    setup({ list: [task({ id: 3, title: 'ER diagram', plannedStartAt: at('2027-03-08', '21:00'), estimateMinutes: 120 })] })
    await ready()
    block(3).focus()
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
    await settle()
    expect(puts).toHaveLength(0)
  })

  it('places a block by its time and keeps one past 22:00 inside the grid', async () => {
    setup({ list: [...TASKS(), task({ id: 8, title: 'Late', plannedStartAt: at('2027-03-09', '21:00'), estimateMinutes: 120 })] })
    await ready()
    // 46 px an hour from 07:00, 3 px left between blocks
    expect(block(3).style.top).toBe('207px')
    expect(block(3).style.height).toBe('66px')
    expect(block(8).style.top).toBe('644px')
    expect(block(8).style.height).toBe('43px')
  })

  it('pulls the bottom edge to change the length', async () => {
    setup()
    await ready()
    const slots = column('2027-03-08').querySelector<HTMLElement>('[data-slots]')!
    vi.spyOn(slots, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect)
    fireEvent.pointerDown(block(3).querySelector('.rz')!, { button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(window, { clientX: 0, clientY: 100 + (14 - 7) * 46 })
    fireEvent.pointerUp(window)
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ plannedStartAt: '2027-03-08T03:30:00.000Z', estimateMinutes: 150 })
  })

  it('does from the keyboard what the drag does, keeping focus, with Undo', async () => {
    const user = userEvent.setup()
    setup()
    await ready()
    block(3).focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ plannedStartAt: '2027-03-09T03:30:00.000Z', estimateMinutes: 90 })
    expect(block(3)).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toMatchObject({ plannedStartAt: '2027-03-09T03:00:00.000Z' })
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
    await waitFor(() => expect(puts).toHaveLength(3))
    expect(puts[2]).toMatchObject({ plannedStartAt: '2027-03-09T03:00:00.000Z', estimateMinutes: 120 })
    await waitFor(() => expect(toast()).toHaveTextContent('Tue 9, 11:00 to 13:00'))
    await user.click(within(toast()).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(puts).toHaveLength(4))
    expect(puts[3]).toMatchObject({ estimateMinutes: 90, plannedStartAt: '2027-03-09T03:00:00.000Z' })
  })

  it('refuses a keyboard move into a class', async () => {
    const user = userEvent.setup()
    setup({ list: [task({ id: 3, title: 'ER diagram', plannedStartAt: at('2027-03-08', '13:30'), estimateMinutes: 60 })] })
    await ready()
    block(3).focus()
    await user.keyboard('{ArrowDown}')
    await settle()
    expect(puts).toHaveLength(0)
    expect(toast()).toHaveTextContent('CMSC 133 already has that hour')
  })

  it('puts a block back in the inbox from its button, keeping the length', async () => {
    setup()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Put ER diagram back in the inbox' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ plannedStartAt: null, estimateMinutes: 90, dueAt: at('2027-03-08', '14:00') })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fit it in: ER diagram' })).toHaveFocus())
    expect(screen.getByText('about 1.5 h')).toBeInTheDocument()
  })

  it('fits a task into the next free gap, even past its due time, and Undo returns it', async () => {
    setup()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Fit it in: Reading: Sipser ch. 2' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ plannedStartAt: '2027-03-08T05:30:00.000Z', estimateMinutes: 60, dueAt: at('2027-03-07', '18:00') })
    await waitFor(() => expect(toast()).toHaveTextContent('Mon 8, 13:30 to 14:30Reading: Sipser ch. 2'))
    expect(screen.getByRole('button', { name: 'Fit it in: Fitness log' })).toHaveFocus()
    fireEvent.click(within(toast()).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toMatchObject({ plannedStartAt: null, estimateMinutes: null })
    expect(screen.getByRole('button', { name: 'Fit it in: Reading: Sipser ch. 2' })).toBeInTheDocument()
  })

  it('says so when a save fails, and shows what the server holds', async () => {
    setup()
    await ready()
    failPut = true
    fireEvent.click(screen.getByRole('button', { name: 'Fit it in: Fitness log' }))
    await waitFor(() => expect(toast()).toHaveTextContent('That did not save'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Fit it in: Fitness log' })).toBeInTheDocument())
    failPut = false
    fireEvent.click(within(toast()).getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toEqual(puts[0])
  })

  it('has words for an empty inbox', async () => {
    setup({ list: [] })
    await ready()
    expect(document.querySelector('.inbox')).toHaveTextContent('Everything has a time.New tasks without one wait here.')
  })
})

describe('Calendar day and month', () => {
  it('month lists the classes and first due task, and a day opens the day view', async () => {
    const user = userEvent.setup()
    setup()
    await ready()
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('heading', { name: 'March 2027' })).toBeInTheDocument()
    const eighth = screen.getByRole('button', { name: /Monday 8 March, today, 1 class, 1 due, ER diagram/ })
    expect(eighth).toHaveClass('now')
    eighth.focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: /Tuesday 9 March/ })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('heading', { name: 'Tue 9 Mar' })).toBeInTheDocument()
    expect(document.querySelectorAll('.cal > .day')).toHaveLength(1)
    expect(document.querySelector('.nowt')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('heading', { name: 'Mon 8 Mar' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Month' }))
    await user.click(screen.getByRole('button', { name: 'Month after' }))
    expect(screen.getByRole('heading', { name: 'April 2027' })).toBeInTheDocument()
    // 1 April 2027 is a Thursday: it starts in the fourth column
    expect(screen.getByRole('button', { name: /Thursday 1 April/ })).toHaveStyle({ gridColumnStart: '4' })
  })

  it('the month beside the week jumps to a week', async () => {
    setup()
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Week of 24 March' }))
    expect(screen.getByRole('heading', { name: '22 to 28 Mar' })).toBeInTheDocument()
  })
})

describe('the Manila day boundary', () => {
  // 15:59Z is 23:59 on the 8th in Manila; 16:00Z is midnight on the 9th.
  const list = [task({ id: 5, title: 'Last minute', dueAt: '2027-03-08T15:59:00Z' }), task({ id: 6, title: 'Midnight', dueAt: '2027-03-08T16:00:00Z' })]
  it('keeps a task due 23:59 on its own day, in the due row and the month', async () => {
    setup({ list })
    await ready()
    const due = (day: string) => [...column(day).querySelectorAll('.duec')].map((e) => e.textContent)
    expect(due('2027-03-08')).toEqual(['Last minute23:59'])
    expect(due('2027-03-09')).toEqual(['Midnight00:00'])
    fireEvent.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('button', { name: /Monday 8 March.*1 due, Last minute/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tuesday 9 March.*1 due, Midnight/ })).toBeInTheDocument()
  })
})

describe('Fit it in and the due time', () => {
  it('plans nothing and says so when no gap ends before the due time', async () => {
    setup({ list: [task({ id: 4, title: 'Quiz prep', dueAt: at('2027-03-08', '14:00') })] })
    await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Fit it in: Quiz prep' }))
    await waitFor(() => expect(toast()).toHaveTextContent('No free gap before it is dueQuiz prep'))
    await settle()
    expect(puts).toHaveLength(0)
  })
})

describe('finished tasks', () => {
  const list = () => [
    ...TASKS(),
    task({ id: 9, title: 'Submit Lab 4 report', courseCode: 'CMSC 133', dueAt: at('2027-03-08', '11:00'), completedAt: at('2027-03-08', '10:41') }),
  ]
  it('show struck through on their day and do not count as due', async () => {
    setup({ list: list() })
    await ready()
    const chip = within(column('2027-03-08').querySelector<HTMLElement>('.lane')!).getByRole('link', { name: /Submit Lab 4 report.*done/ })
    expect(chip).toHaveClass('duec', 'done')
    expect(column('2027-03-08').querySelectorAll('.flag')).toHaveLength(1)
    expect(document.querySelector('.rail dl')).toHaveTextContent('Due1')
    fireEvent.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('button', { name: /Monday 8 March.*1 due, 1 done/ })).toBeInTheDocument()
  })
})

describe('the day list and its workload', () => {
  const panel = () => screen.getByRole('region', { name: /^Day:/ })
  it('lists the chosen day with its load, and follows the day header', async () => {
    setup()
    await ready()
    expect(panel()).toHaveAccessibleName('Day: Mon 8 Mar')
    // one open task and three hours of class: 2 + 3
    expect(panel()).toHaveTextContent('Moderate1 task · 3 h class')
    expect(panel().querySelectorAll('.lv i.on')).toHaveLength(2)
    expect(within(panel()).getByRole('button', { name: 'Mark ER diagram done' })).toBeInTheDocument()
    expect(panel()).toHaveTextContent('14:30 to 17:30, ICS Lab 2')
    fireEvent.click(screen.getByRole('button', { name: 'Show Sunday 14 March in the day list' }))
    expect(panel()).toHaveAccessibleName('Day: Sun 14 Mar')
    expect(panel()).toHaveTextContent('No class, nothing due.')
    expect(await ready()).toBeInTheDocument()
  })

  it('sits under the week, the month and the day, never in the rail', async () => {
    setup()
    await ready()
    expect(panel().closest('.calbelow')).not.toBeNull()
    expect(panel().querySelector('.load')).toBeNull() // .load is the stylesheet's loading animation
    fireEvent.click(screen.getByRole('button', { name: 'Month' }))
    expect(panel().closest('.calbelow')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Day' }))
    expect(panel().closest('.calbelow')).not.toBeNull()
  })

  it('moves a task a day on, with Undo', async () => {
    setup()
    await ready()
    fireEvent.click(within(panel()).getByRole('button', { name: 'More for ER diagram' }))
    fireEvent.click(within(panel()).getByRole('button', { name: 'Tomorrow' }))
    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0]).toMatchObject({ dueAt: '2027-03-09T06:00:00.000Z', estimateMinutes: 90 })
    await waitFor(() => expect(toast()).toHaveTextContent('Moved to Tue 9ER diagram'))
    fireEvent.click(within(toast()).getByRole('button', { name: 'Undo' }))
    await waitFor(() => expect(puts).toHaveLength(2))
    expect(puts[1]).toMatchObject({ dueAt: at('2027-03-08', '14:00') })
  })
})
