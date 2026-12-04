import { STICKER_ART } from '../lib/shared'

/** A note's sticker drawn as 3D artwork; falls back to the emoji itself. */
export function Sticker({ s, className, decorative }: { s: string; className?: string; decorative?: boolean }) {
  const art = STICKER_ART[s]
  if (!art) return <span className={className}>{s}</span>
  return (
    <img
      className={className}
      src={`/stickers/${art.file}.webp`}
      alt={decorative ? '' : art.name}
      width={256}
      height={256}
      decoding="async"
      draggable={false}
    />
  )
}
