import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../../api/client'
import { useToast } from '../../components/ui'
import { courseToken } from '../../design/themes'
import { Sound } from '../../lib/sound'
import { CourseMark } from '../../nx/Mark'
import { errorText, filesKey } from './api'
import type { StoredFile } from './api'

/** Takes a file off the shelf, back to its binder, with an Undo that brings the file and its highlights back. */
export function useTakeOff() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { toast } = useToast()

  return useCallback(
    async (file: StoredFile) => {
      const fail = (e: unknown) => toast({ tone: 'danger', message: errorText(e) })
      const refresh = () => qc.invalidateQueries({ queryKey: filesKey })
      try {
        const { trashId } = await api<{ trashId: string }>(`/files/${file.id}`, { method: 'DELETE' })
        Sound.play('undo')
        void navigate(`/files/${courseToken(file.courseCode)}`)
        await refresh()
        toast({
          message: 'Deleted',
          sub: file.name,
          mark: <CourseMark code={file.courseCode} size={21} />,
          action: {
            label: 'Undo',
            onClick: () => {
              api(`/files/trash/${trashId}/restore`, { method: 'POST' }).catch(fail).finally(refresh)
            },
          },
        })
      } catch (e) {
        fail(e)
      }
    },
    [qc, navigate, toast],
  )
}
