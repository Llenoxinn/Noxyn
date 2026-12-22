import { useEffect, useRef } from 'react'

export interface ShortcutInfo {
  keys: string
  label: string
}

/** Shown in the shortcuts sheet. Keep in sync with useHotkeys below. */
export const SHORTCUTS: ShortcutInfo[] = [
  { keys: 'Ctrl K', label: 'Search' },
  { keys: 'Esc', label: 'Close the menu' },
  { keys: 'N', label: 'New task' },
  { keys: 'G then T', label: 'Go to Today' },
  { keys: 'G then K', label: 'Go to Tasks' },
  { keys: 'G then C', label: 'Go to Calendar' },
  { keys: 'G then N', label: 'Go to Notes' },
  { keys: 'G then L', label: 'Go to Files' },
  { keys: 'G then R', label: 'Go to Review' },
  { keys: 'G then F', label: 'Go to Focus' },
  { keys: 'G then D', label: 'Go to Dojo' },
  { keys: '?', label: 'Show keyboard shortcuts' },
]

const SEQUENCE_WINDOW_MS = 900

/** Second key after "g" -> route. */
const GO_TO: Record<string, string> = { t: '/', k: '/tasks', c: '/calendar', n: '/notes', l: '/files', r: '/review', f: '/focus', d: '/dojo' }

export interface HotkeyHandlers {
  onNewTask: () => void
  onSearch: () => void
  onShortcuts: () => void
  onEscape: () => void
  onNavigate: (path: string) => void
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || target.matches('input,textarea,select,[role=radio]')
}

/**
 * The only place global shortcuts are handled.
 * - Ctrl/Cmd+K always opens search (a modifier combo never types text). Escape closes the menu.
 * - Plain keys (N, ?, g+key) never fire while typing or choosing in a field, nor while a dialog is open.
 */
export function useHotkeys(handlers: HotkeyHandlers) {
  const latest = useRef(handlers)
  useEffect(() => {
    latest.current = handlers
  })

  useEffect(() => {
    let pendingG = 0

    function onKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase()

      if ((event.ctrlKey || event.metaKey) && key === 'k') {
        event.preventDefault()
        latest.current.onSearch()
        return
      }
      if (event.key === 'Escape') latest.current.onEscape()

      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (isTypingTarget(event.target) || document.querySelector('dialog[open],[role="dialog"]')) return

      if (pendingG && Date.now() - pendingG < SEQUENCE_WINDOW_MS) {
        pendingG = 0
        const path = GO_TO[key]
        if (path) {
          event.preventDefault()
          latest.current.onNavigate(path)
        }
        return
      }
      pendingG = 0

      if (key === 'g') {
        pendingG = Date.now()
      } else if (key === 'n') {
        event.preventDefault()
        latest.current.onNewTask()
      } else if (event.key === '?') {
        event.preventDefault()
        latest.current.onShortcuts()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
}
