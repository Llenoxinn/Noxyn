import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'

export interface Command {
  id: string
  label: string
  /** Heading the command is listed under, e.g. 'Go to', 'Create', 'Notes'. */
  group: string
  /** Extra words that should match the filter. */
  keywords?: string[]
  run: () => void
}

interface Registry {
  register: (owner: symbol, commands: Command[]) => () => void
  getCommands: () => Command[]
}

const CommandsContext = createContext<Registry | null>(null)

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

function useRegistry() {
  const ctx = useContext(CommandsContext)
  if (!ctx) throw new Error('commands hooks must be used inside <CommandsProvider>')
  return ctx
}

/**
 * Register commands for as long as the calling component is mounted, e.g. a notes page
 * registering "New note". Cheap to call with a new array each render.
 */
export function useRegisterCommands(commands: Command[]) {
  const { register } = useRegistry()
  useEffect(() => {
    const owner = Symbol('commands')
    return register(owner, commands)
  }, [register, commands])
}

/** For the palette itself. */
export function useCommandList() {
  return useRegistry().getCommands
}
