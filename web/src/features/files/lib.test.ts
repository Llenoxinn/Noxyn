import { describe, expect, it } from 'vitest'
import { alreadyAdded, appendBlock, cardBlock, dateLine, dueAtFor, groupByWeek, progress, rowText, stripPages, uploadProblem } from './lib'
import type { StoredFile } from './api'

const file = (over: Partial<StoredFile>): StoredFile => ({ id: 1, courseCode: 'CMSC 141', name: 'Module', kind: 'pdf', week: null, isSyllabus: false, pageCount: 34, currentPage: 0, size: 1, addedAt: '2027-03-01T00:00:00Z', missing: false, ...over })

describe('rowText', () => {
  it('says how far a PDF has been read', () => {
    expect(rowText(file({}))).toEqual({ small: '34 pages, not opened yet', em: 'Start' })
    expect(rowText(file({ currentPage: 12 }))).toEqual({ small: 'page 12 of 34', em: 'Carry on' })
    expect(rowText(file({ currentPage: 34 }))).toEqual({ small: '34 pages, read', em: 'Open' })
    expect(rowText(file({ pageCount: 1 }))).toEqual({ small: '1 page, not opened yet', em: 'Start' })
  })

  it('has no page numbers for a file without pages', () => {
    expect(rowText(file({ kind: 'pptx', pageCount: null }))).toEqual({ small: 'not opened yet', em: 'Start' })
    expect(rowText(file({ kind: 'pptx', pageCount: null, currentPage: 1 }))).toEqual({ small: 'opened', em: 'Open' })
  })

  it('fills the sheet by the share read', () => {
    expect(progress(file({ currentPage: 17 }))).toBe(50)
    expect(progress(file({ pageCount: null, currentPage: 1 }))).toBe(0)
  })
})

it('groups modules by week, newest first, with this week named and the unplaced last', () => {
  const groups = groupByWeek([file({ id: 1, week: 7 }), file({ id: 2 }), file({ id: 3, week: 8 }), file({ id: 4, week: 7 })], 8)
  expect(groups.map((g) => [g.title, g.files.map((f) => f.id)])).toEqual([['This week', [3]], ['Week 7', [1, 4]], ['No week', [2]]])
})

it('shows six pages around the current one', () => {
  expect(stripPages(1, 34)).toEqual([1, 2, 3, 4, 5, 6])
  expect(stripPages(12, 34)).toEqual([10, 11, 12, 13, 14, 15])
  expect(stripPages(34, 34)).toEqual([29, 30, 31, 32, 33, 34])
  expect(stripPages(2, 3)).toEqual([1, 2, 3])
})

it('writes a card the note parser reads as one card', () => {
  expect(cardBlock(' What is\na DFA? ', 'Split\n\nQ: then  keep')).toBe('Q: What is a DFA?\nA: Split Q: then keep')
  expect(appendBlock('', 'Q: a\nA: b')).toBe('Q: a\nA: b\n')
  expect(appendBlock('Notes\nQ: x\nA: y\n\n\n', 'Q: a\nA: b')).toBe('Notes\nQ: x\nA: y\n\nQ: a\nA: b\n')
})

it('refuses a kind or size the API would refuse, before sending it', () => {
  expect(uploadProblem({ name: 'a.PDF', size: 10 })).toBeNull()
  expect(uploadProblem({ name: 'a.zip', size: 10 })).toMatch(/PDF, PowerPoint and Word/)
  expect(uploadProblem({ name: 'a.pdf', size: 101 * 1024 * 1024 })).toMatch(/100 MB/)
})

it('writes dates as the syllabus line does and makes them due at the end of the Manila day', () => {
  expect(dateLine({ title: 'Midterm', date: '2027-03-10', type: 'exam' })).toBe('Midterm Wed 10 Mar')
  expect(dueAtFor('2027-03-10')).toBe('2027-03-10T15:59:00.000Z')
})

it('knows a date that is already a task by its title and Manila day', () => {
  const date = { title: 'Midterm', date: '2027-03-10', type: 'exam' as const }
  expect(alreadyAdded(date, [{ title: 'Midterm', dueAt: '2027-03-10T15:59:00Z' }])).toBe(true)
  expect(alreadyAdded(date, [{ title: 'Midterm', dueAt: '2027-03-10T16:00:00Z' }])).toBe(false)
  expect(alreadyAdded(date, [{ title: 'Final', dueAt: '2027-03-10T15:59:00Z' }])).toBe(false)
})
