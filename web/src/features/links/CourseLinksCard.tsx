import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { Button, Dialog, IconButton, Input, Select, useToast } from '../../components/ui'
import { useFocusAfterRemoval } from '../../lib/focus'
import { useCourseLinks, useDeleteCourseLink, useSaveCourseLink } from './linksApi'
import type { CourseLink, LinkKind } from './linksApi'
import './links.css'

const KINDS: { value: LinkKind; label: string }[] = [
  { value: 'syllabus', label: 'Syllabus' },
  { value: 'handout', label: 'Handout' },
  { value: 'classroom', label: 'Classroom' },
  { value: 'reference', label: 'Reference' },
  { value: 'other', label: 'Other' },
]
const kindLabel = (kind: LinkKind) => KINDS.find((k) => k.value === kind)?.label ?? kind

/** A course's links: syllabus, handouts, the Classroom page, references. Links only, no files. */
export function CourseLinksCard({ courseCode }: { courseCode: string }) {
  const links = useCourseLinks(courseCode)
  const save = useSaveCourseLink()
  const remove = useDeleteCourseLink()
  const { toast } = useToast()
  const [editing, setEditing] = useState<CourseLink | 'new' | null>(null)
  const list = Array.isArray(links.data) ? links.data : []
  const heading = useFocusAfterRemoval(list.length)

  async function onDelete({ id, ...input }: CourseLink) {
    try {
      await remove.mutateAsync(id)
      toast({
        message: `Removed "${input.title}"`,
        action: {
          label: 'Undo',
          onClick: () => save.mutate({ input }, { onError: () => toast({ message: 'Could not bring it back', tone: 'danger' }) }),
        },
      })
    } catch {
      toast({ message: 'Could not remove the link', tone: 'danger' })
    }
  }

  return (
    <section role="region" aria-labelledby="course-links">
      <header className="sec">
        <h2 id="course-links" ref={heading} tabIndex={-1}>Resources</h2>
        <span />
        <Button size="sm" variant="ghost" icon={<Plus size={16} />} onClick={() => setEditing('new')}>Add link</Button>
      </header>
      {links.isError ? (
        <p className="mut" role="alert">Could not load the links.</p>
      ) : list.length === 0 ? (
        <p className="mut">No links yet. Add the syllabus, a handout or the Classroom page.</p>
      ) : (
        <ul className="links-list">
          {list.map((link) => (
            <li key={link.id} className="links-item">
              <span>
                <a href={link.url} target="_blank" rel="noopener noreferrer">{link.title}</a>{' '}
                <small>{kindLabel(link.kind)}</small>
              </span>
              <span className="links-item__actions">
                <IconButton label={`Edit ${link.title}`} icon={<Pencil size={16} />} size="sm" onClick={() => setEditing(link)} />
                <IconButton label={`Remove ${link.title}`} icon={<Trash2 size={16} />} size="sm" onClick={() => void onDelete(link)} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add a link' : 'Edit link'}>
        {editing !== null && <LinkForm courseCode={courseCode} link={editing === 'new' ? undefined : editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </section>
  )
}

function LinkForm({ courseCode, link, onDone }: { courseCode: string; link?: CourseLink; onDone: () => void }) {
  const save = useSaveCourseLink()
  const { toast } = useToast()
  const [title, setTitle] = useState(link?.title ?? '')
  const [url, setUrl] = useState(link?.url ?? '')
  const [kind, setKind] = useState<LinkKind>(link?.kind ?? 'syllabus')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      await save.mutateAsync({ id: link?.id, input: { courseCode, kind, title, url } })
      toast({ message: link ? 'Link saved' : 'Link added' })
      onDone()
    } catch (e) {
      if (!(e instanceof ApiError)) return setErrors({ url: 'Could not save. Is the API running?' })
      const { title: badTitle, url: badUrl } = e.fieldErrors
      setErrors(badTitle || badUrl ? e.fieldErrors : { url: Object.values(e.fieldErrors)[0] ?? e.message })
    }
  }

  return (
    <form className="links-form" onSubmit={submit} noValidate>
      <Input label="Title" value={title} maxLength={200} error={errors.title} onChange={(e) => setTitle(e.target.value)} />
      <Input label="Web address" type="url" placeholder="https://" value={url} error={errors.url} onChange={(e) => setUrl(e.target.value)} />
      <Select label="Kind" value={kind} onChange={(e) => setKind(e.target.value as LinkKind)}>
        {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
      </Select>
      <Button type="submit" variant="primary" loading={save.isPending}>Save link</Button>
    </form>
  )
}
