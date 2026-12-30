import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { THEME_NAMES, palette } from '../design/themes'
import type { ThemeName } from '../design/themes'
import {
  POSTER_KINDS,
  SIZES,
  buildPosterContent,
  usePosterData,
} from '../features/poster/posterData'
import type { PosterFormat, PosterKind, PosterSize } from '../features/poster/posterData'
import type { PosterOptions } from '../features/poster/posterExport'
import { blobOf, drawPoster, pdfOf, saveAs } from '../features/poster/posterExport'
import { Sound } from '../lib/sound'
import { resolveTheme, useTheme } from '../lib/theme'
import { FoldButton } from '../nx/FoldButton'
import { SecHead } from '../nx/SecHead'
import { Belt } from '../nx/viz/Belt'
import { CareerMap } from '../nx/viz/CareerMap'
import { City } from '../nx/viz/City'
import { Piles } from '../nx/viz/Piles'
import { Week } from '../nx/viz/Week'

const KIND_NAMES: Record<PosterKind, string> = {
  semester: 'Everything',
  calendar: 'Week',
  review: 'Review',
  dojo: 'Dojo',
  focus: 'Focus',
  career: 'Career',
}

function isPosterKind(value: string | null): value is PosterKind {
  return value !== null && (POSTER_KINDS as readonly string[]).includes(value)
}

export function PosterPage() {
  const [searchParams] = useSearchParams()
  const rawKind = searchParams.get('kind')
  const { theme: appTheme } = useTheme()
  const { data, viz } = usePosterData()

  const [kind, setKind] = useState<PosterKind>(() => (isPosterKind(rawKind) ? rawKind : 'semester'))
  const [lastRawKind, setLastRawKind] = useState(rawKind)
  const [size, setSize] = useState<PosterSize>('story')
  const [pickedTheme, setPickedTheme] = useState<ThemeName | null>(null)
  const [fmt, setFmt] = useState<PosterFormat>('png')
  const [customHead, setCustomHead] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [showStats, setShowStats] = useState(true)
  const [showCredit, setShowCredit] = useState(true)
  const [showName, setShowName] = useState(false)
  const [copyLabel, setCopyLabel] = useState('Copy image')

  const cvRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(0)
  const copyTimerRef = useRef<number | null>(null)

  if (rawKind !== lastRawKind) {
    setLastRawKind(rawKind)
    if (isPosterKind(rawKind)) {
      setKind(rawKind)
      setCustomHead(null)
    }
  }

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const posterTheme = pickedTheme ?? resolveTheme(appTheme)
  const content = useMemo(() => buildPosterContent(data, kind), [data, kind])
  const headValue = customHead !== null ? customHead : content.head

  const options = useMemo<PosterOptions>(
    () => ({
      kind,
      size,
      theme: posterTheme,
      fmt,
      head: customHead !== null && customHead !== '' ? customHead : content.head,
      name,
      show: { stats: showStats, credit: showCredit, name: showName },
    }),
    [kind, size, posterTheme, fmt, customHead, content.head, name, showStats, showCredit, showName],
  )

  useEffect(() => {
    const cv = cvRef.current
    if (!cv) return
    const n = ++drawingRef.current
    const tmp = document.createElement('canvas')
    if (!tmp.getContext('2d')) return
    void drawPoster(tmp, options, data).then(() => {
      if (n !== drawingRef.current || !cv.isConnected) return
      cv.width = tmp.width
      cv.height = tmp.height
      const ctx = cv.getContext('2d')
      if (ctx) ctx.drawImage(tmp, 0, 0)
    })
  }, [options, data])

  const handleSave = useCallback(async () => {
    const canvas = document.createElement('canvas')
    await drawPoster(canvas, options, data)
    const blob = fmt === 'pdf' ? await pdfOf(canvas) : await blobOf(canvas)
    saveAs(blob, `noxyn-${kind}-${size}.${fmt}`)
  }, [options, data, fmt, kind, size])

  const handleCopy = useCallback(async () => {
    const cv = cvRef.current
    if (!cv) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobOf(cv) })])
      setCopyLabel('Copied')
      Sound.play('done')
    } catch {
      setCopyLabel('Copy is blocked here')
    }
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopyLabel('Copy image'), 1600)
  }, [])

  function selectKind(next: PosterKind) {
    setKind(next)
    setCustomHead(null)
    Sound.play('tap')
  }

  function renderThumb(id: PosterKind) {
    switch (id) {
      case 'semester':
        return (
          <svg className="soft" viewBox="0 0 160 74" aria-hidden="true">
            <svg x="0" y="0" width="74" height="32">
              <Week {...viz.week} width={74} height={32} />
            </svg>
            <svg x="86" y="0" width="70" height="32">
              <Piles boxes={viz.piles} width={70} height={32} />
            </svg>
            <svg x="0" y="48" width="74" height="18">
              <Belt days={viz.belt} />
            </svg>
            <svg x="86" y="42" width="70" height="31">
              <CareerMap lines={viz.map} live={false} />
            </svg>
          </svg>
        )
      case 'calendar':
        return <Week {...viz.week} width={160} height={70} />
      case 'review':
        return <Piles boxes={viz.piles} width={160} height={70} />
      case 'dojo':
        return <Belt days={viz.belt} />
      case 'focus':
        return <City blocks={viz.city} width={160} height={70} />
      case 'career':
        return <CareerMap lines={viz.map} live={false} />
    }
  }

  return (
    <div className="studio">
      <section className="ctl">
        <SecHead name="poster/" note="nothing is uploaded" />

        <div className="kinds" role="group" aria-label="Poster kind">
          {POSTER_KINDS.map((id) => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => selectKind(id)}>
              <span aria-hidden="true">{renderThumb(id)}</span>
              {KIND_NAMES[id]}
            </button>
          ))}
        </div>

        <label className="fld">
          Headline
          <textarea
            className="inp"
            id="exhead"
            rows={2}
            maxLength={80}
            value={headValue}
            onChange={(e) => setCustomHead(e.target.value)}
          />
        </label>

        <div className="fld">
          Size
          <div className="seg wrap" role="group" aria-label="Size">
            {(Object.keys(SIZES) as PosterSize[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={size === id}
                onClick={() => {
                  setSize(id)
                  Sound.play('tap')
                }}
              >
                {SIZES[id].label}
              </button>
            ))}
          </div>
        </div>

        <div className="fld">
          Theme
          <div className="sw" role="group" aria-label="Theme">
            {THEME_NAMES.map((t) => {
              const p = palette(t)
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={posterTheme === t}
                  aria-label={t}
                  style={{ background: `linear-gradient(135deg,${p.bg} 50%,${p.accent} 50%)` }}
                  onClick={() => {
                    setPickedTheme(t)
                    Sound.play('tap')
                  }}
                />
              )
            })}
          </div>
        </div>

        <div className="fld checks">
          <label>
            <input
              type="checkbox"
              id="exstats"
              checked={showStats}
              onChange={(e) => setShowStats(e.target.checked)}
            />{' '}
            Numbers
          </label>
          <label>
            <input
              type="checkbox"
              id="excredit"
              checked={showCredit}
              onChange={(e) => setShowCredit(e.target.checked)}
            />{' '}
            made with noxyn
          </label>
          <label>
            <input
              type="checkbox"
              id="exname"
              checked={showName}
              onChange={(e) => setShowName(e.target.checked)}
            />{' '}
            My name
          </label>
          {showName && (
            <input
              className="inp"
              id="exwho"
              aria-label="Name on the poster"
              placeholder="Name on the poster"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </div>

        <div className="fld">
          Format
          <div className="seg" role="group" aria-label="Format">
            {(['png', 'pdf'] as PosterFormat[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={fmt === id}
                onClick={() => {
                  setFmt(id)
                  Sound.play('tap')
                }}
              >
                {id.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="acts">
          <FoldButton label={`Save ${fmt.toUpperCase()}`} run={handleSave} />
          <button type="button" className="btn sec" id="excopy" onClick={handleCopy}>
            {copyLabel}
          </button>
        </div>
      </section>

      <section className="stage">
        <canvas ref={cvRef} role="img" aria-label="Poster preview" />
      </section>
    </div>
  )
}
