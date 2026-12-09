import type { Command } from './commandsRegistry'

export function filterCommands(commands: Command[], query: string): Command[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return commands
  return commands.filter((command) => {
    const haystack = [command.label, command.group, ...(command.keywords ?? [])].join(' ').toLowerCase()
    return tokens.every((token) => haystack.includes(token))
  })
}
