/** The prototype's pilesBlock(): the five boxes, how many cards are in each and how often each comes back. */
import type { ReactNode } from 'react'
import { Piles } from '../../nx/viz/Piles'
import { SecHead } from '../../nx/SecHead'
import { GAPS } from './leitner'

export function Boxes({ boxes, hot, links, note }: { boxes: number[]; hot: number; links: ReactNode; note?: string }) {
  return (
    <section className="pl">
      <SecHead name="boxes/" note="one sheet is 3 cards">
        {links}
      </SecHead>
      <Piles boxes={boxes} hot={hot} />
      <div className="five">
        {boxes.map((n, i) => (
          <span key={i}>
            <b>{n}</b>
            <small>{GAPS[i] === 1 ? 'every day' : `every ${GAPS[i]} days`}</small>
          </span>
        ))}
      </div>
      {note && <p className="mut rv-note">{note}</p>}
    </section>
  )
}
