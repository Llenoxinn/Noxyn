import { State } from '../nx/State'
import { useShell } from '../shell/ShellContext'

export function NotFoundPage() {
  const { openSearch } = useShell()
  return <State kind={404} on={[undefined, openSearch]} />
}
