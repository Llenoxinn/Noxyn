import { useMemo } from 'react'
import { useNavigate } from 'react-router'
import { useRegisterCommands } from '../../shell/commandsRegistry'

/** The search command for the career page, on both Dojo pages. */
export function useCareerCommand() {
  const navigate = useNavigate()
  const commands = useMemo(
    () => [{ id: 'dojo.career', label: 'Dojo: career', group: 'Go to', keywords: ['cert', 'certification', 'resume', 'course'], run: () => navigate('/dojo/career') }],
    [navigate],
  )
  useRegisterCommands(commands)
}
