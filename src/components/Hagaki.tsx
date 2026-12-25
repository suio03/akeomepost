import { foilOf } from '../lib/shared'
import { Sticker } from './Sticker'

/** The face of a 年賀はがき: postal-code boxes, the sender's sticker as the stamp, the name written top to bottom, and the 年賀 mark. */
export function Hagaki({ from, sticker }: { from: string; sticker?: string }) {
  return (
    <span className="hg">
      <span className="hg-zip">
        <i /><i /><i /><i /><i /><i /><i />
      </span>
      <span className="hg-stamp" data-foil={foilOf(sticker) ?? undefined}>{sticker && <Sticker s={sticker} decorative />}</span>
      <span className="hg-from">{from}</span>
      <span className="hg-nenga">年賀</span>
    </span>
  )
}
