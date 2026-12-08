/** Maps a course code ("CMSC 141") to its colour token. Unknown/no course gets a neutral grey. */
export function courseColor(code: string | null | undefined): string {
  if (!code) return 'var(--course-none)'
  return `var(--course-${code.toLowerCase().replace(/\s+/g, '')}, var(--course-none))`
}
