import { useState } from 'react'
import type { AnchorHTMLAttributes } from 'react'
import { Checkbox } from '../../nx/Segmented'
import type { DojoItem } from './dojoApi'
import { LARGE_DOWNLOAD_HINT, WARNINGS, acknowledge, confirmWarnings, readAcknowledged } from './dojoLib'
import { Modal } from './Modal'

/**
 * A plain link to an external page, in a new tab. Items with live-malware or untrusted-binary warnings
 * ask for a confirm on the first click, unless "don't show again" was ticked for that item.
 */
export function OutLink({ item, href = item.url, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { item: DojoItem; href?: string }) {
  const [open, setOpen] = useState(false)
  const [dontAsk, setDontAsk] = useState(false)
  const warnings = confirmWarnings(item)
  const close = () => setOpen(false)

  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        {...rest}
        onClick={(event) => {
          if (warnings.length === 0 || readAcknowledged().has(item.id)) return
          event.preventDefault()
          setOpen(true)
        }}
      />
      {open && (
        <Modal name="Before you open this" onClose={close}>
          <p className="mut">{item.title}</p>
          {warnings.map((w) => (
            <p key={w}>{WARNINGS[w].confirm}</p>
          ))}
          <label className="acts">
            <Checkbox checked={dontAsk} aria-label="Don't show again for this item" onClick={() => setDontAsk((v) => !v)} />
            <span>Don't show again for this item</span>
          </label>
          <div className="acts">
            <a
              className="btn pri"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              data-autofocus
              onClick={() => {
                if (dontAsk) acknowledge(item.id)
                close()
              }}
            >
              Open anyway
            </a>
            <button type="button" className="btn sec" onClick={close}>Cancel</button>
          </div>
        </Modal>
      )}
    </>
  )
}

/** An item's warnings in plain words; live malware in the danger colour. */
export function Warnings({ item }: { item: Pick<DojoItem, 'warnings'> }) {
  return item.warnings.map((w) => (
    <span key={w}>
      {', '}
      <b
        className={WARNINGS[w]?.tone === 'neutral' ? undefined : 't-soon'}
        style={WARNINGS[w]?.tone === 'danger' ? { color: 'var(--danger)' } : undefined}
        title={w === 'large-download' ? LARGE_DOWNLOAD_HINT : (WARNINGS[w]?.confirm ?? undefined)}
      >
        {(WARNINGS[w]?.label ?? w).toLowerCase()}
      </b>
    </span>
  ))
}
