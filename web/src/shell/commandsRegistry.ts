import { createContext, useContext, useEffect } from 'react'

export interface Command {
  id: string
  label: string
  /** Heading the command is listed under, e.g. 'Go to', 'Create', 'Notes'. */
  group: string
  /** Extra words that should match the filter. */
  keywords?: string[]
  run: () => void
}

export interface Registry {
  register: (owner: symbol, commands: Command[]) => () => void
  getCommands: () => Command[]
}

export const CommandsContext = createContext<Registry | null>(null)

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
