// 年賀状アルバム as pictures to keep on the phone: 1080 px wide, in the post's own look. The first page opens with a
// cover (the name, how many came, ことしの一字, the 絵馬), then every opened letter on a paper card, in the order they came.
// Phones refuse very large canvases (iOS: about 16.7 million pixels), so a long album is cut into several pages.
import { FUJI, GREETS, STICKER_ART, etoOf, faceOf, greetFit, warekiOf } from './shared'
import { LOOKS, type Look, backdrop, brand, brushFont, brushFonts, f, fit, loadImage, rakkan, rr, shadowText, vertical } from './sharePic'

export type AlbumLetter = { from: string; sticker: string; greet?: string | null; tone?: string | null; design?: string | null; body: string; image: string | null }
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
/** The stamp drawn `s` wide at (x, y), with a soft shadow; its character when it has no picture. */
function art(ctx: CanvasRenderingContext2D, l: Pick<AlbumLetter, 'sticker'>, stamp: HTMLImageElement | null, x: number, y: number, s: number, u: number) {
  ctx.save()
  if (stamp) {
    ctx.shadowColor = 'rgba(0,0,0,0.25)'
    ctx.shadowBlur = 3 * u
    ctx.shadowOffsetY = 3 * u
    ctx.drawImage(stamp, x, y, s, s)
  } else {
    ctx.font = f(700, s * 0.8)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(l.sticker, x + s / 2, y + s / 2)
  }
  ctx.restore()
}

/**
 * The picture side as CardFace draws it (src/components/CardFace.tsx and the .cf rules in styles.css), in canvas: the
 * same four layouts, greeting sizes from greetFit, the date as 令和 with the 干支 seal. Measures are in card widths (u); `FW` is the width drawn (the album: 280; the template page: a whole hagaki).
 */
export function face(ctx: CanvasRenderingContext2D, l: Pick<AlbumLetter, 'sticker' | 'greet' | 'tone' | 'design'>, stamp: HTMLImageElement | null, year: number, x: number, y: number, FW = FACE_W, bare = false) {
  const FH = Math.round(FW * 1.48)
  const { greet, tone, design } = faceOf(l)
  const d = design.id
  const u = FW / 100
  const pad = 7 * u
  const hny = greet.id === 'hny'
  const g = greetFit(greet, design)
  const gs = g.size * u
  const greetFont = hny ? f(900, gs) : brushFont(gs)
  ctx.save()
  // `bare`: the whole picture is the card (a template to print), so square corners and no edge.
  rr(ctx, x, y, FW, FH, bare ? 0 : 3.4 * u)
  ctx.fillStyle = tone.bg
  ctx.fill()
  if (!bare) {
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'
    ctx.lineWidth = 2
    ctx.stroke()
  }
  ctx.clip()

  /** Columns from the right edge `right`, starting at `top`; returns the width they take. */
  const columns = (right: number, top: number) => {
    ctx.font = greetFont
    ctx.fillStyle = tone.accent
    g.lines.forEach((line, i) => vertical(ctx, line, right - gs * 0.57 - i * gs * 1.14, top + (i ? gs * 0.8 : 0), gs, 1))
    return g.lines.length * gs * 1.14
  }
  /** Rows centred on the card from `top`; returns the bottom. */
  const rows = (top: number, align: 'center' | 'left' = 'center', left = x + pad) => {
    ctx.font = greetFont
    ctx.fillStyle = tone.accent
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    g.lines.forEach((line, i) => ctx.fillText(line, align === 'center' ? x + FW / 2 : left, top + gs * 0.58 + i * gs * 1.16))
    ctx.textBaseline = 'alphabetic'
    return top + g.lines.length * gs * 1.16
  }
  /** 令和九年 元旦 and the seal on one line, its baseline at `base`. */
  const dateLine = (left: number, base: number, color: string, align: 'left' | 'center' = 'left') => {
    const label = hny ? String(year) : `${warekiOf(year)} 元旦`
    ctx.font = f(700, 4.2 * u)
    ctx.letterSpacing = `${0.42 * u}px`
    const seal = 6.6 * u
    const w = ctx.measureText(label).width + 1.6 * u + seal
    const sx = align === 'center' ? left - w / 2 : left
    ctx.fillStyle = color
    ctx.textAlign = 'left'
    ctx.fillText(label, sx, base)
    ctx.letterSpacing = '0px'
    rakkan(ctx, etoOf(year), sx + w - seal, base - seal * 0.82, seal)
  }

  if (d === 'fude') {
    art(ctx, l, stamp, x + 5 * u, y + 8 * u, 32 * u, u)
    if (hny) rows(y + FH - 26 * u - g.lines.length * gs * 1.16, 'left', x + 8 * u)
    else columns(x + FW - 8 * u, y + 10 * u)
    if (hny) dateLine(x + 8 * u, y + FH - 7 * u, tone.fg)
    else {
      // The date written down the side, its seal beneath.
      const ds = 5.4 * u
      const label = `${warekiOf(year)} 元旦`
      const seal = 6.6 * u
      const top = y + FH - 7 * u - seal - 2.4 * u - [...label].length * ds
      ctx.font = brushFont(ds)
      ctx.fillStyle = tone.fg
      const end = vertical(ctx, label, x + 8 * u + seal / 2, top, ds, 1)
      rakkan(ctx, etoOf(year), x + 8 * u, end - ds / 2 + 2.4 * u, seal)
    }
  } else if (d === 'maru') {
    // 青海波: rings of waves on the paper colour.
    ctx.strokeStyle = tone.accent
    ctx.globalAlpha = 0.2
    ctx.lineWidth = 0.6 * u
    for (let row = 0; row * 3.5 * u < FH + 7 * u; row++) {
      for (let col = -1; col * 14 * u < FW + 14 * u; col++) {
        const cx = x + col * 14 * u + 7 * u + (row % 2 ? 7 * u : 0)
        const cy = y + (row + 1) * 3.5 * u + (row % 2 ? 0 : 3.5 * u) - 3.5 * u
        for (const r of [2.1, 4.5, 6.9]) {
          ctx.beginPath()
          ctx.arc(cx, cy, r * u, Math.PI, 0)
          ctx.stroke()
        }
      }
    }
    ctx.globalAlpha = 1
    const r = 35 * u
    const cx = x + FW / 2
    const cy = y + 9 * u + r
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.18)'
    ctx.shadowBlur = 4 * u
    ctx.shadowOffsetY = 1.6 * u
    ctx.fillStyle = tone.bg
    ctx.beginPath()
    ctx.arc(cx, cy, r + 2.4 * u, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = tone.accent
    ctx.beginPath()
    ctx.arc(cx, cy, r + 1.2 * u, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = tone.id === 'washi' ? '#ffffff' : '#fffaf0'
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    const s = r * 2 * 0.76
    art(ctx, l, stamp, cx - s / 2, cy - s / 2, s, u)
    // The greeting on a band of plain paper, so the waves don't run through it.
    const top = cy + r + 7 * u
    ctx.font = greetFont
    const bw = Math.max(...g.lines.map((t) => ctx.measureText(t).width)) + 6 * u
    ctx.fillStyle = tone.bg
    rr(ctx, cx - bw / 2, top, bw, g.lines.length * gs * 1.16 + 2 * u, 2 * u)
    ctx.fill()
    rows(top + u)
    dateLine(cx, y + FH - 7 * u, tone.fg, 'center')
  } else if (d === 'fuji') {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(u, u)
    ctx.fillStyle = tone.sun
    ctx.beginPath()
    ctx.arc(50, 70, 22, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = FUJI.body(tone.id === 'ai')
    ctx.fill(new Path2D(FUJI.mountain))
    ctx.fillStyle = '#fffaf0'
    ctx.fill(new Path2D(FUJI.snow))
    ctx.globalAlpha = 0.7
    ctx.fill(new Path2D(FUJI.mist))
    ctx.globalAlpha = 1
    ctx.fillRect(0, 124, 100, 24)
    ctx.restore()
    rows(y + 8 * u)
    art(ctx, l, stamp, x + 55 * u, y + FH - 53 * u, 40 * u, u)
    dateLine(x + 7 * u, y + FH - 6 * u, '#1f2433')
  } else if (hny) {
    // いつもの, HAPPY NEW YEAR: across the top, the stamp beneath, no date line.
    const s = 13.4 * u
    ctx.font = f(900, s)
    ctx.fillStyle = tone.accent
    ctx.textAlign = 'left'
    ;['HAPPY', 'NEW YEAR', String(year)].forEach((t, i) => ctx.fillText(t, x + pad, y + pad + s * 0.86 + i * s * 1.04))
    const top = y + pad + s * 3.3
    const bottom = y + FH - pad
    const a = Math.min(FW - pad * 2, 62 * u, bottom - top)
    art(ctx, l, stamp, x + (FW - a) / 2, top + (bottom - top - a) / 2, a, u)
  } else {
    // いつもの: the greeting down the right, the stamp in the space left of it, the date at the foot.
    const used = columns(x + FW - pad, y + pad)
    const w = FW - pad * 2 - used - 2 * u
    const top = y + pad
    const bottom = y + FH - pad - 9 * u
    const a = Math.min(w, 62 * u, bottom - top)
    art(ctx, l, stamp, x + pad + (w - a) / 2, top + (bottom - top - a) / 2, a, u)
    dateLine(x + pad, y + FH - pad, tone.fg)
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
  const text = `${p.name}${p.wish ?? ''}${p.kanji.map((x) => x.k).join('')}${p.letters.map((l) => l.from + l.body).join('')}謹賀新年通の年賀状アルバム友だちがえらんだ一字人絵馬応援よりあけおめポストakeomepost.com・/${GREETS.map((g) => g.text).join('')}元旦${warekiOf(p.season)}${etoOf(p.season)}0123456789`
  await Promise.all([document.fonts?.load(f(900, 40), text), document.fonts?.load(f(700, 40), text), document.fonts?.load(f(500, 40), text), brushFonts(`${GREETS.map((g) => g.text).join('')}${warekiOf(p.season)}元旦${etoOf(p.season)}`)]).catch(() => {})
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
