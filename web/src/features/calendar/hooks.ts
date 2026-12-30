import { useCallback, useSyncExternalStore } from 'react'
import type { CSSProperties } from 'react'
import { courseToken } from '../../design/themes'

/** The --c and --onc a block, chip or flag is drawn with. */
export function paint(code: string | null): CSSProperties {
  const id = courseToken(code)
  return { '--c': `var(--${id ?? 'text'})`, '--onc': id ? `var(--on-${id})` : 'var(--bg)' } as CSSProperties
}

export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (change: () => void) => {
      const media = window.matchMedia?.(query)
      media?.addEventListener('change', change)
      return () => media?.removeEventListener('change', change)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(query).matches ?? true)
}
