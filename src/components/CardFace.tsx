import type { CSSProperties } from 'react'
import { faceOf } from '../lib/shared'
import { Sticker } from './Sticker'

/**
 * 絵柄面: the picture side of a 年賀状. The letter's stamp drawn large, the greeting and the paper colour the writer chose,
 * and who it is from. Sizes follow the card's own width (container units), so the same card works as a thumbnail and full size.
 */
export function CardFace({ sticker, greet, tone, from, year, className }: {
  sticker: string; greet?: string | null; tone?: string | null; from?: string; year: number; className?: string
}) {
  const f = faceOf({ sticker, greet, tone })
  const hny = f.greet.id === 'hny'
  const style = { '--cf-bg': f.tone.bg, '--cf-fg': f.tone.fg, '--cf-ac': f.tone.accent } as CSSProperties
  return (
    <div className={`cf${className ? ` ${className}` : ''}`} data-greet={f.greet.id} style={style}>
      <div className="cf-in">
        <p className="cf-greet">{hny ? <>HAPPY<br />NEW YEAR<br />{year}</> : f.greet.text}</p>
        <Sticker s={sticker} className="cf-art" decorative />
        <p className="cf-foot">
          {!hny && <span>{f.greet.id === 'kinga' ? `${year}年 元旦` : `HAPPY NEW YEAR ${year}`}</span>}
          {from && <b>{from}より</b>}
        </p>
      </div>
    </div>
  )
}
