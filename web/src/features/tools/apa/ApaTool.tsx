import { useMemo, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { Button, Card, IconButton, Input, SegmentedControl, useToast } from '../../../components/ui'
import '../tools.css'
import { formatApa, segmentsToText } from './apa'
import type { Author, Reference } from './apa'

type Kind = Reference['kind']
const KINDS: { value: Kind; label: string }[] = [
  { value: 'journal', label: 'Journal article' },
  { value: 'book', label: 'Book' },
  { value: 'website', label: 'Website' },
]
const MAX_AUTHORS = 20

export default function ApaTool() {
  const { toast } = useToast()
  const [kind, setKind] = useState<Kind>('journal')
  const [authors, setAuthors] = useState<Author[]>([{ last: '', given: '' }])
  const [f, setF] = useState({ year: '', title: '', doi: '', url: '', journal: '', volume: '', issue: '', pages: '', edition: '', publisher: '', monthDay: '', siteName: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }))

  const segments = useMemo(() => {
    const base = { authors, year: f.year, title: f.title, doi: f.doi, url: f.url }
    const ref: Reference =
      kind === 'journal'
        ? { ...base, kind, journal: f.journal, volume: f.volume, issue: f.issue, pages: f.pages }
        : kind === 'book'
          ? { ...base, kind, edition: f.edition, publisher: f.publisher }
          : { ...base, kind, monthDay: f.monthDay, siteName: f.siteName }
    return formatApa(ref)
  }, [kind, authors, f])
  const text = segmentsToText(segments)

  const setAuthor = (i: number, patch: Partial<Author>) => setAuthors((a) => a.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast({ message: 'Reference copied' })
    } catch {
      toast({ message: 'Could not copy. Select the text and copy it manually.', tone: 'danger' })
    }
  }

  return (
    <div className="tool">
      <Card className="tool__section">
        <SegmentedControl label="Source type" options={KINDS} value={kind} onChange={setKind} />

        <fieldset className="tool__fieldset" style={{ display: 'grid' }}>
          <legend>Authors ({authors.length} of {MAX_AUTHORS})</legend>
          <div className="apa-authors">
            {authors.map((a, i) => (
              <div className="tool__row" key={i}>
                <div className="tool__grow"><Input label={`Author ${i + 1} last name`} value={a.last} onChange={(e) => setAuthor(i, { last: e.target.value })} autoComplete="off" /></div>
                <div className="tool__grow"><Input label={`Author ${i + 1} given names`} value={a.given} onChange={(e) => setAuthor(i, { given: e.target.value })} autoComplete="off" /></div>
                {authors.length > 1 && (
                  <IconButton label={`Remove author ${i + 1}`} icon={<X size={16} />} variant="ghost" onClick={() => setAuthors((x) => x.filter((_, j) => j !== i))} />
                )}
              </div>
            ))}
          </div>
          <div>
            <Button variant="secondary" size="sm" icon={<Plus size={16} />} disabled={authors.length >= MAX_AUTHORS} onClick={() => setAuthors((x) => [...x, { last: '', given: '' }])}>
              Add author
            </Button>
          </div>
        </fieldset>

        <div className="tool__row">
          <div className="tool__grow"><Input label="Year" value={f.year} onChange={set('year')} placeholder="2024" inputMode="numeric" hint="Leave blank for n.d." /></div>
          {kind === 'website' && <div className="tool__grow"><Input label="Month and day" value={f.monthDay} onChange={set('monthDay')} placeholder="March 3" /></div>}
        </div>
        <Input label={kind === 'book' ? 'Book title' : kind === 'website' ? 'Page title' : 'Article title'} value={f.title} onChange={set('title')} />

        {kind === 'journal' && (
          <>
            <Input label="Journal name" value={f.journal} onChange={set('journal')} />
            <div className="tool__row">
              <div className="tool__grow"><Input label="Volume" value={f.volume} onChange={set('volume')} /></div>
              <div className="tool__grow"><Input label="Issue" value={f.issue} onChange={set('issue')} /></div>
              <div className="tool__grow"><Input label="Pages" value={f.pages} onChange={set('pages')} placeholder="45-67" /></div>
            </div>
          </>
        )}
        {kind === 'book' && (
          <div className="tool__row">
            <div className="tool__grow"><Input label="Edition" value={f.edition} onChange={set('edition')} placeholder="3rd" hint="Leave blank for a first edition." /></div>
            <div className="tool__grow"><Input label="Publisher" value={f.publisher} onChange={set('publisher')} /></div>
          </div>
        )}
        {kind === 'website' && <Input label="Website name" value={f.siteName} onChange={set('siteName')} />}

        <div className="tool__row">
          {kind !== 'website' && <div className="tool__grow"><Input label="DOI" value={f.doi} onChange={set('doi')} placeholder="10.1000/xyz123" hint="Shown as https://doi.org/..." /></div>}
          <div className="tool__grow"><Input label="URL" value={f.url} onChange={set('url')} placeholder="https://" hint={kind === 'website' ? undefined : 'Used only when there is no DOI.'} /></div>
        </div>
      </Card>

      <Card className="tool__section">
        <div className="tool__row">
          <h2 className="tool__grow">Reference</h2>
          <Button onClick={copy} disabled={!text}>Copy</Button>
        </div>
        <p className="apa-preview" aria-label="Formatted reference">
          {text ? segments.map((s, i) => (s.italic ? <em key={i}>{s.text}</em> : <span key={i}>{s.text}</span>)) : <span className="tool__muted">Fill in the form to see the reference.</span>}
        </p>
      </Card>
    </div>
  )
}
