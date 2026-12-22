import { useId } from 'react'

/**
 * The logo: the dojo man from the belt scene (design/viz belt, "the one pushing it"), filled in as a solid figure so
 * he still reads at 16 to 24 px. Body in the text colour, headband in the accent. public/favicon.svg draws the same.
 */
export const LOGO_VIEWBOX = '160 22 152 134'

const LIMBS: [string, number][] = [
  ['M262 74Q276 88 293 100', 15],
  ['M222 112L200 130 178 143', 20],
  ['M222 112L246 126 236 143', 20],
  ['M222 108L254 72', 31],
  ['M256 74Q272 80 290 84', 15],
]

export function Logo({ size = 24 }: { size?: number }) {
  const belt = useId()
  return (
    <svg className="logo-mark" viewBox={LOGO_VIEWBOX} width={size} height={size} aria-hidden="true">
      <mask id={belt}>
        <rect x="150" y="10" width="170" height="160" fill="#fff" />
        <path d="M207 99l27 18" stroke="#000" strokeWidth="8" />
      </mask>
      <g stroke="var(--text)" fill="var(--text)" strokeLinecap="round" strokeLinejoin="round">
        <g mask={`url(#${belt})`} fill="none">
          {LIMBS.map(([d, w]) => (
            <path key={d} d={d} strokeWidth={w} />
          ))}
        </g>
        <path d="M212 104l-20 3M212 106l-15 13" fill="none" strokeWidth="5" />
        <circle cx="273" cy="49" r="16" strokeWidth="2.5" />
        <circle cx="262" cy="30" r="5.5" stroke="none" />
        <circle cx="293" cy="92" r="5" strokeWidth="2.5" />
        <path d="M172 148.5h18M230 148.5h18" fill="none" strokeWidth="9" />
      </g>
      <g stroke="var(--accent)" fill="none" strokeLinecap="round">
        <path d="M257 45l31 1" strokeWidth="5" strokeLinecap="butt" />
        <path d="M258 45q-12-6-22 1M258 47q-10 2-16 10" strokeWidth="3.5" />
      </g>
    </svg>
  )
}
