// 年賀状アルバム as pictures to keep on the phone: 1080 px wide, in the post's own look. The first page opens with a
// cover (the name, how many came, ことしの一字, the 絵馬), then every opened letter on a paper card, in the order they came.
// Phones refuse very large canvases (iOS: about 16.7 million pixels), so a long album is cut into several pages.
import { GREETS, STICKER_ART, etoOf, faceOf } from './shared'
import { LOOKS, type Look, backdrop, brand, f, fit, loadImage, rr, shadowText } from './sharePic'

export type AlbumLetter = { from: string; sticker: string; greet?: string | null; tone?: string | null; body: string; image: string | null }
export type AlbumInput = {
  name: string; theme: string; season: number
  letters: AlbumLetter[]
  kanji: { k: string; n: number }[]
  wish: string | null; cheers: number
}

const W = 1080
const PAGE_MAX = 9000
const CARD_X = 50
const CARD_W = W - CARD_X * 2
const PAD = 52
const TEXT_W = CARD_W - PAD * 2
const BODY = 40
const LINE = 68
const GAP = 34
const PIC_MAX_H = 1100
const FOOT = 150
const FACE_W = 280
const FACE_H = Math.round(FACE_W * 1.48)
const MINCHO = `'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif JP', serif`

/** Never at the start of a line. */
const NO_HEAD = '、。，．！？!?）)」』】〕々ー…ゝゞっゃゅょぁぃぅぇぉッャュョ'

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const ch of Array.from(para)) {
      if (line && ctx.measureText(line + ch).width > max && !NO_HEAD.includes(ch)) {
        out.push(line)
        line = ch
      } else line += ch
    }
    out.push(line)
  }
  return out
}

type Item = { h: number; draw: (ctx: CanvasRenderingContext2D, y: number) => void; close?: () => void }

function paper(ctx: CanvasRenderingContext2D, y: number, h: number) {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = 26
  ctx.shadowOffsetY = 12
  ctx.fillStyle = '#cdbb98'
  rr(ctx, CARD_X, y + 8, CARD_W, h, 30)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#fffdf8'
  rr(ctx, CARD_X, y, CARD_W, h, 30)
  ctx.fill()
}

function cover(m: CanvasRenderingContext2D, L: Look, p: AlbumInput): Item {
  const kanji = p.kanji.slice(0, 5)
  m.font = f(700, 40)
  const wish = p.wish ? wrap(m, p.wish, W - 300) : []
  const kanjiH = kanji.length ? 290 : 0
  const wishH = wish.length ? 130 + wish.length * 58 : 0
  const h = 520 + kanjiH + wishH
  return {
    h,
    draw(ctx, y) {
      ctx.textAlign = 'center'
      ctx.fillStyle = L.accent
      ctx.font = f(700, 38)
      ctx.letterSpacing = '8px'
      ctx.fillText(`${p.season} 謹賀新年・${etoOf(p.season)}年`, W / 2, y + 130)
      ctx.letterSpacing = '0px'
      fit(ctx, p.name, W - 140, 88)
      shadowText(ctx, p.name, W / 2, y + 250)
      ctx.font = f(900, 60)
      shadowText(ctx, `${p.letters.length}通の年賀状`, W / 2, y + 350, L.accent)
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.font = f(700, 32)
      ctx.fillText('年賀状アルバム', W / 2, y + 420)
      let top = y + 500
      if (kanji.length) {
        ctx.fillStyle = '#ffffff'
        ctx.font = f(900, 36)
        ctx.fillText(`友だちがえらんだ、${p.season - 1}年の一字`, W / 2, top + 20)
        const s = 136
        const gap = 26
        let x = W / 2 - (kanji.length * s + (kanji.length - 1) * gap) / 2
        for (const it of kanji) {
          ctx.fillStyle = '#8a2b12'
          rr(ctx, x, top + 62, s, s, 26)
          ctx.fill()
          ctx.fillStyle = '#dd5530'
          rr(ctx, x, top + 54, s, s, 26)
          ctx.fill()
          ctx.fillStyle = '#ffffff'
          ctx.font = f(900, 88)
          ctx.textBaseline = 'middle'
          ctx.fillText(it.k, x + s / 2, top + 54 + s / 2 + 4)
          ctx.textBaseline = 'alphabetic'
          ctx.fillStyle = 'rgba(255,255,255,0.9)'
          ctx.font = f(700, 30)
          ctx.fillText(`${it.n}人`, x + s / 2, top + 54 + s + 48)
          x += s + gap
        }
        top += kanjiH
      }
      if (wish.length) {
        const bh = wishH - 30
        ctx.fillStyle = 'rgba(0,0,0,0.26)'
        rr(ctx, 100, top, W - 200, bh, 26)
        ctx.fill()
        ctx.fillStyle = L.accent
        ctx.font = f(900, 30)
        ctx.fillText(p.cheers > 0 ? `${p.season}年の絵馬 ・ 応援 ${p.cheers}` : `${p.season}年の絵馬`, W / 2, top + 58)
        ctx.fillStyle = '#ffffff'
        ctx.font = f(700, 40)
        wish.forEach((line, i) => ctx.fillText(line, W / 2, top + 122 + i * 58))
      }
    },
  }
}

/** 絵柄面, as components/CardFace draws it (without the name, which stands beside it). `u` is a hundredth of its width. */
function face(ctx: CanvasRenderingContext2D, l: AlbumLetter, stamp: HTMLImageElement | null, year: number, x: number, y: number) {
  const { greet, tone } = faceOf(l)
  const u = FACE_W / 100
  const pad = 7 * u
  ctx.save()
  ctx.fillStyle = tone.bg
  rr(ctx, x, y, FACE_W, FACE_H, 3.4 * u)
  ctx.fill()
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'
  ctx.lineWidth = 2
  ctx.stroke()
  const hny = greet.id === 'hny'
  let artX = x + pad
  let artW = FACE_W - pad * 2
  let artTop = y + pad
  const artBottom = y + FACE_H - pad - (hny ? 0 : 8 * u)
  ctx.fillStyle = tone.accent
  if (hny) {
    const s = 13.4 * u
    ctx.font = f(900, s)
    ctx.textAlign = 'left'
    ;['HAPPY', 'NEW YEAR', String(year)].forEach((t, i) => ctx.fillText(t, x + pad, y + pad + s * 0.86 + i * s * 1.04))
    artTop += s * 3.3
  } else {
    const s = (greet.id === 'kinga' ? 21 : greet.id === 'yoroshiku' ? 14.5 : 11.3) * u
    const step = greet.id === 'kinga' ? s * 1.06 : s
    ctx.font = greet.id === 'kinga' ? `800 ${s}px ${MINCHO}` : f(900, s)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    Array.from(greet.text).forEach((ch, i) => ctx.fillText(ch, x + FACE_W - pad - s / 2, y + pad + s / 2 + i * step))
    ctx.textBaseline = 'alphabetic'
    artW -= s + 2 * u
    ctx.fillStyle = tone.fg
    ctx.textAlign = 'left'
    ctx.font = f(700, 4.2 * u)
    ctx.letterSpacing = `${0.42 * u}px`
    ctx.fillText(greet.id === 'kinga' ? `${year}年 元旦` : `HAPPY NEW YEAR ${year}`, x + pad, y + FACE_H - pad)
    ctx.letterSpacing = '0px'
  }
  const s = Math.min(artW, 62 * u, artBottom - artTop)
  artX += (artW - s) / 2
  const artY = artTop + (artBottom - artTop - s) / 2
  if (stamp) {
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = 3 * u
    ctx.shadowOffsetY = 3 * u
    ctx.drawImage(stamp, artX, artY, s, s)
  } else {
    ctx.font = f(700, s * 0.8)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(l.sticker, artX + s / 2, artY + s / 2)
  }
  ctx.restore()
}

function letterCard(m: CanvasRenderingContext2D, l: AlbumLetter, stamp: HTMLImageElement | null, pic: ImageBitmap | null, year: number): Item {
  m.font = f(500, BODY)
  const lines = l.body ? wrap(m, l.body, TEXT_W) : []
  let pw = 0
  let ph = 0
  if (pic) {
    const s = Math.min(TEXT_W / pic.width, PIC_MAX_H / pic.height)
    pw = Math.round(pic.width * s)
    ph = Math.round(pic.height * s)
  }
  const head = FACE_H + PAD + 34
  const h = head + (pic ? ph + 36 : 0) + lines.length * LINE + PAD - 14
  return {
    h,
    close: () => pic?.close(),
    draw(ctx, y) {
      paper(ctx, y, h)
      const x = CARD_X + PAD
      face(ctx, l, stamp, year, x, y + PAD)
      const nx = x + FACE_W + 44
      ctx.textAlign = 'left'
      ctx.fillStyle = '#1f2433'
      const max = TEXT_W - FACE_W - 44 - 86
      const size = fit(ctx, l.from, max, 52)
      ctx.font = f(900, size)
      const ny = y + PAD + FACE_H / 2 + 16
      ctx.fillText(l.from, nx, ny)
      const nw = ctx.measureText(l.from).width
      ctx.font = f(700, 30)
      ctx.fillStyle = '#595e6e'
      ctx.fillText('より', nx + nw + 12, ny)
      ctx.strokeStyle = '#e3dacb'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x, y + head - 2)
      ctx.lineTo(x + TEXT_W, y + head - 2)
      ctx.stroke()
      let ty = y + head + 34
      if (pic) {
        ctx.save()
        rr(ctx, x + (TEXT_W - pw) / 2, ty, pw, ph, 16)
        ctx.clip()
        ctx.drawImage(pic, x + (TEXT_W - pw) / 2, ty, pw, ph)
        ctx.restore()
        ty += ph + 36
      }
      ctx.fillStyle = '#1f2433'
      ctx.font = f(500, BODY)
      lines.forEach((line, i) => ctx.fillText(line, x, ty + 26 + i * LINE))
    },
  }
}

/** One picture per page. `picture` fetches a letter's image, null when it has none or can't be read. */
export async function makeAlbumPics(
  p: AlbumInput, picture: (l: AlbumLetter) => Promise<Blob | null>, onPage?: (done: number) => void,
): Promise<Blob[]> {
  const L = LOOKS[p.theme] ?? LOOKS.frost
  // Fontsource splits the Japanese font into many subsets: ask for the exact characters drawn so each subset is in before drawing.
  const text = `${p.name}${p.wish ?? ''}${p.kanji.map((x) => x.k).join('')}${p.letters.map((l) => l.from + l.body).join('')}謹賀新年通の年賀状アルバム友だちがえらんだ一字人絵馬応援よりあけおめポストakeomepost.com・/${GREETS.map((g) => g.text).join('')}元旦${etoOf(p.season)}0123456789`
  await Promise.all([document.fonts?.load(f(900, 40), text), document.fonts?.load(f(700, 40), text), document.fonts?.load(f(500, 40), text)]).catch(() => {})
  const measure = document.createElement('canvas').getContext('2d')!
  const stamps = new Map<string, HTMLImageElement | null>()
  const [logo] = await Promise.all([
    loadImage('/favicon.svg'),
    ...[...new Set(p.letters.map((l) => l.sticker))].map(async (s) => stamps.set(s, STICKER_ART[s] ? await loadImage(`/stickers/${STICKER_ART[s].file}.webp`) : null)),
  ])

  const pages: Blob[] = []
  let items: Item[] = [cover(measure, L, p)]
  let used = items[0].h

  async function flush(last: boolean) {
    const n = pages.length + 1
    const top = n === 1 ? 0 : 130
    const H = top + used + (items.length - 1) * GAP + FOOT + 40
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')!
    backdrop(ctx, L, W, H)
    if (n > 1) {
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(255,255,255,0.85)'
      ctx.font = f(700, 32)
      ctx.fillText(`${p.name.length > 18 ? `${p.season}年の年賀状` : p.name} ・ ${n}`, W / 2, 84)
    }
    let y = top
    for (const it of items) {
      it.draw(ctx, y)
      it.close?.()
      y += it.h + GAP
    }
    ctx.textAlign = 'center'
    brand(ctx, logo, W / 2, H - 70, 34)
    if (last) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)'
      ctx.font = f(700, 26)
      ctx.fillText('akeomepost.com', W / 2, H - 26)
    }
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/jpeg', 0.92))
    canvas.width = canvas.height = 0
    pages.push(blob)
    onPage?.(pages.length)
    items = []
    used = 0
  }

  for (const l of p.letters) {
    let pic: ImageBitmap | null = null
    if (l.image) {
      const blob = await picture(l).catch(() => null)
      if (blob) pic = await createImageBitmap(blob).catch(() => null)
    }
    const card = letterCard(measure, l, stamps.get(l.sticker) ?? null, pic, p.season)
    if (items.length && used + items.length * GAP + card.h > PAGE_MAX) await flush(false)
    items.push(card)
    used += card.h
  }
  await flush(true)
  return pages
}
