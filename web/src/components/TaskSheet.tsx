import type { TaskItem } from '../api/types'
import { Sheet } from './ui'

/**
 * PLACEHOLDER. Agent E replaces the body with the real create/edit form.
 * Keep the props: the shell mounts <TaskSheet open onClose /> once; pass `task` when editing.
 */
export function TaskSheet({ open, onClose }: { open: boolean; onClose: () => void; task?: TaskItem }) {
  return (
    <Sheet open={open} onClose={onClose} title="New task">
      <p>The task form is coming soon.</p>
    </Sheet>
  )
}
