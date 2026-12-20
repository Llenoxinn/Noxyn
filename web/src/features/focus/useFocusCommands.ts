import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { useRegisterCommands } from '../../shell/commandsRegistry'
import type { Command } from '../../shell/commandsRegistry'
import { useFocusTimer } from './FocusTimerContext'

/** Palette commands: Start, Pause/Resume and Stop focus. Only the ones that make sense right now are listed. */
export function useFocusCommands() {
  const { state, start, pause, resume, stop } = useFocusTimer()
  const navigate = useNavigate()
  const phase = state.phase

  const commands = useMemo<Command[]>(() => {
    const list: Command[] = []
    if (phase === 'idle' || phase === 'break') {
      list.push({
        id: 'focus-start',
        label: 'Start focus',
        group: 'Focus',
        keywords: ['timer', 'pomodoro', 'study'],
        run: () => {
          start({ focusMin: 25, breakMin: 5, courseCode: null, taskId: null })
          navigate('/focus')
        },
      })
    }
    if (phase === 'running') list.push({ id: 'focus-pause', label: 'Pause focus', group: 'Focus', keywords: ['timer'], run: pause })
    if (phase === 'paused') list.push({ id: 'focus-resume', label: 'Resume focus', group: 'Focus', keywords: ['timer'], run: resume })
    if (phase !== 'idle') list.push({ id: 'focus-stop', label: 'Stop focus', group: 'Focus', keywords: ['timer', 'end'], run: stop })
    return list
  }, [phase, start, pause, resume, stop, navigate])

  useRegisterCommands(commands)
}
