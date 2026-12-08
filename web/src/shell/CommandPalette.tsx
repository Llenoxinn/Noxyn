import { useMemo, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Dialog } from '../components/ui'
import { useCommandList } from './commands'
import type { Command } from './commands'

export function filterCommands(commands: Command[], query: string): Command[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return commands
  return commands.filter((command) => {
    const haystack = [command.label, command.group, ...(command.keywords ?? [])].join(' ').toLowerCase()
    return tokens.every((token) => haystack.includes(token))
  })
}

/** Ctrl/Cmd+K palette: filter input (combobox) + list (listbox). Arrows move, Enter runs, Esc closes. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const getCommands = useCommandList()
  if (!open) return null
  return <PaletteBody commands={getCommands()} onClose={onClose} />
}

function PaletteBody({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const results = useMemo(() => filterCommands(commands, query), [commands, query])
  const current = Math.min(active, Math.max(results.length - 1, 0))

  const groups = useMemo(() => {
    const map = new Map<string, { command: Command; index: number }[]>()
    results.forEach((command, index) => {
      const list = map.get(command.group) ?? []
      list.push({ command, index })
      map.set(command.group, list)
    })
    return Array.from(map.entries())
  }, [results])

  function run(command: Command | undefined) {
    if (!command) return
    onClose()
    command.run()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive(results.length ? (current + 1) % results.length : 0)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(results.length ? (current - 1 + results.length) % results.length : 0)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      run(results[current])
    }
  }

  const optionId = (index: number) => `palette-option-${index}`

  return (
    <Dialog open onClose={onClose} title="Command palette">
      <div className="palette">
        <input
          className="ui-control palette__input"
          role="combobox"
          aria-label="Search commands"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={results.length ? optionId(current) : undefined}
          aria-autocomplete="list"
          placeholder="Type a command or page"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          data-autofocus
        />
        <div id="palette-list" role="listbox" aria-label="Commands" className="palette__list">
          {results.length === 0 && <p className="palette__empty">No matching commands.</p>}
          {groups.map(([group, items]) => (
            <div key={group} role="group" aria-label={group} className="palette__group">
              <div className="palette__group-label" aria-hidden="true">{group}</div>
              {items.map(({ command, index }) => (
                <div
                  key={command.id}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === current}
                  className={['palette__option', index === current && 'is-active'].filter(Boolean).join(' ')}
                  onMouseMove={() => setActive(index)}
                  onClick={() => run(command)}
                >
                  {command.label}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  )
}
