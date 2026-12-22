import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { describeCounts, RestorePanel } from './RestorePanel'

const counts = { tasks: 12, schedule: 1, notes: 30, reviewCards: 45, focus: 0, dojoCheckIns: 4, careerProgress: 1 }
const beforeDojo = { ...counts, dojoCheckIns: null, careerProgress: null }

function stubFetch(handlers: Record<string, () => Response>) {
  const fn = vi.fn((url: string) => {
    const handler = handlers[url]
    return Promise.resolve(handler ? handler() : new Response(null, { status: 404 }))
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

function posted(fn: ReturnType<typeof stubFetch>, url: string) {
  return fn.mock.calls.filter(([u]) => u === url)
}

function renderPanel() {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <RestorePanel />
    </QueryClientProvider>,
  )
}

const exportFile = () => new File([JSON.stringify({ courses: [], tasks: [] })], 'noxyn-export-2026-12-20.json', { type: 'application/json' })

afterEach(() => vi.unstubAllGlobals())

describe('describeCounts', () => {
  it('uses singular and plural', () => {
    expect(describeCounts(counts)).toBe('12 tasks, 1 class, 30 notes, 45 review cards, 0 focus sessions, 4 Dojo check-ins, 1 Career item with progress')
  })

  it('leaves Dojo out for a file from before Dojo', () => {
    expect(describeCounts(beforeDojo)).toBe('12 tasks, 1 class, 30 notes, 45 review cards, 0 focus sessions')
  })
})

describe('RestorePanel', () => {
  it('previews the file, then restores only after the owner confirms', async () => {
    const fetchMock = stubFetch({
      '/api/restore/preview': () => Response.json(counts),
      '/api/restore': () => Response.json({ restored: counts, backup: 'noxyn-2026-12-20-before-restore-101500.db' }),
    })
    const user = userEvent.setup()
    renderPanel()

    await user.upload(screen.getByLabelText('Export file'), exportFile())
    expect(await screen.findByText(/has 12 tasks, 1 class, 30 notes/)).toBeInTheDocument()
    expect(screen.getByText(/Course codes and titles stay as they are; their marks and colours come from the file, if it has them\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Replace my data' })).toHaveFocus()
    expect(posted(fetchMock, '/api/restore/preview')).toHaveLength(1)
    expect(posted(fetchMock, '/api/restore')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Replace my data' }))
    expect(await screen.findByRole('status')).toHaveTextContent('backed up as noxyn-2026-12-20-before-restore-101500.db')
    expect(posted(fetchMock, '/api/restore')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Restore from export' })).toHaveFocus()
  })

  it('says Dojo and Career are replaced too, or kept when the file has none', async () => {
    let preview: object = counts
    stubFetch({ '/api/restore/preview': () => Response.json(preview) })
    const user = userEvent.setup()
    renderPanel()

    await user.upload(screen.getByLabelText('Export file'), exportFile())
    expect(await screen.findByText(/replaces your current tasks, schedule, notes, review cards, focus sessions, Dojo and Career/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    preview = beforeDojo
    await user.upload(screen.getByLabelText('Export file'), exportFile())
    expect(await screen.findByText(/This file is from before Dojo, so Dojo and Career stay as they are/)).toBeInTheDocument()
  })

  it('cancel restores nothing', async () => {
    const fetchMock = stubFetch({ '/api/restore/preview': () => Response.json(counts) })
    const user = userEvent.setup()
    renderPanel()

    await user.upload(screen.getByLabelText('Export file'), exportFile())
    await user.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Restore from export' })).toHaveFocus()
    expect(posted(fetchMock, '/api/restore')).toHaveLength(0)
  })

  it('shows the API reasons for a bad file and offers no restore', async () => {
    stubFetch({
      '/api/restore/preview': () =>
        Response.json({ title: 'One or more validation errors occurred.', errors: { file: ["Note 1 has an unknown course code 'CMSC 999'."] } }, { status: 400 }),
    })
    const user = userEvent.setup()
    renderPanel()

    await user.upload(screen.getByLabelText('Export file'), exportFile())
    expect(await screen.findByRole('alert')).toHaveTextContent("unknown course code 'CMSC 999'")
    expect(screen.queryByRole('button', { name: 'Replace my data' })).not.toBeInTheDocument()
  })

  it('rejects a file that is not JSON without calling the API', async () => {
    const fetchMock = stubFetch({})
    const user = userEvent.setup()
    renderPanel()

    await user.upload(screen.getByLabelText('Export file'), new File(['not json'], 'notes.json', { type: 'application/json' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('notes.json is not a JSON file.')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
