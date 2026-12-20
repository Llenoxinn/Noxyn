import { createContext } from 'react'

export interface WikiLinkOptions {
  notes: { id: number; title: string }[]
  onCreate: (title: string) => void
}

/** Supplied by MarkdownView when it is given `wikiLinks`; read by `WikiLink`. */
export const WikiLinkContext = createContext<WikiLinkOptions | null>(null)
