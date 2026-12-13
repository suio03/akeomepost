// 年賀状テンプレート: the picture side of a 年賀状 as a whole hagaki (100 × 148 mm) at 1000 × 1480 px, about 254 dpi:
// enough to print at home or send by LINE. Drawn by the album's face(), so it looks like the cards in a post.
import { face } from './albumPic'
import { brushFonts, f, loadImage } from './sharePic'
import { GREETS, STICKER_ART, etoOf, warekiOf } from './shared'

export const HAGAKI_W = 1000
export const HAGAKI_H = Math.round(HAGAKI_W * 1.48)

export type TemplateChoice = { sticker: string; greet: string; tone: string; design: string }

export async function makeTemplatePic(c: TemplateChoice, year: number): Promise<Blob> {
  const text = `${GREETS.map((g) => g.text).join('')}${warekiOf(year)}元旦${etoOf(year)}HAPPYNEWYEAR0123456789`
  const art = STICKER_ART[c.sticker]
  const [stamp] = await Promise.all([
    // 640 px stamps (public/stickers/hd): the 320 px ones the cards use would blur at this size.
    art ? loadImage(`/stickers/hd/${art.file}.webp`).then((img) => img ?? loadImage(`/stickers/${art.file}.webp`)) : null,
    document.fonts?.load(f(900, 40), text).catch(() => {}),
    document.fonts?.load(f(700, 40), text).catch(() => {}),
    brushFonts(text),
  ])
  const canvas = document.createElement('canvas')
  canvas.width = HAGAKI_W
  canvas.height = HAGAKI_H
  const ctx = canvas.getContext('2d')!
  face(ctx, c, stamp, year, 0, 0, HAGAKI_W, true)
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'))
  canvas.width = canvas.height = 0
  return blob
}
