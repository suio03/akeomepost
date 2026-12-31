// The picture of みんなからの歌's video (9:16, 1080×1920). Not a page for people: the Renderer container's Chrome opens
// it with the job's key (/film/<post>?k=<key>&secs=<the song's seconds>), waits for window.ready, then calls
// seek(t) for every 1/30 s and photographs each (render/server.mjs, src/server/film.ts). So nothing here moves by
// itself: every position and opacity is computed from t, with no transition or animation.
//
// What it shows: the opening (who the song is for, the cards fanned out), then each line as it is sung with the card
// of the friend whose letter it came from, all the cards together for the lines that are nobody's, and a closing card.
import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import { CardFace } from '../components/CardFace'
import { seo } from '../components/Chrome'

/** The film runs this long past the song: the closing card. render/server.mjs has the same number. */
const TAIL = 3
type Film = {
  name: string; to: string; season: number; title: string | null; secs: number | null; anon: boolean
  lines: { t: number; line: string; card: number }[]
  cards: { from: string; sticker: string; greet: string | null; tone: string | null; design: string | null }[]
}
declare global { interface Window { ready?: boolean; seek?: (t: number) => void } }

export const Route = createFileRoute('/film/$id')({
  head: () => seo({ title: 'みんなからの歌', description: '', path: '/film', noindex: true }),
  ssr: false,
  component: FilmPage,
})

const clamp = (x: number) => Math.min(1, Math.max(0, x))
/** 0 → 1 over `d` seconds from `from`, eased. */
const rise = (t: number, from: number, d = 0.5) => { const x = clamp((t - from) / d); return 1 - (1 - x) ** 3 }

function FilmPage() {
  const { id } = Route.useParams()
  const [film, setFilm] = useState<Film | null>(null)
  const [t, setT] = useState(0)
  const [secs, setSecs] = useState(90)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    let off = false
    void (async () => {
      const res = await fetch(`/api/p/${id}/film/${q.get('k') ?? ''}/data`)
      if (!res.ok || off) return
      const data = (await res.json()) as Film
      await import('@fontsource/yuji-boku/400.css').catch(() => {})
      flushSync(() => { setFilm(data); setSecs(Number(q.get('secs')) || data.secs || 90) })
      // Ready once the type and every card's picture are in: a frame photographed before that would be wrong.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      await document.fonts.ready
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})))
      await document.fonts.ready
      window.seek = (at) => flushSync(() => setT(at))
      // ?t= shows one second of it, for looking at it by hand.
      if (q.get('t')) window.seek(Number(q.get('t')))
      window.ready = true
    })()
    return () => { off = true }
  }, [id])
  if (!film) return <div className="film" />

  const { lines, cards } = film
  const n = cards.length
  const first = lines[0]?.t ?? 4
  const end = secs
  const total = secs + TAIL
  // The line being sung, and the scene: one friend's card, or all of them (−1).
  let li = -1
  for (let i = 0; i < lines.length; i++) if (lines[i].t <= t) li = i
  const sceneOf = (i: number) => (i < 0 ? -1 : lines[i].card)
  const scene = sceneOf(li)
  // When this scene began: the first of the run of lines that share it.
  let si = li
  while (si > 0 && sceneOf(si - 1) === scene) si--
  const sceneAt = li < 0 ? 0 : lines[si].t
  const prev = si > 0 ? sceneOf(si - 1) : -1
  const mix = li < 0 ? 1 : rise(t, sceneAt, 0.6)
  const out = clamp((t - end) / 0.8)
  const intro = li < 0 ? 1 - clamp((t - (first - 0.6)) / 0.6) : 0
  const lineIn = li < 0 ? 0 : rise(t, lines[li].t, 0.35)
  // A long gap after a line (an interlude): the words fade once they have been up a while.
  const lineOut = li < 0 ? 0 : clamp((t - lines[li].t - Math.min(7, (lines[li + 1]?.t ?? end) - lines[li].t - 0.2)) / 0.4)

  /** Where card i sits in the fan of all cards, and as the one card of a scene. */
  const fan = (i: number): [number, number, number, number] => {
    const mid = (n - 1) / 2, k = i - mid
    const sway = Math.sin(t * 0.6 + i * 1.3) * 6
    return [k * Math.min(130, 700 / Math.max(1, n - 1)), 980 + Math.abs(k) * 22 + sway, k * 5.5, 0.6]
  }
  const solo = (i: number): [number, number, number, number] => [0, 800 + Math.sin(t * 0.5 + i) * 5, Math.sin(i * 2.1) * 2.5, 1]
  const place = (i: number) => {
    const a = prev === -1 ? fan(i) : prev === i ? solo(i) : fan(i)
    const b = scene === -1 ? fan(i) : scene === i ? solo(i) : fan(i)
    const at = a.map((v, j) => v + (b[j] - v) * mix)
    // The other cards step back while one is shown.
    const dimA = prev === -1 || prev === i ? 1 : 0, dimB = scene === -1 || scene === i ? 1 : 0
    const show = dimA + (dimB - dimA) * mix
    return {
      transform: `translate(-50%, -50%) translate(${at[0]}px, ${at[1]}px) rotate(${at[2]}deg) scale(${at[3]})`,
      opacity: show * (1 - out),
      zIndex: scene === i ? 30 : prev === i ? 20 : i,
    } as CSSProperties
  }
  const who = scene >= 0 && !film.anon ? cards[scene]?.from : ''

  return (
    <div className="film" data-total={total.toFixed(2)}>
      <div className="film-sky" style={{ transform: `translateY(${-t * 1.2}px)` }} />
      <div className="film-sun" style={{ transform: `translate(-50%, ${40 - rise(t, 0, 6) * 40}px)` }} />
      <div className="film-head" style={{ opacity: (1 - out) * (0.55 + 0.45 * intro) }}>
        <small>年賀状をくれたみんなから</small>
        <b>{film.to}へ</b>
      </div>
      <div className="film-title" style={{ opacity: intro * rise(t, 0.3, 0.8), transform: `translateY(${(1 - rise(t, 0.3, 0.8)) * 30}px)` }}>
        <i>♪</i>
        <b>{film.title}</b>
      </div>
      {cards.map((c, i) => (
        <div key={i} className="film-card" style={place(i)}>
          <CardFace sticker={c.sticker} greet={c.greet} tone={c.tone} design={c.design} from={film.anon ? undefined : c.from} year={film.season} />
        </div>
      ))}
      <p className="film-who" style={{ opacity: who ? mix * (1 - out) : 0 }}>{who && <>{who}さんの年賀状から</>}</p>
      {/* Every line is in the page from the start, so that all the glyphs they need are loaded before the first frame. */}
      {lines.map((l, i) => (
        <p key={i} className="film-line" style={{ opacity: i === li ? lineIn * (1 - lineOut) * (1 - out) : 0, transform: `translateY(${i === li ? (1 - lineIn) * 24 : 0}px)` }}>{l.line}</p>
      ))}
      <div className="film-end" style={{ opacity: clamp((t - end - 0.3) / 0.8) }}>
        <small>年賀状をくれたみんなから</small>
        <b>{film.to}へ</b>
        <span>{film.season}年 元旦</span>
        <em>あけおめポスト<u>akeomepost.com</u></em>
      </div>
    </div>
  )
}
