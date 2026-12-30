import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { createQueryClient } from '../../api/hooks'
import { ToastProvider } from '../../components/ui'
import { CourseLinksCard } from './CourseLinksCard'

const link = { id: 3, courseCode: 'CMSC 127', kind: 'syllabus', title: 'Course guide', url: 'https://example.com/guide' }

function setup(onSave: () => Response = () => Response.json(link, { status: 201 })) {
  let list = [link]
  const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') list = []
    if (init?.method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
    if (init?.method !== 'GET') return Promise.resolve(onSave())
    return Promise.resolve(Response.json(list))
  })
  vi.stubGlobal('fetch', fetchMock)
  render(
    <QueryClientProvider client={createQueryClient(false)}>
      <ToastProvider>
        <CourseLinksCard courseCode="CMSC 127" />
      </ToastProvider>
    </QueryClientProvider>,
  )
  return (method: string) => fetchMock.mock.calls.filter(([, i]) => i?.method === method).map(([url, i]) => [url, i?.body ? JSON.parse(i.body as string) : null])
}

afterEach(() => vi.unstubAllGlobals())

it('opens links in a new tab and edits them', async () => {
  const sent = setup()
  const anchor = await screen.findByRole('link', { name: /^Course guide/ })
  expect(anchor).toHaveAttribute('href', 'https://example.com/guide')
  expect(anchor).toHaveAttribute('rel', 'noopener noreferrer')
  expect(anchor).toHaveTextContent('Syllabus, example.com')

  await userEvent.click(screen.getByRole('button', { name: 'More for Course guide' }))
  await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
  await userEvent.type(screen.getByLabelText('Title'), ' 2026')
  await userEvent.click(screen.getByRole('button', { name: 'Save link' }))
  expect(await screen.findByText('Link saved')).toBeInTheDocument()
  expect(sent('PUT')).toEqual([['/api/links/3', { courseCode: 'CMSC 127', kind: 'syllabus', title: 'Course guide 2026', url: 'https://example.com/guide' }]])
})

it('shows the server message on the field and keeps the form open', async () => {
  setup(() => Response.json({ errors: { url: ['Enter a full web address that starts with http:// or https://.'] } }, { status: 400 }))
  await userEvent.click(screen.getByRole('button', { name: 'Add a link' }))
  await userEvent.type(screen.getByLabelText('Web address'), 'nope')
  await userEvent.click(screen.getByRole('button', { name: 'Save link' }))
  expect(await screen.findByText(/Enter a full web address/)).toBeInTheDocument()
  expect(screen.getByLabelText('Web address')).toHaveValue('nope')
})

it('removes a link and can undo it', async () => {
  const sent = setup()
  await userEvent.click(await screen.findByRole('button', { name: 'More for Course guide' }))
  await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
  const undo = await screen.findByRole('button', { name: 'Undo' })
  await waitFor(() => expect(screen.getByRole('heading', { name: 'links/' })).toHaveFocus()) // the focused row is gone
  await userEvent.click(undo)
  expect(sent('DELETE')).toHaveLength(1)
  expect(sent('POST')).toEqual([['/api/links', { courseCode: 'CMSC 127', kind: 'syllabus', title: 'Course guide', url: 'https://example.com/guide' }]])
})
