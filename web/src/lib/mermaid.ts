import { isDarkTheme, type ThemePreference } from './theme'

type MermaidTheme = 'dark' | 'default'

let initializedTheme: MermaidTheme | null = null

function currentTheme(): MermaidTheme {
  const explicit = document.documentElement.dataset.theme
  // Named themes (paper, midnight, …) each have a light or dark scheme.
  if (explicit) return isDarkTheme(explicit as ThemePreference) ? 'dark' : 'default'
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'default'
}

/**
 * The only place mermaid is imported, so it lands in its own chunk and tests can mock it.
 * It is initialized with the strict security level and re-initialized when the color scheme changes.
 */
export async function renderMermaid(id: string, code: string) {
  const mermaid = (await import('mermaid')).default
  const theme = currentTheme()
  if (theme !== initializedTheme) {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme, fontFamily: 'inherit' })
    initializedTheme = theme
  }
  return mermaid.render(id, code)
}
