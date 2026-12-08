import { Sheet } from '../components/ui'
import { SHORTCUTS } from './useHotkeys'

export function ShortcutsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Keyboard shortcuts" description="Shortcuts are off while you type in a field.">
      <dl className="shortcuts">
        {SHORTCUTS.map((shortcut) => (
          <div key={shortcut.keys} className="shortcuts__row">
            <dt>{shortcut.label}</dt>
            <dd>
              {shortcut.keys.split(' ').map((part, index) =>
                part === 'then' ? (
                  <span key={index} className="shortcuts__then">then</span>
                ) : (
                  <kbd key={index}>{part}</kbd>
                ),
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Sheet>
  )
}
