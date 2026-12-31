// GET /p/<id>/og.png — the post's own share-preview picture (1200×630) for X and LINE link cards:
// the post's name, its colours and how many letters came, never a letter's sender or words.
// Drawn as SVG and turned into PNG with resvg (WASM). The font (Zen Maru Gothic Black, OFL) is a static asset, loaded once per isolate.
// The URL carries the letter count, the phase and a mark of the name, so the picture is cached for good and a new count or name gets a new URL.
import { Resvg, initWasm } from '@resvg/resvg-wasm'
import wasm from '@resvg/resvg-wasm/index_bg.wasm'
import { etoOf, isUnlocked, matsuEnd } from '../lib/shared'

type Env = { DB: D1Database; ASSETS: Fetcher }

type Look = { bg: [string, string]; accent: string; card: string; wave: [string, string] }
const LOOKS: Record<string, Look> = {
  frost: { bg: ['#121c37', '#2b4272'], accent: '#f6d98a', card: '#fffefa', wave: ['#1a2a50', '#24396a'] },
  candy: { bg: ['#5a1012', '#9c2a22'], accent: '#f6d98a', card: '#fffaf6', wave: ['#4a0d0b', '#6e1a14'] },
  pine: { bg: ['#11261f', '#24493c'], accent: '#f6d98a', card: '#fdfcf6', wave: ['#0b1914', '#173329'] },
  cocoa: { bg: ['#2e2018', '#5a4030'], accent: '#f2cf91', card: '#fffaf0', wave: ['#22170f', '#3d2b1f'] },
  take: { bg: ['#0f4540', '#1f7a70'], accent: '#eaf6c8', card: '#fbfff8', wave: ['#0b3531', '#175e56'] },
  ume: { bg: ['#4a1430', '#8a2f55'], accent: '#ffdce6', card: '#fffafb', wave: ['#3a0f26', '#6a2141'] },
  kin: { bg: ['#2b1e06', '#6b4e12'], accent: '#ffe9a8', card: '#fffdf2', wave: ['#201604', '#4a360c'] },
  fuji: { bg: ['#2b2456', '#a63a2a'], accent: '#ffd9a0', card: '#fffaf6', wave: ['#3a1730', '#7d2a26'] },
}

let ready: Promise<unknown> | null = null
let font: Promise<Uint8Array> | null = null

function loadFont(env: Env, origin: string) {
  font ??= env.ASSETS.fetch(new Request(`${origin}/og-fonts/ZenMaruGothic-Black.ttf`)).then(async (r) => {
    if (!r.ok) throw new Error(`font ${r.status}`)
    return new Uint8Array(await r.arrayBuffer())
  })
  font.catch(() => (font = null))
  return font
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/** Rough width in em: full-width characters are 1em, the rest about 0.6em. */
const ems = (s: string) => [...s].reduce((w, c) => w + (/[\u0000-ÿ｡-ﾟ]/.test(c) ? 0.6 : 1), 0)

/** Font size that fits the width (down to `min`), and the text cut with "…" if it still doesn't. */
function fit(text: string, max: number, start: number, min: number) {
  let size = start
  while (size > min && ems(text) * size > max) size -= 4
  let t = text
  while (ems(t) * size > max && t.length > 1) t = [...t].slice(0, -2).join('') + '…'
  return { t, size }
}

export type OgPhase = 'before' | 'matsu' | 'late'
export const ogPhase = (season: number, now = Date.now()): OgPhase =>
  !isUnlocked(season, now) ? 'before' : now < matsuEnd(season) ? 'matsu' : 'late'

/** Small sealed card, like the ones on the post page: red frame, stamp, "年賀" mark. */
function card(x: number, y: number, rot: number, fill: string, stamp: boolean) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <rect x="4" y="8" width="150" height="220" rx="10" fill="#000" opacity="0.25"/>
    <rect width="150" height="220" rx="10" fill="${fill}"/>
    <g fill="none" stroke="#d9473b" stroke-width="2.5">
      <rect x="14" y="16" width="14" height="16"/><rect x="31" y="16" width="14" height="16"/><rect x="48" y="16" width="14" height="16"/>
      <rect x="92" y="14" width="44" height="52" stroke-dasharray="4 3" stroke="#c9b48a"/>
      <rect x="16" y="150" width="34" height="50"/>
    </g>
    ${stamp ? '<circle cx="114" cy="40" r="15" fill="#d9473b"/><text x="114" y="47" font-size="18" fill="#fff" text-anchor="middle">封</text>' : ''}
    <text x="33" y="172" font-size="15" fill="#d9473b" text-anchor="middle">年</text>
    <text x="33" y="192" font-size="15" fill="#d9473b" text-anchor="middle">賀</text>
    <g stroke="#e3d8c2" stroke-width="3" stroke-linecap="round"><path d="M70 100 V196"/><path d="M104 100 V170"/></g>
  </g>`
}

function svg(p: { name: string; theme: string; season: number; count: number; phase: OgPhase }) {
  const L = LOOKS[p.theme] ?? LOOKS.frost
  const name = fit(p.name, 680, 104, 56)
  const status =
    p.phase === 'before'
      ? p.count > 0 ? `いま ${p.count}通 届いています` : '最初の1通を書こう'
      : p.phase === 'matsu' ? '1月7日まで受付中' : 'いまからでも届きます'
  const pill = `${p.season} 謹賀新年`
  const pillW = Math.round(ems(pill) * 30 + 48)
  // One sealed card per letter, up to three, fanned out like the site-wide picture; an empty post shows one blank card.
  const spots: Array<[number, number, number]> = [[880, 175, 3], [790, 150, -6], [985, 130, 7]]
  const cards = p.count === 0
    ? card(880, 175, 3, L.card, false)
    : spots.slice(0, Math.min(3, p.count)).reverse().map(([x, y, r]) => card(x, y, r, L.card, true)).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Zen Maru Gothic">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.bg[0]}"/><stop offset="1" stop-color="${L.bg[1]}"/></linearGradient>
    <radialGradient id="sun" cx="600" cy="700" r="560" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffc58f" stop-opacity="0.8"/><stop offset="0.35" stop-color="#f58250" stop-opacity="0.45"/><stop offset="1" stop-color="#f58250" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#sun)"/>
  <circle cx="600" cy="640" r="150" fill="#f07a45"/>
  <path d="M0 540 C200 500 420 520 600 548 C800 578 1000 520 1200 535 L1200 630 L0 630 Z" fill="${L.wave[0]}"/>
  <path d="M0 580 C240 556 460 590 640 586 C860 580 1020 560 1200 575 L1200 630 L0 630 Z" fill="${L.wave[1]}"/>
  ${cards}
  <rect x="72" y="62" width="${pillW}" height="54" rx="27" fill="none" stroke="${L.accent}" stroke-opacity="0.6" stroke-width="2.5"/>
  <text x="${72 + pillW / 2}" y="100" font-size="30" fill="${L.accent}" text-anchor="middle">${esc(pill)}</text>
  <text x="72" y="${180 + name.size * 0.85}" font-size="${name.size}" fill="#ffffff">${esc(name.t)}</text>
  <text x="72" y="${200 + name.size + 70}" font-size="64" fill="${L.accent}">に年賀状を届けてね</text>
  <text x="72" y="${200 + name.size + 150}" font-size="40" fill="#ffffff" fill-opacity="0.92">${esc(status)}</text>
  <text x="72" y="${200 + name.size + 210}" font-size="28" fill="#ffffff" fill-opacity="0.7">住所も登録もいらない「あけおめポスト」</text>
  <text x="1128" y="612" font-size="22" fill="#ffffff" fill-opacity="0.55" text-anchor="end">${esc(`akeomepost.com ・ ${etoOf(p.season)}年`)}</text>
</svg>`
}

/** A short mark of the post's name for the picture's URL (FNV-1a): the owner can change the name. */
export function ogName(name: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

export async function ogImage(env: Env, id: string, url: URL, ctx: ExecutionContext) {
  if (!/^[a-z0-9]{8}$/.test(id)) return new Response('Not found', { status: 404 })
  const cache = (caches as unknown as { default: Cache }).default
  const key = new Request(url.toString())
  const hit = await cache.match(key)
  if (hit) return hit
  const post = await env.DB.prepare('SELECT name, theme, season FROM posts WHERE id = ? AND hidden = 0')
    .bind(id).first<{ name: string; theme: string; season: number }>()
  if (!post) return Response.redirect(`${url.origin}/og.png`, 302)
  const c = await env.DB.prepare('SELECT COUNT(*) n FROM letters WHERE post_id = ?').bind(id).first<{ n: number }>()
  const count = c?.n ?? 0
  try {
    // initWasm may run only once per isolate (a module reload keeps resvg's state): "Already initialized" means ready.
    ready ??= initWasm(wasm).catch((e) => {
      if (!String(e).includes('Already initialized')) {
        ready = null
        throw e
      }
    })
    const [fontData] = await Promise.all([loadFont(env, url.origin), ready])
    const png = new Resvg(svg({ ...post, count, phase: ogPhase(post.season) }), {
      font: { fontBuffers: [fontData], defaultFontFamily: 'Zen Maru Gothic', loadSystemFonts: false },
    }).render().asPng()
    // Only a URL that names the current count, phase and name is cached for long; an old one is served briefly.
    const current = url.searchParams.get('n') === String(count) && url.searchParams.get('t') === ogPhase(post.season) && url.searchParams.get('h') === ogName(post.name)
    const res = new Response(png as Uint8Array<ArrayBuffer>, {
      headers: { 'content-type': 'image/png', 'cache-control': current ? 'public, max-age=31536000, immutable' : 'public, max-age=300' },
    })
    if (current) ctx.waitUntil(cache.put(key, res.clone()))
    return res
  } catch (e) {
    console.error('og', e)
    return Response.redirect(`${url.origin}/og.png`, 302)
  }
}
