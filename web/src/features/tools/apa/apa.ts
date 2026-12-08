// Pure APA 7 reference formatter for the CMSC 106 citation helper.

export interface Author {
  last: string
  /** Given names, e.g. "Mary Jane" or "Jean-Paul". Turned into initials. */
  given: string
}

export interface Segment {
  text: string
  italic?: boolean
}

interface Base {
  authors: Author[]
  year: string
  title: string
  doi: string
  url: string
}
export interface JournalRef extends Base {
  kind: 'journal'
  journal: string
  volume: string
  issue: string
  pages: string
}
export interface BookRef extends Base {
  kind: 'book'
  edition: string
  publisher: string
}
export interface WebsiteRef extends Base {
  kind: 'website'
  /** e.g. "March 3" (optional) */
  monthDay: string
  siteName: string
}
export type Reference = JournalRef | BookRef | WebsiteRef

const trim = (s: string) => s.trim().replace(/\s+/g, ' ')

/** "Mary Jane" -> "M. J.", "Jean-Paul" -> "J.-P." */
export function initials(given: string): string {
  return trim(given)
    .split(' ')
    .filter(Boolean)
    .map((name) =>
      name
        .split('-')
        .filter(Boolean)
        .map((p) => [...p][0].toUpperCase() + '.')
        .join('-'),
    )
    .join(' ')
}

export function formatAuthor(a: Author): string {
  const last = trim(a.last)
  const ini = initials(a.given)
  return ini ? `${last}, ${ini}` : last
}

/**
 * APA 7 author list: 1 author as is; 2 joined by ", &"; 3 to 20 comma separated with ", &" before the last;
 * 21 or more: first 19, an ellipsis, then the last author.
 */
export function formatAuthors(authors: Author[]): string {
  const names = authors.filter((a) => trim(a.last)).map(formatAuthor)
  if (names.length === 0) return ''
  if (names.length === 1) return names[0]
  if (names.length === 2) return `${names[0]}, & ${names[1]}`
  if (names.length <= 20) return `${names.slice(0, -1).join(', ')}, & ${names[names.length - 1]}`
  return `${names.slice(0, 19).join(', ')}, . . . ${names[names.length - 1]}`
}

/** Accepts "10.1000/x", "doi:10.1000/x" or a doi.org URL; returns the https://doi.org/ form, or '' if empty. */
export function normalizeDoi(doi: string): string {
  const d = trim(doi)
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
  return d ? `https://doi.org/${d}` : ''
}

/** Adds a closing period unless the text already ends in sentence punctuation. */
const sentence = (s: string) => (/[.?!]$/.test(s) ? s : s + '.')

function link(r: Base): string {
  return normalizeDoi(r.doi) || trim(r.url)
}

export function formatApa(r: Reference): Segment[] {
  const out: Segment[] = []
  const add = (text: string, italic = false) => {
    if (text) out.push({ text, italic })
  }
  const authors = formatAuthors(r.authors)
  const year = trim(r.year) || 'n.d.'
  const title = trim(r.title)
  const date = r.kind === 'website' && trim(r.monthDay) ? `${year}, ${trim(r.monthDay)}` : year
  const titleItalic = r.kind !== 'journal'
  const bookEdition = r.kind === 'book' && trim(r.edition) !== ''

  if (authors) {
    add(sentence(authors) + ` (${date}). `)
    if (title) {
      const t = bookEdition ? title : sentence(title)
      add(t, titleItalic)
    }
  } else {
    // No author: the title moves to the author position.
    if (title) {
      add(bookEdition ? title : sentence(title), titleItalic)
      add(` (${date}).`)
    } else add(`(${date}).`)
  }

  if (r.kind === 'journal') {
    const j = trim(r.journal)
    if (j) {
      add(' ')
      add(j, true)
      const vol = trim(r.volume)
      if (vol) {
        add(', ')
        add(vol, true)
      }
      const issue = trim(r.issue)
      if (issue) add(`(${issue})`)
      const pages = trim(r.pages).replace(/\s*[-–—]\s*/, '–')
      if (pages) add(`, ${pages}`)
      add('.')
    }
  } else if (r.kind === 'book') {
    const ed = trim(r.edition)
    if (ed) add(` (${ed.replace(/\s*ed\.?$/i, '')} ed.).`)
    if (trim(r.publisher)) add(` ${sentence(trim(r.publisher))}`)
  } else {
    if (trim(r.siteName)) add(` ${sentence(trim(r.siteName))}`)
  }

  const l = link(r)
  if (l) add(` ${l}`)
  // Trim a leading space if the reference began with a bare title.
  if (out[0]) out[0] = { ...out[0], text: out[0].text.trimStart() }
  return out
}

export const segmentsToText = (segs: Segment[]) => segs.map((s) => s.text).join('')
