import { describe, expect, it } from 'vitest'
import { formatApa, formatAuthors, initials, normalizeDoi, segmentsToText } from './apa'
import type { Author, Reference } from './apa'

const a = (last: string, given: string): Author => ({ last, given })
const empty = { authors: [], year: '', title: '', doi: '', url: '' }

describe('initials', () => {
  it('abbreviates given names', () => {
    expect(initials('Mary Jane')).toBe('M. J.')
    expect(initials('jean-paul')).toBe('J.-P.')
    expect(initials('')).toBe('')
  })
})

describe('formatAuthors', () => {
  it('formats 1, 2 and 3 authors with ampersand rules', () => {
    expect(formatAuthors([a('Smith', 'John Paul')])).toBe('Smith, J. P.')
    expect(formatAuthors([a('Smith', 'John'), a('Lee', 'Ann')])).toBe('Smith, J., & Lee, A.')
    expect(formatAuthors([a('Smith', 'John'), a('Lee', 'Ann'), a('Cruz', 'Maria')])).toBe('Smith, J., Lee, A., & Cruz, M.')
  })
  it('lists all of 20 authors', () => {
    const twenty = Array.from({ length: 20 }, (_, i) => a(`Au${i + 1}`, 'X'))
    const s = formatAuthors(twenty)
    expect(s.startsWith('Au1, X., Au2, X.')).toBe(true)
    expect(s.endsWith(', & Au20, X.')).toBe(true)
  })
  it('uses an ellipsis after the 19th of 21+ authors', () => {
    const many = Array.from({ length: 22 }, (_, i) => a(`Au${i + 1}`, 'X'))
    const s = formatAuthors(many)
    expect(s).toContain('Au19, X., . . . Au22, X.')
    expect(s).not.toContain('Au20')
  })
  it('ignores blank rows', () => {
    expect(formatAuthors([a('', ''), a('Lee', 'Ann')])).toBe('Lee, A.')
    expect(formatAuthors([])).toBe('')
  })
})

describe('normalizeDoi', () => {
  it('always returns the https://doi.org form', () => {
    expect(normalizeDoi('10.1000/xyz')).toBe('https://doi.org/10.1000/xyz')
    expect(normalizeDoi('doi:10.1000/xyz')).toBe('https://doi.org/10.1000/xyz')
    expect(normalizeDoi('http://dx.doi.org/10.1000/xyz')).toBe('https://doi.org/10.1000/xyz')
    expect(normalizeDoi('  ')).toBe('')
  })
})

describe('formatApa', () => {
  it('formats a journal article with italic journal and volume', () => {
    const ref: Reference = {
      ...empty,
      kind: 'journal',
      authors: [a('Smith', 'John'), a('Lee', 'Ann')],
      year: '2020',
      title: 'Learning automata',
      journal: 'Journal of Computing',
      volume: '12',
      issue: '3',
      pages: '45-67',
      doi: '10.1000/xyz',
    }
    const segs = formatApa(ref)
    expect(segmentsToText(segs)).toBe(
      'Smith, J., & Lee, A. (2020). Learning automata. Journal of Computing, 12(3), 45–67. https://doi.org/10.1000/xyz',
    )
    expect(segs.filter((s) => s.italic).map((s) => s.text)).toEqual(['Journal of Computing', '12'])
  })

  it('formats a book with edition, italic title and publisher', () => {
    const segs = formatApa({ ...empty, kind: 'book', authors: [a('Sipser', 'Michael')], year: '2012', title: 'Introduction to the theory of computation', edition: '3rd', publisher: 'Cengage' })
    expect(segmentsToText(segs)).toBe('Sipser, M. (2012). Introduction to the theory of computation (3rd ed.). Cengage.')
    expect(segs.find((s) => s.italic)?.text).toBe('Introduction to the theory of computation')
  })

  it('formats a website with month and day, site name and URL, and n.d. when no year', () => {
    const ref: Reference = { ...empty, kind: 'website', authors: [a('Cruz', 'Maria')], year: '2023', monthDay: 'March 3', title: 'Binary basics', siteName: 'CS Notes', url: 'https://example.com/binary' }
    expect(segmentsToText(formatApa(ref))).toBe('Cruz, M. (2023, March 3). Binary basics. CS Notes. https://example.com/binary')
    expect(segmentsToText(formatApa({ ...ref, year: '', monthDay: '' }))).toContain('(n.d.)')
  })

  it('moves the title first when there are no authors and keeps ? punctuation', () => {
    const text = segmentsToText(formatApa({ ...empty, kind: 'journal', year: '2021', title: 'What is a DFA?', journal: 'J', volume: '', issue: '', pages: '' }))
    expect(text).toBe('What is a DFA? (2021). J.')
  })
})
