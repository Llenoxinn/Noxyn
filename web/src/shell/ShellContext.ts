import { createContext, useContext } from 'react'

export interface ShellActions {
  /** Opens the task sheet from anywhere (header buttons, empty states). */
  openTaskSheet: () => void
  openCommandPalette: () => void
  openShortcuts: () => void
}

export const ShellContext = createContext<ShellActions | null>(null)

export function useShell(): ShellActions {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error('useShell must be used inside <Shell>')
  return ctx
}
