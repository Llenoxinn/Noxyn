/** True when the owner asked Windows or the browser for less motion. */
export const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
