import { QueryClientProvider } from '@tanstack/react-query'
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient, keys } from '../../api/hooks'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { tasksByDay } from '../../lib/calendar'
import { DayView } from './DayView'

configure({ asyncUtilTimeout: 8000 })

const task = (over: Partial<TaskItem>): TaskItem => ({
  id: 5, title: 'Read chapter 3', details: 'pp 40-60', courseCode: 'CMSC 141', type: 'reading', priority: 'high',
  dueAt: null, completedAt: null, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...over,
})
const slots: ScheduleSlot[] = [
  { id: 1, courseCode: 'CMSC 127', dayOfWeek: 4, startTime: '10:00', endTime: '11:30', room: null, kind: 'lecture' },
]

let puts: { url: string; body: Record<string, unknown> }[] = []

function setup(cached: TaskItem[]) {
  puts = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') puts.push({ url, body: JSON.parse(init.body as string) })
      return Promise.resolve(new Response(JSON.stringify(cached[0]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    }),
  )
  const qc = createQueryClient(false)
  qc.setQueryData([...keys.tasks, {}], cached)
  const inbox = [task({})]
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          {/* 2026-12-10 is a Thursday */}
          <DayView dayKey="2026-12-10" today="2026-12-10" tasksMap={tasksByDay([])} slots={slots} inbox={inbox} />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  )
}
afterEach(() => vi.unstubAllGlobals())

describe('DayView keyboard scheduling', () => {
  it('Enter on an inbox task opens the time list; arrows move and Enter places via PUT with the right dueAt', async () => {
    const user = userEvent.setup()
    // the cache holds a newer copy than the inbox prop: the PUT must be built from it
    setup([task({ title: 'Read chapter 3 (edited)', updatedAt: '2026-12-02T00:00:00Z' })])

    screen.getByRole('button', { name: /Read chapter 3/ }).focus()
    await user.keyboard('{Enter}')

    const list = await screen.findByRole('listbox', { name: 'Start time' })
    expect(list).toHaveFocus()
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('9:00 AM')

    await user.keyboard('{PageDown}{PageDown}{PageDown}{PageDown}{PageDown}') // 5 hours later
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('2:00 PM')
    await user.keyboard('{Enter}')

    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].url).toBe('/api/tasks/5')
    expect(puts[0].body).toEqual({
      title: 'Read chapter 3 (edited)', details: 'pp 40-60', courseCode: 'CMSC 141', type: 'reading', priority: 'high',
      dueAt: '2026-12-10T06:00:00.000Z', // Thursday 14:00 Manila
    })
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
  })

  it('Esc closes the picker without saving', async () => {
    const user = userEvent.setup()
    setup([task({})])
    screen.getByRole('button', { name: /Read chapter 3/ }).focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('listbox')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
    expect(puts).toHaveLength(0)
  })
})

describe('DayView drag from the inbox', () => {
  function mockColumn() {
    const col = document.querySelector<HTMLElement>('[data-day="2026-12-10"]')!
    vi.spyOn(col, 'getBoundingClientRect').mockReturnValue({
      left: 0, right: 300, top: 100, bottom: 884, width: 300, height: 784, x: 0, y: 100, toJSON: () => ({}),
    })
  }

  it('dropping at the middle of the grid sets 14:00 Manila (06:00Z), with a snapped preview', async () => {
    setup([task({})])
    mockColumn()
    const item = screen.getByRole('button', { name: /Read chapter 3/ })
    fireEvent.pointerDown(item, { button: 0, pointerType: 'mouse', clientX: 400, clientY: 50 })
    fireEvent.pointerMove(window, { clientX: 150, clientY: 100 + 392 + 3 })
    expect(document.querySelector('.cal-drop__time')).toHaveTextContent('14:00')
    fireEvent.pointerUp(window, { clientX: 150, clientY: 100 + 392 + 3 })

    await waitFor(() => expect(puts).toHaveLength(1))
    expect(puts[0].body.dueAt).toBe('2026-12-10T06:00:00.000Z')
    expect(document.querySelector('.cal-drop')).toBeNull()
  })

  it('Esc cancels the drag and nothing is saved', async () => {
    setup([task({})])
    mockColumn()
    const item = screen.getByRole('button', { name: /Read chapter 3/ })
    fireEvent.pointerDown(item, { button: 0, pointerType: 'mouse', clientX: 400, clientY: 50 })
    fireEvent.pointerMove(window, { clientX: 150, clientY: 300 })
    expect(document.querySelector('.cal-drop')).not.toBeNull()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.querySelector('.cal-drop')).toBeNull()
    fireEvent.pointerUp(window, { clientX: 150, clientY: 300 })
    await new Promise((r) => setTimeout(r, 20))
    expect(puts).toHaveLength(0)
  })

  it('releasing outside the grid does not schedule', async () => {
    setup([task({})])
    mockColumn()
    const item = screen.getByRole('button', { name: /Read chapter 3/ })
    fireEvent.pointerDown(item, { button: 0, pointerType: 'mouse', clientX: 400, clientY: 50 })
    fireEvent.pointerMove(window, { clientX: 500, clientY: 300 })
    fireEvent.pointerUp(window, { clientX: 500, clientY: 300 })
    await new Promise((r) => setTimeout(r, 20))
    expect(puts).toHaveLength(0)
  })
})
