import { useRef } from 'react'
import { State } from '../../nx/State'
import { ACCEPT } from './lib'
import type { StoredFile } from './api'

export interface FileActions {
  /** "Find it": the chosen file becomes this row's copy again. */
  onReplace: (id: number, file: File) => void
  /** "Take it off": deletes the row, with Undo. */
  onTakeOff: (file: StoredFile) => void
}

/** The state for a file whose copy is gone. */
export function Moved({ file, small, onReplace, onTakeOff }: { file: StoredFile; small?: boolean } & FileActions) {
  const find = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={find}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Find the file"
        onChange={(e) => {
          const chosen = e.target.files?.[0]
          if (chosen) onReplace(file.id, chosen)
          e.target.value = ''
        }}
      />
      <State kind="moved" small={small} file={file.name} on={[() => find.current?.click(), () => onTakeOff(file)]} />
    </>
  )
}
