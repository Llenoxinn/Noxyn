import { MermaidBlock } from '../../notes/MermaidBlock'
import '../tools.css'
import './theory.css'

const MAX_DRAWN = 30
const MAX_ROWS = 100

/** A state diagram, or a note when the machine is too large to read. */
export function Diagram({ states, source }: { states: number; source: string }) {
  if (states > MAX_DRAWN) return <p className="tool__muted">{states} states is too many to draw. Use the table.</p>
  return (
    <figure className="theory-diagram" tabIndex={0} aria-label="State diagram, scrolls sideways" style={{ '--states': states } as React.CSSProperties}>
      <MermaidBlock code={source} />
    </figure>
  )
}

/** A table whose first column names the row. */
export function StateTable({ caption, headings, rows }: { caption: string; headings: string[]; rows: string[][] }) {
  return (
    <div className="tool__scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className="tool-table">
        <caption className="tool__muted" style={{ textAlign: 'left', paddingBottom: 'var(--space-2)' }}>
          {caption}
          {rows.length > MAX_ROWS && ` (first ${MAX_ROWS} of ${rows.length} rows)`}
        </caption>
        <thead>
          <tr>{headings.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.slice(0, MAX_ROWS).map(([state, ...cells]) => (
            <tr key={state}>
              <th scope="row" className="tool__mono">{state}</th>
              {cells.map((cell, i) => <td key={i} className="tool-table__cell">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
