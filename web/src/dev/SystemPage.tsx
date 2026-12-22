import { useEffect, useState } from 'react'
import { COURSE_IDS, palette, ratio } from '../design/themes'
import { THEMES, resolveTheme, useAccent, useTheme } from '../lib/theme'
import { Mark } from '../nx/Mark'
import { SecHead } from '../nx/SecHead'

/**
 * Development only (/dev/system): the prototype's #system page drawn with the app's real tokens and parts,
 * so the two can be compared side by side. Each build step adds its parts here.
 */

const COURSE_CODES: Record<(typeof COURSE_IDS)[number], string> = { arts1: 'ARTS 1', math10: 'MATH 10', cmsc106: 'CMSC 106', cmsc127: 'CMSC 127', cmsc133: 'CMSC 133', cmsc141: 'CMSC 141', pe2: 'PE 2' }

const TYPE: [string, string, string, string, number, string][] = [
  ['Display', 'Hubot Sans, 75% wide, 600', '60 / 62', 'hub', 60, 'Two things before lab.'],
  ['Title', 'Hubot Sans, 75% wide, 600', '30 / 36', 'hub', 30, 'Midterm reviewer, week 8'],
  ['Path', 'Hubot Sans, 75% wide, 500', '22 / 26', 'hub', 22, 'this-week/'],
  ['Big number', 'Mona Sans, 75% wide, 600', '72 / 65', 'mnum', 72, '13:36'],
  ['Body', 'Mona Sans, 400', '15 / 23', '', 15, 'Pick s, split into xyz, pump until it leaves the language.'],
  ['Label', 'Mona Sans, 600', '15 / 20', 'semi', 15, 'Add 24 tasks'],
  ['Small', 'Mona Sans, 400', '13 / 18', 'smol', 13, 'CMSC 141, problem set'],
  ['Code', 'JetBrains Mono, 400. Editor only', '14 / 24', 'mono', 14, 'jne again ; zf = 0'],
]

const SWATCHES: [string, string?][] = [
  ['bg', 'page'], ['surface'], ['surface2', 'surface 2'], ['border'], ['strong', 'border strong'], ['faint'], ['muted'], ['text'], ['accent'],
  ['on', 'on accent'], ['danger'], ['warning'], ['f0', 'fill 0'], ['f1', 'fill 1'], ['f2', 'fill 2'], ['f3', 'fill 3'], ['f4', 'fill 4'], ['pop'],
]

const SAY: Record<string, string> = { text: 'Midterm reviewer', muted: 'CMSC 141, problem set', faint: 'Not connected', accent: 'Open calendar', danger: '2 days late', warning: '14:00' }
const GROUNDS: [string, string][] = [['bg', 'page'], ['surface', 'surface'], ['surface2', 'surface 2']]

function Box({ id, title, note, full, children }: { id: string; title: string; note: string; full?: boolean; children: React.ReactNode }) {
  return (
    <section className={full ? 'sys full' : 'sys'} data-sys={id}>
      <SecHead name={`${title}/`} note={note} />
      {children}
    </section>
  )
}

/** The live value of a token, read from <html>. */
const token = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${n}`).trim()
const measured = (fg: string, bg: string) => {
  const a = token(fg)
  const b = token(bg)
  return /^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b) ? ratio(a, b).toFixed(1) : '–'
}

function Reading() {
  const fills: [string, string, string][] = [
    ['accent', 'on', 'Add task'], ['text', 'bg', 'Focus'], ['bar', 'bartext', 'CMSC 133 lab'], ['bar', 'pop', '1 h 20 m'], ['danger', 'bg', 'MATH 10 is there'],
    ...COURSE_IDS.map((c): [string, string, string] => [c, `on-${c}`, COURSE_CODES[c]]),
  ]
  return (
    <Box id="Reading" title="reading" note="measured here, in this theme. Small text needs 4.5 or more" full>
      <table className="readt">
        <tbody>
          <tr>
            <th />
            {GROUNDS.map(([, l]) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
          {Object.entries(SAY).map(([k, x]) => (
            <tr key={k}>
              <th>{k}</th>
              {GROUNDS.map(([g]) => (
                <td key={g} style={{ background: `var(--${g})`, color: `var(--${k})` }}>
                  <b>{x}</b>
                  <em>{measured(k, g)}</em>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="fillt">
        {fills.map(([b, f, x]) => (
          <div key={b + f} style={{ background: `var(--${b})`, color: `var(--${f})` }}>
            <b>{x}</b>
            <em>{measured(f, b)}</em>
          </div>
        ))}
      </div>
    </Box>
  )
}

export function SystemPage() {
  const { theme, setTheme } = useTheme()
  const { accent } = useAccent()
  const name = resolveTheme(theme)
  const t = palette(name)
  // Re-measure after the theme's tokens are on <html>.
  const [, redraw] = useState(0)
  useEffect(() => {
    const id = requestAnimationFrame(() => redraw((n) => n + 1))
    return () => cancelAnimationFrame(id)
  }, [theme, accent])

  return (
    <>
      <div className="seg wrap" role="group" aria-label="Theme (development only)" style={{ margin: '16px var(--g)' }}>
        {THEMES.map((o) => (
          <button key={o.id} type="button" aria-pressed={theme === o.id} onClick={() => setTheme(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
      <div className="system">
        <Box id="Type" title="type" note="two families from GitHub, plus a code face that never leaves the editor" full>
          <div className="types">
            {TYPE.map(([n, f, z, c, s, x]) => (
              <div key={n}>
                <span>
                  <b>{n}</b>
                  <small>{f}</small>
                  <small>{z}</small>
                </span>
                <p className={c} style={{ fontSize: s }}>
                  {x}
                </p>
              </div>
            ))}
          </div>
          <div className="glyphs">
            <p className="hub">Aa</p>
            <p className="hub">
              ABCDEFGHIJKLMNOPQRSTUVWXYZ
              <br />
              abcdefghijklmnopqrstuvwxyz
              <br />
              0123456789 / : . , ? !
            </p>
            <p className="mnum">Aa</p>
            <p>
              ABCDEFGHIJKLMNOPQRSTUVWXYZ
              <br />
              abcdefghijklmnopqrstuvwxyz
              <br />
              0123456789 / : . , ? !
            </p>
          </div>
        </Box>
        <Box id="Colour" title="colour" note="the names used in code, in the theme you are looking at" full>
          <div className="swts">
            {SWATCHES.map(([n, l]) => (
              <div className="swt" key={n}>
                <i style={{ background: `var(--${n})` }} />
                <b>{l ?? n}</b>
                <small>{t[n]}</small>
              </div>
            ))}
          </div>
        </Box>
        <Reading />
        <Box id="Themes" title="themes" note="same names, five sets" full>
          <div className="thm">
            {THEMES.filter((o) => o.id !== 'system').map((o) => {
              const p = palette(o.id as typeof name)
              return (
                <div key={o.id} style={{ background: p.bg, color: p.text }}>
                  <b>{o.id}</b>
                  <p>
                    {['surface', 'border', 'muted', 'text', 'accent', 'f1', 'f2', 'f3', 'f4', 'danger'].map((n) => (
                      <i key={n} style={{ background: p[n] }} />
                    ))}
                  </p>
                  <span style={{ background: p.accent, color: p.on }}>Add task</span>
                </div>
              )
            })}
          </div>
        </Box>
        <Box id="Courses" title="courses" note="a mark, a colour and a code. 7, 14, 21, 42, 84 px only" full>
          <div className="crs">
            {COURSE_IDS.map((c) => (
              <div key={c} style={{ ['--c' as string]: `var(--${c})`, ['--onc' as string]: `var(--on-${c})` }}>
                <Mark id={c} size={84} />
                <b>{COURSE_CODES[c]}</b>
                <small>{t[c]}</small>
                <span>
                  <Mark id={c} size={42} />
                  <Mark id={c} size={21} />
                  <Mark id={c} size={14} />
                </span>
              </div>
            ))}
          </div>
        </Box>
      </div>
    </>
  )
}
