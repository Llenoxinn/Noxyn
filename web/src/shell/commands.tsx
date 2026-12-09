import { useCallback, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { CommandsContext } from './commandsRegistry'
import type { Command } from './commandsRegistry'

/**
 * Holds every registered command. Registration lives in a ref, so registering never
 * re-renders; the palette reads getCommands() whenever it opens.
 */
export function CommandsProvider({ children }: { children: ReactNode }) {
  const store = useRef(new Map<symbol, Command[]>())

  const register = useCallback((owner: symbol, commands: Command[]) => {
    store.current.set(owner, commands)
    return () => {
      store.current.delete(owner)
    }
  }, [])
  const getCommands = useCallback(() => Array.from(store.current.values()).flat(), [])
  const value = useMemo(() => ({ register, getCommands }), [register, getCommands])

  return <CommandsContext.Provider value={value}>{children}</CommandsContext.Provider>
}
