import { ACCENTS, THEME_HINTS, THEME_NAMES, palette } from '../../design/themes'
import type { ThemeName } from '../../design/themes'
import { Sound } from '../../lib/sound'
import { resolveTheme, useAccent, useTheme } from '../../lib/theme'
import type { ThemePreference } from '../../lib/theme'
import { SettingRow } from './SettingRow'

/** What a screen reader calls each of themes.ts ACCENTS. */
const ACCENT_NAMES: Record<string, string> = {
  '#0a50db': 'blue', '#8250df': 'violet', '#b01c75': 'pink', '#c53211': 'red', '#be5b00': 'orange', '#8a6a00': 'gold', '#0a7f8f': 'teal', '#3b4650': 'slate',
}

/** A small picture of the app in one theme. */
function Thumb({ theme }: { theme: ThemeName }) {
  const t = palette(theme)
  const r = (x: number, y: number, w: number, h: number, fill: string) => <rect x={x} y={y} width={w} height={h} fill={fill} />
  return (
    <svg viewBox="0 0 120 70" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" aria-hidden="true">
      {r(0, 0, 120, 70, t.bg)}
      {r(0, 0, 120, 11, t.bar)}
      {r(8, 4, 14, 3, t.pop)}
      {r(90, 11, 30, 9, t.accent)}
      {r(8, 26, 52, 6, t.text)}
      {r(8, 35, 38, 6, t.text)}
      {r(8, 54, 24, 8, t.text)}
      {[0, 1, 2, 3, 4].flatMap((i) => [0, 1, 2, 3].map((j) => <rect key={`${i}-${j}`} x={72 + i * 9} y={28 + j * 9} width={8} height={8} fill={t[`f${(i * 3 + j * 2) % 5}`]} />))}
    </svg>
  )
}

export function AppearanceSection() {
  const { theme, setTheme } = useTheme()
  const { accent, setAccent } = useAccent()
  const drawn = palette(resolveTheme(theme))

  function pick(next: ThemePreference) {
    setTheme(next)
    Sound.play('tap')
  }
  function paint(next: string) {
    setAccent(next)
    Sound.play('tap')
  }

  return (
    <>
      <div className="thumbs">
        <button type="button" aria-pressed={theme === 'system'} onClick={() => pick('system')}>
          <span className="duo">
            <Thumb theme="green" />
            <Thumb theme="dark" />
          </span>
          <b>System</b>
          <small>follows Windows</small>
        </button>
        {THEME_NAMES.map((t) => (
          <button key={t} type="button" aria-pressed={theme === t} onClick={() => pick(t)}>
            <span>
              <Thumb theme={t} />
            </span>
            <b>{t[0].toUpperCase() + t.slice(1)}</b>
            <small>{THEME_HINTS[t]}</small>
          </button>
        ))}
      </div>
      <SettingRow label="Accent" sub="Buttons, belts, piles and posters. Course colours stay.">
        <div className="tpick acc">
          <button type="button" aria-pressed={!accent} aria-label="Theme default" style={{ background: drawn.accent }} onClick={() => setAccent('')} />
          <s />
          {ACCENTS.map((a) => (
            <button key={a} type="button" aria-pressed={accent === a} aria-label={`Accent ${ACCENT_NAMES[a]}`} style={{ background: a }} onClick={() => paint(a)} />
          ))}
          <label className="cust">
            Custom
            <input type="color" id="accent" value={accent || drawn.accent} onChange={(e) => setAccent(e.target.value)} />
          </label>
        </div>
        {accent && (
          <button type="button" className="lnk" onClick={() => setAccent('')}>
            Reset to theme default
          </button>
        )}
      </SettingRow>
    </>
  )
}
