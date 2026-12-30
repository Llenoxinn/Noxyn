import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { IcsImportPanel } from './IcsImportPanel'

const base = { details: null, allDay: false, repeats: false, courseCode: null, type: 'assignment', changes: [] }
const preview = {
  items: [
    { ...base, externalId: 'old', title: 'Old quiz', dueAt: '2026-01-10T01:00:00Z', status: 'new' },
    { ...base, externalId: 'lab', title: 'Lab 5', dueAt: '2026-03-06T15:59:00Z', status: 'new', courseCode: 'CMSC 127' },
    {
      ...base, externalId: 'essay', title: 'Essay', dueAt: '2026-03-07T15:59:00Z', status: 'updated',
      changes: [
        { field: 'title', current: 'My essay', incoming: 'Essay', kept: true },
        { field: 'dueAt', current: '2026-03-05T15:59:00Z', incoming: '2026-03-07T15:59:00Z', kept: false },
      ],
    },
    { ...base, externalId: 'gone', title: 'Dropped', dueAt: '2026-03-08T15:59:00Z', status: 'removed' },
  ],
  skipped: ['"Party" is cancelled.'],
}

function setup(previewResponse: () => Response) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    void init
    if (url === '/api/courses') return Promise.resolve(Response.json([{ code: 'CMSC 127', title: '', type: 'Major', units: 3, credited: true }]))
    if (url === '/api/import/ics/preview') return Promise.resolve(previewResponse())
    if (url === '/api/import/ics') return Promise.resolve(Response.json({ created: 1, updated: 1 }))
    return Promise.resolve(Response.json([]))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <IcsImportPanel now={new Date('2026-03-01T00:00:00Z')} />
    </QueryClientProvider>,
  )
  return fetchMock
}

const file = () => new File(['BEGIN:VCALENDAR'], 'uvec.ics', { type: 'text/calendar' })

afterEach(() => vi.unstubAllGlobals())

it('previews the file, leaves past events unticked, and imports only the chosen items', async () => {
  const fetchMock = setup(() => Response.json(preview))
  const user = userEvent.setup()
  await user.upload(screen.getByLabelText('Calendar file'), file())

  expect(await screen.findByRole('checkbox', { name: 'Lab 5' })).toBeChecked()
  expect(screen.getByRole('checkbox', { name: 'Old quiz' })).not.toBeChecked()
  expect(screen.queryByRole('checkbox', { name: 'Dropped' })).not.toBeInTheDocument()
  expect(screen.getByText('Title: the file says Essay. You set My essay, so yours stays.')).toBeInTheDocument()
  expect(screen.getByText('1 skipped')).toBeInTheDocument()

  const marks = within(screen.getByRole('group', { name: 'Course for Lab 5' }))
  expect(marks.getByRole('button', { name: 'CMSC 127' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(marks.getByRole('button', { name: 'No course' }))
  expect(marks.getByRole('button', { name: 'CMSC 127' })).toHaveAttribute('aria-pressed', 'false')
  await user.click(marks.getByRole('button', { name: 'CMSC 127' }))

  await user.click(screen.getByRole('button', { name: 'Add 1, change 1' }))
  expect(await screen.findByText('Added 1 task and updated 1.')).toBeInTheDocument()
  const call = fetchMock.mock.calls.find(([url]) => url === '/api/import/ics')!
  expect(JSON.parse(call[1]!.body as string)).toEqual({
    text: 'BEGIN:VCALENDAR',
    items: [{ externalId: 'lab', courseCode: 'CMSC 127' }, { externalId: 'essay', courseCode: null }],
  })
  expect(screen.getByRole('button', { name: 'Choose a calendar file' })).toHaveFocus()
})

it('shows why a file cannot be read', async () => {
  setup(() => Response.json({ errors: { text: ['This is not a calendar (.ics) file.'] } }, { status: 400 }))
  await userEvent.upload(screen.getByLabelText('Calendar file'), file())
  expect(await screen.findByText('This is not a calendar (.ics) file.')).toBeInTheDocument()
})
