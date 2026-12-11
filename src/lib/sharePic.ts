// Share pictures, drawn in the browser on a canvas in the post's own look.
//   invite: 1080×1920 for Instagram / TikTok stories. Links in those can't always be tapped, so the post code is printed on it
//           and friends type it at akeomepost.com/code. Sealed cards show only their stamp, never a name or a word of the letter.
//   result: after New Year's Day, "N通の年賀状が届きました" with the stamps that came: 1080×1920 for stories, 1080×1080 for X and LINE.
import { STICKER_ART, etoOf, formatCode, isUnlocked, matsuEnd } from './shared'

export type Look = { bg: [string, string]; frame: [string, string]; edge: string; rec: string; rim: string; accent: string }
export const LOOKS: Record<string, Look> = {
  frost: { bg: ['#121c37', '#2b4272'], frame: ['#33508a', '#1c2b52'], edge: '#0c1430', rec: '#0d1530', rim: '#ebb84a', accent: '#f6d98a' },
  candy: { bg: ['#5a1012', '#9c2a22'], frame: ['#d6513a', '#9c2617'], edge: '#5e140b', rec: '#4a0d07', rim: '#ebb84a', accent: '#f6d98a' },
  pine: { bg: ['#11261f', '#24493c'], frame: ['#2c3a35', '#151c19'], edge: '#070b09', rec: '#0b120f', rim: '#ebb84a', accent: '#f6d98a' },
  cocoa: { bg: ['#2e2018', '#5a4030'], frame: ['#ecd3a6', '#c9a06a'], edge: '#8a6236', rec: '#6b4a2e', rim: '#a8743c', accent: '#f2cf91' },
  ume: { bg: ['#4a1430', '#8a2f55'], frame: ['#e88aa8', '#b8446c'], edge: '#6e1f3d', rec: '#4f1530', rim: '#f6d98a', accent: '#ffdce6' },
  kin: { bg: ['#2b1e06', '#6b4e12'], frame: ['#f3d67c', '#c99a2e'], edge: '#7d5a12', rec: '#5a400c', rim: '#fff0b8', accent: '#ffe9a8' },
  fuji: { bg: ['#2b2456', '#a63a2a'], frame: ['#c84a34', '#7d2233'], edge: '#3f0f1c', rec: '#3a0e18', rim: '#ebb84a', accent: '#ffd9a0' },
}
const CARD = [['#fffefa', '#f3ead9'], ['#fffaf6', '#f6e3d8'], ['#fdfcf6', '#ebe7d8']]
export const FONT = `'Zen Maru Gothic', 'Hiragino Maru Gothic ProN', 'Hiragino Sans', sans-serif`
export const f = (w: number, s: number) => `${w} ${s}px ${FONT}`

export type PicKind = 'invite' | 'result-story' | 'result-square'
export type PicInput = { id: string; name: string; theme: string; season: number; stickers: string[]; daysLeft?: number }

export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** Shrinks the font until the text fits the width. */
export function fit(ctx: CanvasRenderingContext2D, text: string, max: number, start: number, weight = 900) {
  let s = start
  ctx.font = f(weight, s)
  while (ctx.measureText(text).width > max && s > 28) ctx.font = f(weight, (s -= 4))
  return s
}

export function backdrop(ctx: CanvasRenderingContext2D, L: Look, W: number, H: number) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, L.bg[0])
  g.addColorStop(1, L.bg[1])
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // The rising sun glowing up from the bottom edge.
  const sun = ctx.createRadialGradient(W / 2, H + 80, 40, W / 2, H + 80, W * 0.75)
  sun.addColorStop(0, 'rgba(255,197,143,0.75)')
  sun.addColorStop(0.35, 'rgba(245,130,80,0.45)')
  sun.addColorStop(1, 'rgba(245,130,80,0)')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, W, H)
  // Stars, fixed positions so every picture of a post looks the same.
  for (let i = 0; i < 46; i++) {
    const x = (i * 467 + 91) % W
    const y = ((i * 997 + 37) % (H * 0.55)) + 10
    ctx.fillStyle = i % 4 === 0 ? 'rgba(246,217,138,0.8)' : `rgba(255,246,220,${0.25 + (i % 5) * 0.12})`
    ctx.beginPath()
    ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2)
    ctx.fill()
  }
}

/** The lacquered box with a gold rim and a thick bottom edge. */
function box(ctx: CanvasRenderingContext2D, L: Look, x: number, y: number, w: number, h: number) {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = 60
  ctx.shadowOffsetY = 30
  ctx.fillStyle = L.edge
  rr(ctx, x, y + 18, w, h, 36)
  ctx.fill()
  ctx.restore()
  const g = ctx.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, L.frame[0])
  g.addColorStop(1, L.frame[1])
  ctx.fillStyle = g
  rr(ctx, x, y, w, h, 36)
  ctx.fill()
  ctx.strokeStyle = L.rim
  ctx.lineWidth = 7
  rr(ctx, x + 6, y + 6, w - 12, h - 12, 31)
  ctx.stroke()
}

function plaque(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, size = 40) {
  ctx.font = f(900, size)
  const w = ctx.measureText(text).width + size * 1.4
  const h = size * 1.75
  ctx.fillStyle = '#9c7220'
  rr(ctx, cx - w / 2, y + 6, w, h, 16)
  ctx.fill()
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, '#ffe39a')
  g.addColorStop(1, '#e2ab3f')
  ctx.fillStyle = g
  rr(ctx, cx - w / 2, y, w, h, 16)
  ctx.fill()
  ctx.fillStyle = '#4a3208'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, cx, y + h / 2 + 2)
  ctx.textBaseline = 'alphabetic'
}

/** A sealed 年賀はがき: postal-code boxes, the stamp, the 年賀 mark. No name, no words. */
function sealedCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, i: number, stamp: HTMLImageElement | null) {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 10
  ctx.fillStyle = '#cdbb98'
  rr(ctx, x, y + 8, w, h, 12)
  ctx.fill()
  ctx.restore()
  const [a, b] = CARD[[0, 1, 2, 1, 0, 2][i % 6]]
  const g = ctx.createLinearGradient(x, y, x + w * 0.3, y + h)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  rr(ctx, x, y, w, h, 12)
  ctx.fill()
  // postal-code boxes
  ctx.strokeStyle = '#dd5530'
  ctx.lineWidth = 2
  const bw = w * 0.075
  for (let k = 0; k < 3; k++) ctx.strokeRect(x + w * 0.09 + k * (bw + 4), y + h * 0.07, bw, bw * 1.4)
  // the stamp, tilted a little
  const sw = w * 0.5
  const sh = sw * 1.15
  ctx.save()
  ctx.translate(x + w * 0.62, y + h * 0.36)
  ctx.rotate(0.07)
  ctx.fillStyle = '#ffffff'
  ctx.shadowColor = 'rgba(0,0,0,0.18)'
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 3
  ctx.fillRect(-sw / 2, -sh / 2, sw, sh)
  ctx.shadowColor = 'transparent'
  ctx.setLineDash([6, 5])
  ctx.strokeStyle = '#d2c2a3'
  ctx.lineWidth = 2.5
  ctx.strokeRect(-sw / 2 + 5, -sh / 2 + 5, sw - 10, sh - 10)
  ctx.setLineDash([])
  if (stamp) ctx.drawImage(stamp, -sw * 0.42, -sw * 0.42, sw * 0.84, sw * 0.84)
  ctx.restore()
  // 年賀 mark, written top to bottom in a red box
  const mw = w * 0.17
  const mx = x + w * 0.1
  const my = y + h - w * 0.1 - mw * 2.3
  ctx.strokeStyle = '#dd5530'
  ctx.lineWidth = 2.5
  ctx.strokeRect(mx, my, mw, mw * 2.3)
  ctx.fillStyle = '#dd5530'
  ctx.font = f(900, mw * 0.8)
  ctx.textAlign = 'center'
  ctx.fillText('年', mx + mw / 2, my + mw * 1.0)
  ctx.fillText('賀', mx + mw / 2, my + mw * 2.0)
}

/** An opened card: the sunrise inside with the stamp popping out. */
function openedCard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, stamp: HTMLImageElement | null) {
  ctx.save()
  rr(ctx, x, y, w, h, 12)
  ctx.clip()
  const g = ctx.createRadialGradient(x + w / 2, y + h * 0.6, 4, x + w / 2, y + h * 0.6, h * 0.75)
  g.addColorStop(0, '#fff0d6')
  g.addColorStop(0.45, '#f6b07a')
  g.addColorStop(1, '#c4522a')
  ctx.fillStyle = g
  ctx.fillRect(x, y, w, h)
  ctx.restore()
  if (stamp) {
    const s = w * 0.86
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.35)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 10
    ctx.drawImage(stamp, x + (w - s) / 2, y + (h - s) / 2, s, s)
    ctx.restore()
  }
}

function emptySlot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, L: Look, first: boolean) {
  ctx.fillStyle = 'rgba(0,0,0,0.24)'
  rr(ctx, x, y, w, h, 12)
  ctx.fill()
  ctx.setLineDash([12, 9])
  ctx.strokeStyle = L.frame[0] === '#ecd3a6' ? 'rgba(80,50,20,0.4)' : 'rgba(255,255,255,0.32)'
  ctx.lineWidth = 3
  rr(ctx, x + 6, y + 6, w - 12, h - 12, 9)
  ctx.stroke()
  ctx.setLineDash([])
  if (!first) return
  const r = w * 0.2
  ctx.fillStyle = '#8a2b12'
  ctx.beginPath()
  ctx.arc(x + w / 2, y + h / 2 + 5, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#dd5530'
  ctx.beginPath()
  ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = r * 0.26
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x + w / 2 - r * 0.5, y + h / 2)
  ctx.lineTo(x + w / 2 + r * 0.5, y + h / 2)
  ctx.moveTo(x + w / 2, y + h / 2 - r * 0.5)
  ctx.lineTo(x + w / 2, y + h / 2 + r * 0.5)
  ctx.stroke()
  ctx.lineCap = 'butt'
}

/** A gold pill button drawn on the picture, e.g. the post code. */
function pill(ctx: CanvasRenderingContext2D, label: string, text: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = '#a87b1f'
  rr(ctx, x, y + 10, w, h, h / 2)
  ctx.fill()
  const g = ctx.createLinearGradient(0, y, 0, y + h)
  g.addColorStop(0, '#ffe08f')
  g.addColorStop(1, '#ebb84a')
  ctx.fillStyle = g
  rr(ctx, x, y, w, h, h / 2)
  ctx.fill()
  ctx.fillStyle = '#3a2a08'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = f(700, h * 0.24)
  const lw = ctx.measureText(label).width
  ctx.font = f(900, h * 0.42)
  ctx.letterSpacing = `${h * 0.04}px`
  const tw = ctx.measureText(text).width
  const gap = h * 0.22
  const start = x + w / 2 - (lw + gap + tw) / 2
  ctx.textAlign = 'left'
  ctx.font = f(700, h * 0.24)
  ctx.letterSpacing = '0px'
  ctx.fillText(label, start, y + h / 2 + 2)
  ctx.font = f(900, h * 0.42)
  ctx.letterSpacing = `${h * 0.04}px`
  ctx.fillText(text, start + lw + gap, y + h / 2 + 3)
  ctx.letterSpacing = '0px'
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'center'
}

export function brand(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null, cx: number, y: number, size: number) {
  ctx.font = f(900, size)
  const label = 'あけおめポスト'
  const tw = ctx.measureText(label).width
  const lw = size * 1.4
  const x = cx - (tw + lw + size * 0.4) / 2
  if (logo) ctx.drawImage(logo, x, y - lw * 0.78, lw, lw)
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.textAlign = 'left'
  ctx.fillText(label, x + lw + size * 0.4, y)
  ctx.textAlign = 'center'
}

export function shadowText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color = '#ffffff') {
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'
  ctx.shadowBlur = 28
  ctx.shadowOffsetY = 8
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
  ctx.restore()
}

/** Lays the cards out in a box: cols × rows slots, letters first, then empty slots. */
function cards(
  ctx: CanvasRenderingContext2D, L: Look, imgs: Array<HTMLImageElement | null>, opened: boolean,
  x: number, y: number, w: number, cols: number, rows: number, plaqueText: string,
) {
  const pad = 34
  const gap = 20
  const top = 104
  const cw = (w - pad * 2 - gap * (cols - 1)) / cols
  const ch = cw * 1.48
  const h = top + rows * ch + (rows - 1) * gap + pad + 6
  box(ctx, L, x, y, w, h)
  plaque(ctx, plaqueText, x + w / 2, y + 26, 36)
  const slots = cols * rows
  const shown = imgs.slice(0, slots)
  for (let i = 0; i < slots; i++) {
    const cx = x + pad + (i % cols) * (cw + gap)
    const cy = y + top + Math.floor(i / cols) * (ch + gap)
    if (i < shown.length) {
      if (opened) openedCard(ctx, cx, cy, cw, ch, shown[i])
      else sealedCard(ctx, cx, cy, cw, ch, i, shown[i])
    } else emptySlot(ctx, cx, cy, cw, ch, L, !opened && i === shown.length)
  }
  return h
}

export async function makeSharePic(kind: PicKind, p: PicInput): Promise<Blob> {
  const L = LOOKS[p.theme] ?? LOOKS.frost
  const W = 1080
  const H = kind === 'result-square' ? 1080 : 1920
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  // Fontsource splits the Japanese font into many subsets: ask for the exact characters drawn so each subset is in before drawing.
  const text = `${p.name}${p.season}年賀状を届けてねいま通届いています最初の1投函しようコード元旦謹賀新年が届きました！ほか友だちの年賀状が元旦にまとめて届くakeomepost.com/codeで入力1月1日0時まで封をしたまま届きます1月7日まで、まだ間に合いますいまからでもあけおめポスト${etoOf(p.season)}0123456789ABCDEFGHJKMNPQRSTUVWXYZ`
  await Promise.all([document.fonts?.load(f(900, 40), text), document.fonts?.load(f(700, 40), text)]).catch(() => {})
  const files = [...new Set(p.stickers.slice(0, 12))]
  const loaded = new Map<string, HTMLImageElement | null>()
  const [logo] = await Promise.all([
    loadImage('/favicon.svg'),
    ...files.map(async (s) => loaded.set(s, STICKER_ART[s] ? await loadImage(`/stickers/${STICKER_ART[s].file}.webp`) : null)),
  ])
  const imgs = p.stickers.map((s) => loaded.get(s) ?? null)
  const n = p.stickers.length

  backdrop(ctx, L, W, H)
  ctx.textAlign = 'center'

  if (kind === 'invite') {
    // Instagram and TikTok cover about the top 220 px and bottom 300 px with their own buttons: keep words out of there.
    ctx.fillStyle = L.accent
    ctx.font = f(700, 38)
    ctx.letterSpacing = '6px'
    ctx.fillText(`${p.season}年 ${etoOf(p.season)}年の年賀状`, W / 2, 230)
    ctx.letterSpacing = '0px'
    fit(ctx, p.name, W - 150, 92)
    shadowText(ctx, p.name, W / 2, 340)
    ctx.font = f(900, 64)
    shadowText(ctx, 'に年賀状を届けてね', W / 2, 428, L.accent)
    // Up to 8 cards in 4 columns; more fit in 6 smaller columns, so the code below stays clear of the app's buttons.
    const bh = cards(ctx, L, imgs, false, 110, 490, W - 220, n > 8 ? 6 : 4, 2, `${p.season}年 元旦`)
    let y = 490 + bh + 90
    ctx.fillStyle = '#ffffff'
    ctx.font = f(900, 46)
    ctx.fillText(n > 0 ? `いま${n}通 届いています` : '最初の1通を投函しよう', W / 2, y)
    y += 50
    pill(ctx, 'コード', formatCode(p.id), 150, y, W - 300, 130)
    y += 130 + 80
    ctx.fillStyle = '#ffffff'
    ctx.font = f(700, 36)
    ctx.fillText('akeomepost.com/code で入力', W / 2, y)
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    ctx.font = f(700, 30)
    const late = !isUnlocked(p.season) ? '1月1日0時まで封をしたまま届きます' : Date.now() < matsuEnd(p.season) ? '1月7日まで、まだ間に合います' : 'いまからでも間に合います'
    ctx.fillText(late, W / 2, y + 52)
    brand(ctx, logo, W / 2, Math.min(H - 190, y + 150), 36)
  } else {
    const story = kind === 'result-story'
    ctx.fillStyle = L.accent
    ctx.font = f(700, story ? 40 : 34)
    ctx.letterSpacing = '8px'
    ctx.fillText(`${p.season} 謹賀新年`, W / 2, story ? 290 : 96)
    ctx.letterSpacing = '0px'
    ctx.font = f(900, story ? 96 : 76)
    shadowText(ctx, `${n}通の年賀状が`, W / 2, story ? 410 : 190)
    shadowText(ctx, '届きました！', W / 2, story ? 520 : 282, L.accent)
    const cols = story ? 4 : 6
    const rows = story ? (n > 8 ? 3 : n > 4 ? 2 : 1) : n > 6 ? 2 : 1
    const bx = story ? 110 : 70
    const by = story ? 600 : 330
    const bh = cards(ctx, L, imgs, true, bx, by, W - bx * 2, cols, rows, p.name.length > 14 ? `${p.season}年 元旦` : p.name)
    let y = by + bh + (story ? 90 : 70)
    const more = n - cols * rows
    if (more > 0) {
      ctx.fillStyle = '#ffffff'
      ctx.font = f(900, story ? 40 : 34)
      ctx.fillText(`ほか${more}通`, W / 2, y - (story ? 20 : 16))
      y += story ? 40 : 30
    }
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    ctx.font = f(700, story ? 38 : 32)
    ctx.fillText('友だちの年賀状が元旦にまとめて届く', W / 2, y)
    if (story) {
      ctx.fillText('akeomepost.com', W / 2, y + 56)
      brand(ctx, logo, W / 2, Math.min(H - 220, y + 170), 34)
    } else brand(ctx, logo, W / 2, Math.max(y + 80, H - 60), 32)
  }
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'))
}

/**
 * 1080×1350 (4:5, fits an X or Instagram post): a friend's New Year picture with their name on it, so it can be shown
 * with credit to whoever drew it. The letter's words stay out.
 */
export async function makeArtPic(art: Blob, from: string, season: number, theme: string): Promise<Blob> {
  const L = LOOKS[theme] ?? LOOKS.frost
  const W = 1080
  const H = 1350
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const text = `${from}${season}謹賀新年絵さんから、お年賀イラストが届きましたあけおめポストakeomepost.com・`
  await Promise.all([document.fonts?.load(f(900, 40), text), document.fonts?.load(f(700, 40), text)]).catch(() => {})
  const [bmp, logo] = await Promise.all([createImageBitmap(art), loadImage('/favicon.svg')])

  backdrop(ctx, L, W, H)
  ctx.textAlign = 'center'
  ctx.fillStyle = L.accent
  ctx.font = f(900, 34)
  ctx.letterSpacing = '8px'
  ctx.fillText(`${season} 謹賀新年`, W / 2, 92)
  ctx.letterSpacing = '0px'

  // The picture on a slightly tilted white card, with the artist's name under it.
  const maxW = W - 180
  const maxH = 820
  const s = Math.min(maxW / bmp.width, maxH / bmp.height)
  const iw = Math.round(bmp.width * s)
  const ih = Math.round(bmp.height * s)
  const pad = 24
  const credit = 84
  const cw = iw + pad * 2
  const chh = ih + pad + credit
  const top = 140 + (maxH - ih) / 2
  ctx.save()
  ctx.translate(W / 2, top + chh / 2)
  ctx.rotate(-0.018)
  ctx.translate(-cw / 2, -chh / 2)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetY = 18
  ctx.fillStyle = '#cdbb98'
  rr(ctx, 0, 12, cw, chh, 18)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#fffdf8'
  rr(ctx, 0, 0, cw, chh, 18)
  ctx.fill()
  ctx.drawImage(bmp, pad, pad, iw, ih)
  ctx.textAlign = 'right'
  const nameSize = fit(ctx, from, cw - pad * 2 - 60, 46)
  ctx.font = f(900, nameSize)
  ctx.fillStyle = '#1f2433'
  ctx.fillText(from, cw - pad - 6, ih + pad + 58)
  const nw = ctx.measureText(from).width
  ctx.font = f(700, 30)
  ctx.fillStyle = '#595e6e'
  ctx.fillText('絵', cw - pad - 6 - nw - 14, ih + pad + 58)
  ctx.restore()
  bmp.close()

  ctx.textAlign = 'center'
  const y = 140 + maxH + pad + credit + 70
  ctx.font = f(900, fit(ctx, `${from}さんから、`, W - 160, 52))
  shadowText(ctx, `${from}さんから、`, W / 2, y)
  ctx.font = f(900, 52)
  shadowText(ctx, 'お年賀イラストが届きました', W / 2, y + 66, L.accent)
  brand(ctx, logo, W / 2, H - 40, 30)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas'))), 'image/png'))
}
