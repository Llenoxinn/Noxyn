import { describe, expect, it } from 'vitest'
import type { ScheduleSlot, TaskItem } from '../../api/types'
import { palette } from '../../design/themes'
import { buildPosterContent, buildPosterVizData } from './posterData'
import type { PosterData } from './posterData'
import { buildPdfBytes, renderPosterSvg } from './posterExport'

// Tuesday 10 Mar 2026, 10:00 Manila (02:00 UTC)
const NOW = new Date('2026-03-10T02:00:00Z')

const schedule: ScheduleSlot[] = [
  { id: 1, courseCode: 'CMSC 141', dayOfWeek: 1, startTime: '09:00', endTime: '11:00', room: 'ICS 1', kind: 'lecture' },
  { id: 2, courseCode: 'MATH 10', dayOfWeek: 3, startTime: '13:00', endTime: '15:00', room: 'AS 2', kind: 'lecture' },
]

const tasks: TaskItem[] = [
  {
    id: 1,
    title: 'Midterm exam',
    details: null,
    courseCode: 'CMSC 141',
    type: 'exam',
    priority: 'high',
    dueAt: '2026-03-11T05:00:00Z',
    plannedStartAt: '2026-03-10T06:00:00Z',
    estimateMinutes: 90,
    completedAt: null,
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  },
  {
    id: 2,
    title: 'Reading ch 3',
    details: null,
    courseCode: 'MATH 10',
    type: 'reading',
    priority: 'normal',
    dueAt: '2026-03-12T10:00:00Z',
    completedAt: null,
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  },
  {
    id: 3,
    title: 'Already finished',
    details: null,
    courseCode: 'MATH 10',
    type: 'assignment',
    priority: 'normal',
    dueAt: '2026-03-10T10:00:00Z',
    completedAt: '2026-03-09T10:00:00Z',
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-09T10:00:00Z',
  },
]

const fullData: PosterData = {
  schedule,
  tasks,
  semester: { startDate: '2026-01-19', endDate: '2026-05-24', name: '2nd Sem AY 2025-26' },
  reviewStats: {
    // API `total` is the due-now count; total kept cards is the sum of `boxes` (42).
    total: 5,
    byCourse: [{ courseCode: 'CMSC 141', due: 5 }],
    nextDueAt: null,
    boxes: [10, 12, 8, 5, 7],
    coming: [3, 2, 1, 0, 4, 0, 0, 2, 0, 1, 0, 0, 0, 1],
  },
  dojoStats: {
    streak: 6,
    rungs: [
      { category: 'web', solved: 2, total: 10, levels: [1, 2] },
      { category: 'pwn', solved: 4, total: 10, levels: [3, 5, 5, 2] },
    ],
    heatmap: [{ date: '2026-03-10', count: 2 }],
    platforms: [],
  },
  focusMinutes7d: 185,
  focusPrevMinutes7d: 120,
  focusBlocks: [
    {
      id: 1,
      courseCode: 'CMSC 141',
      taskId: null,
      startedAt: '2026-03-09T02:00:00Z',
      endedAt: '2026-03-09T04:05:00Z',
      plannedMinutes: 125,
      completed: true,
    },
    {
      id: 2,
      courseCode: 'MATH 10',
      taskId: null,
      startedAt: '2026-03-10T01:00:00Z',
      endedAt: '2026-03-10T02:00:00Z',
      plannedMinutes: 60,
      completed: true,
    },
  ],
  careerItems: [
    {
      item: {
        id: 'c1',
        kind: 'cert',
        track: 'offensive',
        provider: 'Cisco',
        title: 'Ethical Hacker',
        url: 'https://example.com',
        level: 'starter',
        cost: 'free',
        costNote: null,
        credential: 'badge',
        why: 'Practice',
        dojo: ['web'],
        verified: 'verified',
        checkedAt: '2026-03-01',
        source: 'seed',
      },
      progress: { itemId: 'c1', status: 'earned', startedOn: null, earnedOn: '2026-03-01', credentialUrl: null, updatedAt: '2026-03-01' },
      prepCount: 1,
    },
    {
      item: {
        id: 'c2',
        kind: 'cert',
        track: 'defensive',
        provider: 'Google',
        title: 'Cybersecurity',
        url: 'https://example.com',
        level: 'starter',
        cost: 'free',
        costNote: null,
        credential: 'certificate',
        why: 'Defense',
        dojo: ['forensics'],
        verified: 'verified',
        checkedAt: '2026-03-01',
        source: 'seed',
      },
      progress: { itemId: 'c2', status: 'in-progress', startedOn: '2026-03-02', earnedOn: null, credentialUrl: null, updatedAt: '2026-03-02' },
      prepCount: 0,
    },
    {
      item: {
        id: 'c3',
        kind: 'cert',
        track: 'networking',
        provider: 'Cisco',
        title: 'Networking Basics',
        url: 'https://example.com',
        level: 'intermediate',
        cost: 'free',
        costNote: null,
        credential: 'badge',
        why: 'Net',
        dojo: [],
        verified: 'verified',
        checkedAt: '2026-03-01',
        source: 'seed',
      },
      progress: { itemId: 'c3', status: 'planned', startedOn: null, earnedOn: null, credentialUrl: null, updatedAt: '2026-03-02' },
      prepCount: 0,
    },
  ],
  now: NOW,
}

describe('buildPdfBytes', () => {
  it('writes a valid 5-object portrait PDF-1.4 with accurate xref offsets', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
    const bytes = buildPdfBytes(jpeg, 1080, 1920)
    const text = new TextDecoder('latin1').decode(bytes)

    expect(text.startsWith('%PDF-1.4\n')).toBe(true)
    expect(text).toContain('/MediaBox[0 0 595.28 1058.28]')
    expect(text).toContain('/Type/XObject/Subtype/Image/Width 1080/Height 1920/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length 4')
    expect(text).toContain('q 595.28 0 0 1058.28 0 0 cm /I Do Q')
    expect(text).toContain('trailer<</Size 6/Root 1 0 R>>')
    expect(text.endsWith('%%EOF')).toBe(true)

    const startxrefMatch = text.match(/startxref\n(\d+)\n%%EOF$/)
    expect(startxrefMatch).not.toBeNull()
    const xrefOffset = Number(startxrefMatch![1])
    expect(text.slice(xrefOffset, xrefOffset + 4)).toBe('xref')

    const xrefSection = text.slice(xrefOffset)
    const entries = [...xrefSection.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]))
    expect(entries).toHaveLength(5)
    entries.forEach((offset, idx) => {
      expect(text.slice(offset, offset + 7)).toBe(`${idx + 1} 0 obj`)
    })
  })

  it('writes a landscape MediaBox when width exceeds height', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xd9])
    const bytes = buildPdfBytes(jpeg, 1920, 1080)
    const text = new TextDecoder('latin1').decode(bytes)

    expect(text).toContain('/MediaBox[0 0 842 473.63]')
    expect(text).toContain('/Width 1920/Height 1080')
    expect(text).toContain('/Length 6')
  })
})

describe('buildPosterContent & buildPosterVizData', () => {
  it('computes real stats and headlines for all six poster kinds', () => {
    const sem = buildPosterContent(fullData, 'semester')
    expect(sem.head).toBe('Week 8 of 18,\nstill standing.')
    expect(sem.sub).toBe('2nd Sem AY 2025-26. Week 8 of 18.')
    expect(sem.stats).toEqual([
      ['4 h', 'of class a week'],
      ['42', 'cards kept'],
      ['6', 'challenges solved'],
      ['1', 'certificate'],
    ])
    expect(sem.parts).toEqual(['week', 'piles', 'belt', 'map'])

    const cal = buildPosterContent(fullData, 'calendar')
    expect(cal.head).toBe('4 hours of class,\n3 h 5 m of focus.')
    expect(cal.sub).toBe('9 to 15 Mar 2026')
    expect(cal.stats).toEqual([
      ['4 h', 'in class'],
      ['3 h 5 m', 'of focus'],
      ['2', 'deadlines'],
      ['1', 'exam'],
    ])

    const rev = buildPosterContent(fullData, 'review')
    expect(rev.head).toBe('42 cards.\n7 of them for good.')
    expect(rev.stats).toEqual([
      ['42', 'cards'],
      ['7', 'in the last box'],
      ['5', 'due today'],
      ['14', 'next 14 days'],
    ])

    const dojo = buildPosterContent(fullData, 'dojo')
    expect(dojo.head).toBe('6 days\non the mat.')
    expect(dojo.stats).toEqual([
      ['6', 'days in a row'],
      ['6', 'solved'],
      ['4', 'in Pwn'],
      ['2', 'at level 5'],
    ])

    const focus = buildPosterContent(fullData, 'focus')
    expect(focus.head).toBe('3 h 5 m.\nOne thing at a time.')
    expect(focus.stats).toEqual([
      ['3 h 5 m', 'in seven days'],
      ['2', 'blocks'],
      ['2 h 5 m', 'on CMSC 141'],
      ['+1 h 5 m', 'on the week before'],
    ])

    const career = buildPosterContent(fullData, 'career')
    expect(career.head).toBe('1 stop done,\n1 train moving.')
    expect(career.stats).toEqual([
      ['1', 'earned'],
      ['1', 'in progress'],
      ['1', 'planned'],
      ['3', 'lines'],
    ])
  })

  it('handles omitted optional boxes, coming, levels, and empty data safely', () => {
    const minimal: PosterData = {
      schedule: [],
      tasks: [],
      reviewStats: { total: 3, byCourse: [], nextDueAt: null },
      dojoStats: { streak: 0, rungs: [{ category: 'web', solved: 1, total: 5 }], heatmap: [], platforms: [] },
      focusMinutes7d: 0,
      focusPrevMinutes7d: 25,
      focusBlocks: [],
      careerItems: [],
      now: NOW,
    }
    const viz = buildPosterVizData(minimal)
    expect(viz.piles).toEqual([0, 0, 0, 0, 0])
    expect(viz.coming).toHaveLength(14)
    expect(viz.coming.every((n) => n === 0)).toBe(true)
    expect(viz.belt).toEqual([])
    expect(viz.rack.find((r) => r.id === 'web')?.levels).toEqual([])

    const rev = buildPosterContent(minimal, 'review')
    expect(rev.stats).toEqual([
      ['3', 'cards'],
      ['0', 'in the last box'],
      ['0', 'due today'],
      ['0', 'next 14 days'],
    ])
    const focus = buildPosterContent(minimal, 'focus')
    expect(focus.stats[3]).toEqual(['-25 m', 'on the week before'])
  })
})

describe('renderPosterSvg', () => {
  it('renders resolved hex colours from the chosen poster theme with no CSS variables', () => {
    const viz = buildPosterVizData(fullData)
    const mid = palette('midnight')
    for (const part of ['week', 'piles', 'coming', 'belt', 'rack', 'city', 'map'] as const) {
      const svg = renderPosterSvg(part, 'midnight', viz, 400, 180)
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
      expect(svg.endsWith('</svg>')).toBe(true)
      expect(svg).not.toContain('var(--')
    }
    expect(renderPosterSvg('coming', 'midnight', viz, 400, 180)).toContain(mid.accent)
  })
})
