import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Course } from '../api/courses'
import CourseSidebar from './CourseSidebar'

const courses: Course[] = [
  { code: 'ARTS 1', title: 'Critical Perspectives in the Arts', type: 'GE', units: 3, credited: true },
  { code: 'MATH 10', title: 'Mathematics, Culture and Society', type: 'GE', units: 3, credited: true },
  { code: 'CMSC 106', title: 'Research Methods for Computer Science', type: 'Major', units: 3, credited: true },
  { code: 'CMSC 127', title: 'File Processing and Database Systems', type: 'Major', units: 3, credited: true },
  {
    code: 'CMSC 133',
    title: 'Introduction to Computer Organization, Architecture, and Machine-level Programming',
    type: 'Major',
    units: 3,
    credited: true,
  },
  { code: 'CMSC 141', title: 'Introduction to the Theory of Computation', type: 'Major', units: 3, credited: true },
  { code: 'PE 2', title: '', type: 'PE', units: 2, credited: false },
]

function mockFetch(response: Response | Error) {
  const fn = vi.fn(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

describe('CourseSidebar', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows a loading state first', () => {
    mockFetch(Response.json(courses))
    render(<CourseSidebar />)
    expect(screen.getByText(/loading/i)).toBeInTheDocument()
  })

  it('renders the 7 courses in order', async () => {
    const fetchMock = mockFetch(Response.json(courses))
    render(<CourseSidebar />)

    const items = await screen.findAllByRole('listitem')
    expect(items).toHaveLength(7)
    expect(items[0]).toHaveTextContent('ARTS 1')
    expect(items[0]).toHaveTextContent('Critical Perspectives in the Arts')
    expect(items[5]).toHaveTextContent('CMSC 141')
    expect(items[6]).toHaveTextContent('PE 2')
    expect(fetchMock).toHaveBeenCalledWith('/api/courses')
  })

  it('shows an error message when the fetch fails', async () => {
    mockFetch(new Error('network down'))
    render(<CourseSidebar />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load courses/i)
  })

  it('shows an error message when the API answers non-OK', async () => {
    mockFetch(new Response('boom', { status: 500 }))
    render(<CourseSidebar />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load courses/i)
  })

  it('shows (2) for PE 2', async () => {
    mockFetch(Response.json(courses))
    render(<CourseSidebar />)
    const items = await screen.findAllByRole('listitem')
    expect(items[6]).toHaveTextContent('PE 2')
    expect(items[6]).toHaveTextContent('(2)')
    expect(items[0]).not.toHaveTextContent('(3)')
  })
})
