import type { ReactNode } from 'react'

/** A section heading as the prototype writes it: a path-like name ("today/"), a count or note, and an optional link. */
export function SecHead({ name, note, children }: { name: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <header className="sec">
      <h2>{name}</h2>
      <span>{note}</span>
      {children}
    </header>
  )
}
