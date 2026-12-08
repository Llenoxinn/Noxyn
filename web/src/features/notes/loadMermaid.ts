/** The only place mermaid is imported, so it lands in its own chunk and tests can mock it. */
export const loadMermaid = () => import('mermaid').then((m) => m.default)
