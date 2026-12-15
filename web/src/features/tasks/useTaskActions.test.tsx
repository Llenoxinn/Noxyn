import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { createQueryClient, keys } from '../../api/hooks'
import type { TaskItem } from '../../api/types'
import { ToastProvider } from '../../components/ui'
import { useTaskActions } from './useTaskActions'

const stale: TaskItem = {
  id: 3, title: 'Essay', details: null, courseCode: null, type: 'other', priority: 'low',
  dueAt: '2026-03-01T00:00:00Z', completedAt: null, createdAt: '2026-02-01T00:00:00Z', updatedAt: '2026-02-01T00:00:00Z',
}

afterEach(() => vi.unstubAllGlobals())

function Move() {
  const { reschedule } = useTaskActions()
  return <button onClick={() => void reschedule([stale], '2026-03-05T00:00:00Z', 'Thursday')}>Move</button>
}

it('reschedule and its Undo keep edits made elsewhere and change only the due date', async () => {
  const puts: Record<string, unknown>[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init?: RequestInit) => {
      const body = JSON.parse(init?.body as string) as Record<string, unknown>
      puts.push(body)
      return Promise.resolve(Response.json({ ...stale, ...body, updatedAt: '2026-02-03T00:00:00Z' }))
    }),
  )
  const qc = createQueryClient(false)
  const list = [...keys.tasks, {}]
  qc.setQueryData(list, [{ ...stale, title: 'Essay v2', updatedAt: '2026-02-02T00:00:00Z' }])
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <Move />
      </ToastProvider>
    </QueryClientProvider>,
  )

  await user.click(screen.getByRole('button', { name: 'Move' }))
  const undo = await screen.findByRole('button', { name: 'Undo' })
  expect(puts[0]).toMatchObject({ title: 'Essay v2', dueAt: '2026-03-05T00:00:00Z' })

  // Another edit lands before Undo is pressed.
  qc.setQueryData<TaskItem[]>(list, (old) => old?.map((t) => ({ ...t, title: 'Essay v3', updatedAt: '2026-02-04T00:00:00Z' })))
  await user.click(undo)
  await waitFor(() => expect(puts).toHaveLength(2))
  expect(puts[1]).toMatchObject({ title: 'Essay v3', dueAt: '2026-03-01T00:00:00Z' })
})
