import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { useRegisterCommands } from '../shell/commands'
import type { Command } from '../shell/commands'
import { APPS } from './apps'
import { TOOLS } from './tools'

/**
 * Palette commands for every course tool ("Open DFA simulator") and every app ("Open BELaude").
 * Call once in a component that is always mounted (the Shell); the tool/app pages also call it
 * so the commands exist there even before that wiring is done.
 */
export function useLauncherCommands() {
  const navigate = useNavigate()
  const commands = useMemo<Command[]>(
    () => [
      ...TOOLS.map((t) => ({
        id: `tool:${t.id}`,
        label: `Open ${t.name}`,
        group: 'Tools',
        keywords: [t.courseCode, t.id, 'tool'],
        run: () => navigate(`/tools/${t.id}`),
      })),
      ...APPS.map((a) => ({
        id: `app:${a.id}`,
        label: `Open ${a.name}`,
        group: 'Apps',
        keywords: ['app', a.id],
        run: () => {
          const url = a.liveUrl ?? a.repoUrl
          window.open(url, '_blank', 'noopener,noreferrer')
        },
      })),
    ],
    [navigate],
  )
  useRegisterCommands(commands)
}
