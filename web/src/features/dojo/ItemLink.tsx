import { useState } from 'react'
import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import { Badge, Button, Checkbox, Dialog } from '../../components/ui'
import type { DojoItem } from './dojoApi'
import { LARGE_DOWNLOAD_HINT, WARNINGS, acknowledge, confirmWarnings, readAcknowledged } from './dojoLib'

/** Red, orange and amber badges for an item's warnings. The selector never hides warned items; it only labels them. */
export function WarningBadges({ item }: { item: Pick<DojoItem, 'warnings'> }) {
  if (item.warnings.length === 0) return null
  return (
    <span className="dojo-badges">
      {item.warnings.map((w) => (
        <Badge key={w} tone={WARNINGS[w]?.tone ?? 'warning'} title={w === 'large-download' ? LARGE_DOWNLOAD_HINT : WARNINGS[w]?.confirm ?? undefined}>
          {WARNINGS[w]?.label ?? w}
        </Badge>
      ))}
    </span>
  )
}

/**
 * Opens an external page in a new tab. Items with live-malware or untrusted-binary warnings
 * ask for a confirm on the first click, unless "don't show again" was ticked for that item.
 */
export function ItemLink({ item, href = item.url, children, variant = 'secondary' }: { item: DojoItem; href?: string; children?: ReactNode; variant?: 'primary' | 'secondary' | 'ghost' }) {
  const [open, setOpen] = useState(false)
  const [dontAsk, setDontAsk] = useState(false)
  const warnings = confirmWarnings(item)
  const label = children ?? 'Open'

  const link = (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`ui-btn ui-btn--${variant} ui-btn--sm`} aria-label={`${typeof label === 'string' ? label : 'Open'}: ${item.title} (opens in a new tab)`}
      onClick={(event) => {
        if (warnings.length > 0 && !readAcknowledged().has(item.id)) {
          event.preventDefault()
          setOpen(true)
        }
      }}
    >
      <ExternalLink size={14} aria-hidden="true" /> {label}
    </a>
  )

  return (
    <>
      {link}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Before you open this"
        description={item.title}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <a href={href} target="_blank" rel="noopener noreferrer" className="ui-btn ui-btn--primary ui-btn--md" data-autofocus
              onClick={() => {
                if (dontAsk) acknowledge(item.id)
                setOpen(false)
              }}
            >
              <ExternalLink size={14} aria-hidden="true" /> Open anyway
            </a>
          </>
        }
      >
        <div className="dojo-confirm">
          {warnings.map((w) => (
            <p key={w} className={`dojo-confirm__msg dojo-confirm__msg--${WARNINGS[w].tone}`}>{WARNINGS[w].confirm}</p>
          ))}
          <Checkbox label="Don't show again for this item" checked={dontAsk} onChange={(e) => setDontAsk(e.target.checked)} />
        </div>
      </Dialog>
    </>
  )
}
