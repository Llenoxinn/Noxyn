import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createQueryClient } from '../api/hooks'
import type { Course } from '../api/types'
import { ToastProvider } from '../components/ui'
import { setCourseLooks } from '../design/courseLooks'
import { Sound } from '../lib/sound'
import { CommandsProvider } from '../shell/commands'
import { SettingsPage } from './SettingsPage'

const course = (code: string, title: string, type: Course['type'] = 'Major'): Course => ({ code, title, type, units: 3, credited: true, mark: null, color: null })
const slot = (id: number, courseCode: string, dayOfWeek: number, startTime: string, endTime: string, room: string | null) => ({ id, courseCode, dayOfWeek, startTime, endTime, room, kind: 'lecture', startDate: null, endDate: null })

let calls: { method: string; url: string; body?: unknown }[] = []
let data: Record<string, unknown> = {}

beforeEach(() => {
  calls = []
  data = {
    '/api/courses': [course('CMSC 127', 'File Processing'), course('CMSC 141', 'Automata'), course('DOJO', 'Dojo practice', 'Practice')],
    '/api/semester': { startDate: '2027-01-19', endDate: '2027-06-01', name: null },
    '/api/schedule': [slot(1, 'CMSC 141', 1, '14:30', '16:00', 'ICS 2'), slot(2, 'CMSC 141', 3, '14:30', '16:00', 'ICS 2')],
    '/api/classroom/status': { connected: false, mode: 'sample' },
    '/api/backups/latest': { folder: 'C:\\backups', lastBackupAt: null },
    '/api/dojo/settings': {
      challengeCount: 2,
      weekdayMap: ['web', 'forensics', 'pwn', 'reversing', 'stego-osint', 'weakest', 'review'],
      setup: ['ghidra'],
      checklist: [{ value: 'ghidra', setupItemId: 'setup-ghidra', manual: false }, { value: 'account:picoctf', setupItemId: null, manual: true }],
    },
  }
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      const body = init?.body ? JSON.parse(init.body as string) : undefined
      calls.push({ method, url, body })
      if (method === 'DELETE') return Promise.resolve(new Response(null, { status: 204 }))
      return Promise.resolve(Response.json(method === 'GET' ? data[url] : body))
    }),
  )
  localStorage.clear()
  Sound.on = false
})

afterEach(() => {
  setCourseLooks([course('CMSC 127', ''), course('CMSC 141', '')])
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function show(path = '/settings') {
  return render(
    <QueryClientProvider client={createQueryClient(false)}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <CommandsProvider>
            <SettingsPage />
          </CommandsProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const section = (name: string) => within(screen.getByRole('region', { name: `${name}/` }))
const sent = (method: string) => calls.filter((c) => c.method === method)
/** The page is used once it has been up a while, not only in its first tick. */
const settle = () => act(() => new Promise((r) => setTimeout(r, 550)))

describe('Settings page', () => {
  it('has the nine sections and a menu word for each', async () => {
    show()
    const words = ['appearance', 'sound', 'semester', 'courses', 'schedule', 'habits', 'dojo', 'about', 'data'].map((w) => `${w}/`)
    expect(within(screen.getByRole('navigation', { name: 'Settings' })).getAllByRole('button').map((b) => b.textContent)).toEqual(words)
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(words)
    expect(await section('courses').findByText('2 this semester')).toBeInTheDocument()
  })

  it('picks a theme and saves it', async () => {
    const user = userEvent.setup()
    show()
    await user.click(section('appearance').getByRole('button', { name: /^Midnight/ }))
    expect(localStorage.getItem('nx-theme')).toBe('"midnight"')
    expect(section('appearance').getByRole('button', { name: /^Midnight/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps sounds off until asked, then saves each switch', async () => {
    const user = userEvent.setup()
    show()
    const sound = section('sound')
    expect(sound.getByRole('switch', { name: 'Sounds' })).toHaveAttribute('aria-checked', 'false')
    expect(sound.getByRole('switch', { name: 'Keyboard' })).toBeDisabled()
    expect(sound.getByText('off')).toBeInTheDocument()
    await user.click(sound.getByRole('switch', { name: 'Sounds' }))
    await user.click(sound.getByRole('switch', { name: 'Keyboard' }))
    expect(localStorage.getItem('nx-snd')).toBe('true')
    expect(JSON.parse(localStorage.getItem('nx-sndk')!)).toEqual({ actions: true, keys: false, timer: true })
    expect(sound.getByText('on')).toBeInTheDocument()
    Sound.kinds = { actions: true, keys: true, timer: true }
  })

  it('saves a mark and a colour for a course, then returns the keyboard to its row', async () => {
    const user = userEvent.setup()
    show()
    await settle()
    await user.click(await screen.findByRole('button', { name: 'Edit CMSC 141' }))
    expect(screen.queryByRole('button', { name: /DOJO/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Code')).toHaveAttribute('readonly')
    await user.click(screen.getByRole('button', { name: 'Book' }))
    await user.click(screen.getByRole('button', { name: 'Olive' }))
    await user.click(screen.getByRole('button', { name: 'Save course' }))
    await waitFor(() => expect(sent('PATCH')).toEqual([{ method: 'PATCH', url: '/api/courses/CMSC%20141', body: { mark: 'book', color: '#5a7d00' } }]))
    expect(await screen.findByText('CMSC 141 saved')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit CMSC 141' })).toHaveFocus())
  })

  it('keeps the saved colour when only the mark changes, and sends none for the defaults', async () => {
    data['/api/courses'] = [{ ...course('CMSC 141', 'Automata'), color: '#123456' }]
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'Edit CMSC 141' }))
    await user.click(screen.getByRole('button', { name: 'Save course' }))
    await waitFor(() => expect(sent('PATCH')[0].body).toEqual({ mark: null, color: '#123456' }))
    await user.click(await screen.findByRole('button', { name: 'Edit CMSC 141' }))
    await user.click(screen.getByRole('button', { name: 'Indigo' }))
    await user.click(screen.getByRole('button', { name: 'Save course' }))
    await waitFor(() => expect(sent('PATCH')[1].body).toEqual({ mark: null, color: null }))
  })

  it('names every mark and colour in words', async () => {
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole('button', { name: 'Edit CMSC 141' }))
    const names = (group: string) => within(screen.getByRole('group', { name: group })).getAllByRole('button').map((b) => b.getAttribute('aria-label'))
    expect(names('Mark')).toContain('Magnifier')
    expect(names('Mark')).toHaveLength(21)
    expect(names('Colour')).toEqual(['Pink', 'Blue', 'Violet', 'Teal', 'Amber', 'Indigo', 'Orange', 'Olive', 'Brick', 'Slate'])
    for (const name of [...names('Mark'), ...names('Colour')]) expect(name).toMatch(/^[A-Z][a-z]+( [a-z]+)*$/)
    expect(new Set(names('Mark')).size).toBe(21)
    expect(section('appearance').getByRole('button', { name: 'Accent violet' })).toBeInTheDocument()
    expect(section('appearance').queryByRole('button', { name: /#/ })).not.toBeInTheDocument()
  })

  it('lists a course’s classes, edits one and deletes it after asking', async () => {
    const user = userEvent.setup()
    show()
    await settle()
    const schedule = section('schedule')
    expect(await schedule.findByText('ICS 2')).toBeInTheDocument()
    expect(schedule.getByText('whole semester')).toBeInTheDocument()
    await user.click(schedule.getByRole('button', { name: 'Edit CMSC 141 Wednesday 14:30, lecture' }))
    expect(screen.getByRole('dialog', { name: 'Edit CMSC 141 class' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete class' }))
    const ask = screen.getByRole('dialog', { name: 'Delete this class?' })
    expect(sent('DELETE')).toHaveLength(0)
    await user.click(within(ask).getByRole('button', { name: 'Delete class' }))
    await waitFor(() => expect(sent('DELETE')).toEqual([{ method: 'DELETE', url: '/api/schedule/2', body: undefined }]))
    expect(await screen.findByText('Removed CMSC 141 class')).toBeInTheDocument()
  })

  it('opens the class form from the add-class link', async () => {
    show('/settings?addClass=1')
    expect(await screen.findByRole('dialog', { name: 'Add class to schedule' })).toBeInTheDocument()
  })

  it('keeps the two habits', async () => {
    const user = userEvent.setup()
    show()
    await user.click(section('habits').getByRole('radio', { name: /^Calendar/ }))
    await user.click(section('habits').getByRole('radio', { name: 'Change that one and later' }))
    expect(localStorage.getItem('nx-start')).toBe('"calendar"')
    expect(localStorage.getItem('nx-series')).toBe('"later"')
  })

  it('saves each Dojo tap, and sends the setup only when it was ticked', async () => {
    const user = userEvent.setup()
    show()
    await settle()
    const dojo = section('dojo')
    await user.click(await dojo.findByRole('button', { name: 'Fri, Stego / OSINT' }))
    await waitFor(() => expect(sent('PUT')).toHaveLength(1))
    expect(sent('PUT')[0].body).toEqual({ challengeCount: 2, weekdayMap: ['web', 'forensics', 'pwn', 'reversing', 'weakest', 'weakest', 'review'] })
    await user.click(dojo.getByRole('checkbox', { name: 'picoctf account' }))
    await waitFor(() => expect(sent('PUT')).toHaveLength(2))
    expect(sent('PUT')[1].body).toMatchObject({ setup: ['ghidra', 'account:picoctf'] })
  })

  it('saves two quick Dojo taps in order, and shows the last one', async () => {
    let release = () => {}
    const held = new Promise<void>((r) => (release = r))
    const plain = fetch
    let puts = 0
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const response = plain(url, init)
      if (init?.method !== 'PUT') return response
      if (puts++ === 0) await held
      data[url] = { ...(data[url] as object), ...JSON.parse(init.body as string) }
      return response
    })
    const user = userEvent.setup()
    show()
    await settle()
    const dojo = section('dojo')
    const gets = () => calls.filter((c) => c.method === 'GET' && c.url === '/api/dojo/settings').length
    const before = gets()
    await user.click(await dojo.findByRole('button', { name: '3' }))
    await user.click(dojo.getByRole('button', { name: '4' }))
    await settle()
    expect(sent('PUT')).toHaveLength(1)
    expect(dojo.getByRole('button', { name: '4' })).toHaveAttribute('aria-pressed', 'true')
    release()
    await waitFor(() => expect(sent('PUT').map((c) => (c.body as { challengeCount: number }).challengeCount)).toEqual([3, 4]))
    await waitFor(() => expect(gets()).toBe(before + 1))
    await settle()
    expect(gets()).toBe(before + 1)
    expect(dojo.getByRole('button', { name: '4' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('says there is no backup yet, and offers the folder', async () => {
    const user = userEvent.setup()
    show()
    expect(await screen.findByText('No backup yet. Noxyn makes one each day.')).toBeInTheDocument()
    const write = vi.spyOn(navigator.clipboard, 'writeText')
    await user.click(screen.getByRole('button', { name: 'Copy path' }))
    expect(write).toHaveBeenCalledWith('C:\\backups')
    expect(await screen.findByText('Path copied')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Export data' })).toHaveAttribute('href', '/api/export')
    expect(screen.getByRole('link', { name: 'Connect it' })).toHaveAttribute('href', '/classroom')
  })

  it('says when the last backup was', async () => {
    data['/api/backups/latest'] = { folder: 'C:\\backups', lastBackupAt: '2020-03-01T00:00:00Z' }
    show()
    expect(await screen.findByText('Backed up Sun 1 Mar at 08:00')).toBeInTheDocument()
  })
})
