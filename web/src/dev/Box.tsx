import type { ReactNode } from 'react'
import { SecHead } from '../nx/SecHead'

/** One box of the prototype's #system page. */
export function Box({ id, title, note, full, children }: { id: string; title: string; note: string; full?: boolean; children: ReactNode }) {
  return (
    <section className={full ? 'sys full' : 'sys'} data-sys={id}>
      <SecHead name={`${title}/`} note={note} />
      {children}
    </section>
  )
}
