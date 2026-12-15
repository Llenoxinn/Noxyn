export function parseTags(text: string): string[] {
  const seen = new Set<string>()
  for (const raw of text.split(',')) {
    const tag = raw.trim()
    if (tag) seen.add(tag)
  }
  return [...seen]
}

export function relativeSaved(from: number, now: number): string {
  const s = Math.max(0, Math.round((now - from) / 1000))
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`
}

/** If the caret sits inside an unclosed `[[`, returns where the query starts and the text typed so far. */
export function findWikiQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret)
  const match = /\[\[([^[\]\n]*)$/.exec(before)
  return match ? { start: match.index + 2, query: match[1] } : null
}

/** Case-insensitive title suggestions: prefix matches first, then substring matches. Max 8. */
export function suggestTitles(titles: string[], query: string, exclude?: string): string[] {
  const q = query.trim().toLowerCase()
  const skip = exclude?.trim().toLowerCase()
  const pool = [...new Set(titles)].filter((t) => t.trim().toLowerCase() !== skip && t.toLowerCase().includes(q))
  pool.sort((a, b) => Number(b.toLowerCase().startsWith(q)) - Number(a.toLowerCase().startsWith(q)) || a.localeCompare(b))
  return pool.slice(0, 8)
}
