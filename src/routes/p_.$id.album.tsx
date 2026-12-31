// 年賀状アルバム: everything a post received, on one page the owner can keep: print it (or save it as a PDF) or save it as
// pictures. Owner only. Letters still sealed are not in it.
// Where the album is sold (the server's ALBUM_CENTS), reading it here stays free and saving or printing is paid for once
// per post: the two buttons open a sheet that leads to Waffo's pay page (PayPay, cards, Apple Pay, Google Pay), which
// sends the buyer back to this page with ?order=<ours>.
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { seo } from '../components/Chrome'
import { CardFace } from '../components/CardFace'
import { OwnerAsk, type OwnerAsking } from '../components/OwnerAsk'
import { ApiError, ERRORS, IN_APP_NAME, SITE_URL, api, errorText, externalUrl, imageUrl, inAppBrowser, ownerKey, ownerSure, rememberOwned, savePictures, track, type InApp } from '../lib/client'
import { etoOf } from '../lib/shared'
import { makeAlbumPics } from '../lib/albumPic'
import { visitorId } from '../components/PassPay'

type Letter = { id: number; from: string; sticker: string; greet: string | null; tone: string | null; design: string | null; opened: boolean; body: string | null; image: string | null }
type Post = {
  id: string; name: string; theme: string; season: number; isOwner: boolean
  letters: Letter[]; wish: string | null; cheers: number; kanji: { k: string; n: number }[]
  /** Saving and printing: paid for or not, and the price where it is sold (null: free). */
  album?: { paid: boolean; sale: { cents: number; yen: number | null } | null }
}
const ORDER = /^album-[a-z0-9]{20}$/
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export const Route = createFileRoute('/p_/$id/album')({
  head: () => seo({ title: '年賀状アルバム | あけおめポスト', description: '届いた年賀状をまとめたアルバム。印刷したり、画像で保存したりできます。', path: '/p', noindex: true }),
  ssr: false,
  component: AlbumPage,
})

function AlbumPage() {
  const { id } = Route.useParams()
  const [post, setPost] = useState<Post | null>(null)
  const [key, setKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [ask, setAsk] = useState<OwnerAsking | null>(null)
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [shown, setShown] = useState<string[] | null>(null)
  const [inApp, setInApp] = useState<InApp>(null)
  const pics = useRef<Promise<Blob[]> | null>(null)
  const hashKey = useRef<string | null>(null)
  // The pay sheet, opened by the button the owner wanted ('save' | 'print'); `back`: a return from the pay page.
  const [sheet, setSheet] = useState<'save' | 'print' | null>(null)
  const [going, setGoing] = useState(false)
  const [payError, setPayError] = useState('')
  const [back, setBack] = useState<'checking' | 'paid' | 'unpaid' | null>(null)
  const returned = useRef(false)

  // Back from Waffo's pay page: the server asks Waffo whether the order is paid. A wallet's payment can land a few
  // seconds after the buyer is back, so it is asked a few times.
  useEffect(() => {
    const order = new URLSearchParams(window.location.search).get('order')
    if (!order || !ORDER.test(order) || returned.current) return
    returned.current = true
    setBack('checking')
    ;(async () => {
      let paid = false
      for (let i = 0; i < 8 && !paid; i++) {
        if (i) await wait(2500)
        paid = await api<{ paid: boolean }>(`/p/${id}/album/finish`, { body: { order } }).then((r) => r.paid, () => false)
      }
      track('album_pay_back', { paid: String(paid) })
      history.replaceState(null, '', window.location.pathname)
      setBack(paid ? 'paid' : 'unpaid')
      if (paid) setPost((p) => (p ? { ...p, album: { paid: true, sale: p.album?.sale ?? null } } : p))
    })()
  }, [id])

  useEffect(() => {
    setInApp(inAppBrowser())
    // Like the post page, /p/<id>/album#k=<key> carries the owner's key into another browser.
    // Kept in a ref: the effect can run twice, and the second run no longer finds the key in the address bar.
    hashKey.current ??= window.location.hash.match(/k=([a-z0-9]{16,48})/)?.[1] ?? null
    const fromHash = hashKey.current
    const k = ownerSure(id) ? ownerKey(id) : (fromHash ?? ownerKey(id))
    if (!k) return setError('owner')
    // As on the post page: a key that may be in a friend's hands opens nothing until they say who they are.
    if (!ownerSure(id)) return setAsk({ k, from: fromHash ? 'link' : 'stored' })
    if (fromHash) history.replaceState(null, '', window.location.pathname + window.location.search)
    api<Post>(`/p/${id}?k=${k}`)
      .then((p) => {
        if (!p.isOwner) return setError('owner')
        rememberOwned(id, k, p.name)
        setKey(k)
        // A payment confirmed while this was loading is kept.
        setPost((old) => (old?.album?.paid && p.album ? { ...p, album: { ...p.album, paid: true } } : p))
        track('album_opened', { letters: p.letters.filter((l) => l.opened).length, ...(p.album?.sale ? { paid: String(p.album.paid) } : {}) })
      })
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'gone' : errorText(e)))
  }, [id, ask])
  useEffect(() => () => shown?.forEach((u) => URL.revokeObjectURL(u)), [shown])

  if (ask) {
    return <OwnerAsk id={id} name="" ask={ask} onFriend={() => navigate({ to: '/p/$id', params: { id }, search: {} })} onOwner={() => setAsk(null)} />
  }
  if (error) {
    return (
      <div className="narrow loading">
        <h1>{error === 'owner' ? 'アルバムは持ち主だけが見られます' : error === 'gone' ? 'ポストが見つかりません' : 'うまく読みこめませんでした'}</h1>
        {error === 'owner' && back === 'paid' && <p><b>お支払いを確認しました。ありがとうございます。</b>このブラウザにはポストの持ち主の情報がないため、アルバムを開けません。</p>}
        <p>{error === 'owner' ? 'ポストをつくったブラウザで開くか、持ち主用リンクでポストを開いてからお試しください。' : error === 'gone' ? ERRORS.not_found : error}</p>
        <Link to="/p/$id" params={{ id }} className="btn btn-red">ポストへ</Link>
      </div>
    )
  }
  if (!post || !key) return <div className="narrow loading">読みこんでいます…</div>

  const letters = post.letters.filter((l) => l.opened)
  const sealed = post.letters.length - letters.length
  const total = post.kanji.reduce((s, x) => s + x.n, 0)

  const sale = post.album?.sale ?? null
  const locked = !!sale && !post.album?.paid
  const price = sale ? `$${(sale.cents / 100).toFixed(2)}` : ''

  /** True when the album must be paid for first: the pay sheet opens instead of `what`. */
  function mustPay(what: 'save' | 'print') {
    if (!locked) return false
    setPayError('')
    setSheet(what)
    track('album_pay_opened', { from: what })
    return true
  }
  async function toCheckout() {
    if (going || !key) return
    setGoing(true)
    setPayError('')
    track('album_pay_go', { from: sheet ?? '' })
    try {
      const r = await api<{ url?: string; paid?: boolean }>(`/p/${id}/album/order`, { body: { k: key, v: visitorId() } })
      if (r.url) return window.location.assign(r.url)
      // Already paid for (in another tab, or the return was never seen).
      setPost((p) => (p ? { ...p, album: { paid: true, sale: p.album?.sale ?? null } } : p))
      setSheet(null)
    } catch (e) {
      setPayError(errorText(e))
    }
    setGoing(false)
  }

  async function saveImages() {
    if (busy || !post || !key || mustPay('save')) return
    setBusy('画像をつくっています…')
    setNote('')
    try {
      pics.current ??= makeAlbumPics(
        {
          name: post.name, theme: post.theme, season: post.season, kanji: post.kanji, wish: post.wish, cheers: post.cheers,
          letters: letters.map((l) => ({ from: l.from, sticker: l.sticker, greet: l.greet, tone: l.tone, design: l.design, body: l.body ?? '', image: l.image ? imageUrl(post.id, l.id, l.image, { k: key }) : null })),
        },
        (l) => fetch(l.image!).then((r) => (r.ok ? r.blob() : null)),
        (n) => setBusy(`画像をつくっています…（${n}枚目）`),
      )
      const blobs = await pics.current
      track('album_saved', { pages: blobs.length })
      if (await savePictures(blobs, `akeomepost-${post.season}`)) setNote(blobs.length > 1 ? `${blobs.length}枚の画像に分けて保存しました。` : '画像を保存しました。')
      else setShown(blobs.map((b) => URL.createObjectURL(b)))
    } catch {
      pics.current = null
      setNote(ERRORS.server)
    }
    setBusy('')
  }

  return (
    <div className={locked ? 'album album-locked' : 'album'}>
      {locked && <p className="album-printlock">アルバムの印刷・PDF保存は、お支払いのあとにできます。akeomepost.com のアルバムのページで「印刷・PDFで保存」を押してください。</p>}
      <div className="album-bar no-print">
        <Link to="/p/$id" params={{ id }} className="album-back">← ポストへもどる</Link>
        <div className="album-actions">
          <button className="btn btn-gold" onClick={saveImages} disabled={!!busy || letters.length === 0}>画像で保存</button>
          <button
            className="btn btn-red"
            disabled={letters.length === 0}
            onClick={() => {
              if (mustPay('print')) return
              track('album_printed')
              window.print()
            }}
          >
            印刷・PDFで保存
          </button>
        </div>
        {back === 'checking' && <p className="album-note">お支払いを確認しています…</p>}
        {back === 'paid' && <p className="album-note album-paid">お支払いありがとうございます。画像で保存・印刷ができるようになりました。</p>}
        {back === 'unpaid' && locked && <p className="album-note">お支払いを確認できませんでした。お支払いがお済みの場合は、少し待ってからページを読み込み直してください。</p>}
        {locked && back !== 'checking' && <p className="album-note album-price">アルバムを見るのは無料です。画像で保存・印刷は {price}{sale?.yen ? `（約${sale.yen}円）` : ''}。1回のお支払いで、このポストではずっと使えます。</p>}
        {busy && <p className="album-note">{busy}</p>}
        {note && <p className="album-note">{note}</p>}
        {inApp && (
          <p className="album-note">
            {IN_APP_NAME[inApp]}アプリの中では、印刷や保存ができないことがあります。
            {inApp === 'line' ? (
              <a href={externalUrl(`${SITE_URL}/p/${id}/album#k=${key}`)}>SafariやChromeで開く</a>
            ) : (
              'SafariやChromeで開いてください。'
            )}
          </p>
        )}
        <p className="album-tip">紙に残すなら「印刷」、スマホに残すなら「画像で保存」。印刷の画面で「PDFに保存」をえらぶと、PDFにもできます。</p>
      </div>

      <article className="album-sheet">
        <header className="album-cover">
          <p className="album-kicker">{post.season}年 謹賀新年・{etoOf(post.season)}年</p>
          <h1>{post.name}</h1>
          <p className="album-count"><b>{letters.length}</b>通の年賀状</p>
          {post.kanji.length > 0 && (
            <div className="album-kanji">
              <h2>友だちがえらんだ、{post.season - 1}年の一字<small>（{total}人）</small></h2>
              <ul>
                {post.kanji.slice(0, 8).map((x) => (
                  <li key={x.k}><b>{x.k}</b><span>{x.n}人</span></li>
                ))}
              </ul>
            </div>
          )}
          {post.wish && (
            <div className="album-wish">
              <h2>{post.season}年の絵馬{post.cheers > 0 && <small>（応援 {post.cheers}）</small>}</h2>
              <p>{post.wish}</p>
            </div>
          )}
        </header>

        {sealed > 0 && (
          <p className="album-sealed no-print">
            まだ開けていない年賀状が{sealed}通あります。<Link to="/p/$id" params={{ id }}>ポストで開ける</Link>と、アルバムに入ります。
          </p>
        )}
        {letters.length === 0 && <p className="album-sealed no-print">開けた年賀状が、ここにならびます。</p>}

        <ol className="album-letters">
          {letters.map((l) => (
            <li key={l.id} className="album-letter">
              <CardFace className="album-face" sticker={l.sticker} greet={l.greet} tone={l.tone} design={l.design} year={post.season} />
              <div className="album-text">
                <p className="album-from"><b>{l.from}</b>より</p>
                {l.body && <p className="album-body">{l.body}</p>}
              </div>
              {l.image && <img className="album-img" src={imageUrl(post.id, l.id, l.image, { k: key })} alt={`${l.from}の画像`} />}
            </li>
          ))}
        </ol>
        <footer className="album-foot">あけおめポスト ・ akeomepost.com</footer>
      </article>

      {sheet && sale && (
        <div className="modal-back no-print" onClick={(e) => e.target === e.currentTarget && !going && setSheet(null)} role="dialog" aria-modal="true" aria-label="アルバムのお支払い">
          <div className="modal ctr album-pay">
            <h2>アルバムを残す</h2>
            <p>{letters.length}通の年賀状をまとめたアルバムを、画像で保存したり、印刷・PDFにしたりできるようになります。</p>
            <p className="kinen-price">{price}{sale.yen && <small>（約{sale.yen}円）</small>}</p>
            <ul className="album-pay-points">
              <li>1回のお支払いで、このポストではずっと使えます</li>
              <li>PayPay・クレジットカード・Apple Pay・Google Pay</li>
              <li>日本円でのお支払い金額は、次の画面に表示されます</li>
            </ul>
            <button className="btn btn-red" onClick={toCheckout} disabled={going}>{going ? 'お支払い画面を開いています…' : 'お支払いへ進む'}</button>
            {payError && <p className="album-pay-error">{payError}</p>}
            <p className="album-pay-small">お支払いは、販売者であるWaffoのページで行います。おわると、このページにもどります。</p>
            <button className="btn-link" onClick={() => setSheet(null)} disabled={going}>やめる</button>
          </div>
        </div>
      )}

      {shown && (
        <div className="pic-back album-pics" onClick={(e) => e.target === e.currentTarget && setShown(null)} role="dialog" aria-modal="true" aria-label="アルバムの画像">
          <div className="album-pics-box">
            <p><b>画像を長押しして保存</b>{shown.length > 1 && `（${shown.length}枚）`}</p>
            {shown.map((u, i) => <img key={u} src={u} alt={`アルバム ${i + 1}枚目`} />)}
            <button className="btn btn-gold btn-small" onClick={() => setShown(null)}>閉じる</button>
          </div>
        </div>
      )}
    </div>
  )
}
