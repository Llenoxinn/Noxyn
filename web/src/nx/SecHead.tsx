import type { ReactNode, Ref } from 'react'

/** A section heading as the prototype writes it: a path-like name ("today/"), a count or note, and an optional link. Give it `ref` when the keyboard may land on it. */
export function SecHead({ name, note, ref, children }: { name: string; note?: ReactNode; ref?: Ref<HTMLHeadingElement>; children?: ReactNode }) {
  return (
    <header className="sec">
      <h2 ref={ref} tabIndex={ref ? -1 : undefined}>
        {name}
      </h2>
      <span>{note}</span>
      {children}
    </header>
  )
}
