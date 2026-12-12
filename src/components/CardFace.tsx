import { useEffect, type CSSProperties } from 'react'
import { FUJI, etoOf, faceOf, greetFit, warekiOf } from '../lib/shared'
import { Sticker } from './Sticker'

/** The brush face the greetings are written in: its stylesheet comes with the first card, then only the glyphs drawn. */
let brush: Promise<unknown> | null = null
const loadBrush = () => (brush ??= import('@fontsource/yuji-boku/400.css').catch(() => {}))

/**
 * 絵柄面: the picture side of a 年賀状. The letter's stamp drawn large, the greeting, paper colour and layout the writer chose,
 * the year as cards date it (令和九年) with its 干支 as a red seal, and who it is from. Sizes follow the card's own width
 * (container units), so the same card works as a thumbnail and full size.
 */
export function CardFace({ sticker, greet, tone, design, from, year, className }: {
  sticker: string; greet?: string | null; tone?: string | null; design?: string | null; from?: string; year: number; className?: string
}) {
  useEffect(() => void loadBrush(), [])
  const f = faceOf({ sticker, greet, tone, design })
  const d = f.design.id
  const hny = f.greet.id === 'hny'
  const { vertical, lines, size } = greetFit(f.greet, f.design)
  const style = {
    '--cf-bg': f.tone.bg, '--cf-fg': f.tone.fg, '--cf-ac': f.tone.accent, '--cf-sun': f.tone.sun, '--gs': `${size}cqw`,
  } as CSSProperties
  return (
    <div className={`cf${className ? ` ${className}` : ''}`} data-design={d} data-greet={f.greet.id} data-tone={f.tone.id} style={style}>
      <div className="cf-in">
        {d === 'fuji' && <FujiScene dark={f.tone.id === 'ai'} />}
        {d === 'maru' ? (
          <div className="cf-window"><Sticker s={sticker} className="cf-art" decorative /></div>
        ) : (
          <Sticker s={sticker} className="cf-art" decorative />
        )}
        <p className={`cf-greet${vertical ? ' v' : ''}`}>
          {hny && d === 'std' ? <>HAPPY<br />NEW YEAR<br />{year}</> : lines.map((l) => <span key={l}>{l}</span>)}
        </p>
        <div className="cf-foot">
          {!(hny && d === 'std') && (
            <span className="cf-date">
              {hny ? `${year}` : `${warekiOf(year)} 元旦`}
              <i className="cf-seal" aria-label={`${etoOf(year)}年`}>{etoOf(year)}</i>
            </span>
          )}
          {from && <b>{from}より</b>}
        </div>
      </div>
    </div>
  )
}

/** 初日の出: the first sunrise over Fuji, behind the stamp. */
function FujiScene({ dark }: { dark: boolean }) {
  return (
    <svg className="cf-scene" viewBox="0 0 100 148" preserveAspectRatio="none" aria-hidden="true">
      <circle cx="50" cy="70" r="22" fill="var(--cf-sun)" />
      <path d={FUJI.mountain} fill={FUJI.body(dark)} />
      <path d={FUJI.snow} fill="#fffaf0" />
      <path d={FUJI.mist} fill="#fffaf0" opacity="0.7" />
      <rect x="0" y="124" width="100" height="24" fill="#fffaf0" />
    </svg>
  )
}
