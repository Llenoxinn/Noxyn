import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../../api/client'
import { useToast } from '../../components/ui'
import { focusIfLost, useFocusAfterRemoval } from '../../lib/focus'
import { Button } from '../../nx/Button'
import { Field } from '../../nx/Field'
import { DotsIcon } from '../../nx/icons'
import { SecHead } from '../../nx/SecHead'
import { Segmented } from '../../nx/Segmented'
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

/** "drive.google.com": where a link goes. */
function site(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** links/: the syllabus, handouts, the Classroom page, references. Links only, no files. */
export function CourseLinksCard({ courseCode }: { courseCode: string }) {
  const links = useCourseLinks(courseCode)
  const save = useSaveCourseLink()
  const remove = useDeleteCourseLink()
  const { toast } = useToast()
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const list = Array.isArray(links.data) ? links.data : []
  const heading = useFocusAfterRemoval(list.length)

  function edit(what: number | 'new') {
    setOpenId(null)
    setEditing(what)
  }

  function close() {
    setEditing(null)
    requestAnimationFrame(() => focusIfLost(heading.current)) // the form took the focused button with it
  }

  async function onDelete({ id, ...input }: CourseLink) {
    try {
      await remove.mutateAsync(id)
      toast({
        message: 'Link removed',
        sub: input.title,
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
    <section aria-label="Links">
      <SecHead name="links/" ref={heading} note={links.isSuccess ? list.length : ''}>
        {editing !== 'new' && (
          <button type="button" className="lnk" onClick={() => edit('new')}>
            Add a link
          </button>
        )}
      </SecHead>
      {editing === 'new' && <LinkForm courseCode={courseCode} onDone={close} />}
      {links.isError ? (
        <p className="mut" role="alert">
          Could not load the links.
        </p>
      ) : list.length === 0 ? (
        links.isSuccess && editing !== 'new' && <p className="mut">No links yet. Add the syllabus, a handout or the Classroom page.</p>
      ) : (
        <ul className="links">
          {list.map((link) =>
            editing === link.id ? (
              <li key={link.id}>
                <LinkForm courseCode={courseCode} link={link} onDone={close} />
              </li>
            ) : (
              <li key={link.id} className={openId === link.id ? 'open' : undefined}>
                <a href={link.url} target="_blank" rel="noopener noreferrer">
                  <b>{link.title}</b>
                  <ExternalLink size={14} aria-hidden="true" />
                  <small>{[kindLabel(link.kind), site(link.url)].filter(Boolean).join(', ')}</small>
                </a>
                <button type="button" className="dots" aria-expanded={openId === link.id} aria-label={`More for ${link.title}`} onClick={() => setOpenId(openId === link.id ? null : link.id)}>
                  <DotsIcon />
                </button>
                <div className="rowacts">
                  <button type="button" onClick={() => edit(link.id)}>
                    Edit
                  </button>
                  <button type="button" className="del" onClick={() => void onDelete(link)}>
                    Remove
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  )
}

/** A field's error, or nothing. */
const said = (error: string | undefined) => (error ? { status: 'bad' as const, message: error } : {})

function LinkForm({ courseCode, link, onDone }: { courseCode: string; link?: CourseLink; onDone: () => void }) {
  const save = useSaveCourseLink()
  const { toast } = useToast()
  const [title, setTitle] = useState(link?.title ?? '')
  const [url, setUrl] = useState(link?.url ?? '')
  const [kind, setKind] = useState<LinkKind>(link?.kind ?? 'syllabus')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (save.isPending) return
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
    <form className="linkform" onSubmit={submit} noValidate aria-label={link ? 'Edit link' : 'Add a link'}>
      <div className="vars two">
        <Field label="Title" autoFocus value={title} maxLength={200} {...said(errors.title)} onChange={(e) => setTitle(e.target.value)} />
        <Field label="Web address" type="url" placeholder="https://" value={url} {...said(errors.url)} onChange={(e) => setUrl(e.target.value)} />
      </div>
      <div>
        <p className="fl">
          <b>Kind</b>
        </p>
        <Segmented label="Kind" wrap options={KINDS} value={kind} onChange={setKind} />
      </div>
      <div className="acts">
        <Button variant="pri" type="submit">
          Save link
        </Button>
        <Button variant="sec" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
