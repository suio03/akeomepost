// 年賀状アルバム: everything a post received, on one page the owner can keep: print it (or save it as a PDF) or save it as
// pictures. Owner only. Letters still sealed are not in it.
import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { seo } from '../components/Chrome'
import { CardFace } from '../components/CardFace'
import { ApiError, ERRORS, IN_APP_NAME, SITE_URL, api, errorText, externalUrl, imageUrl, inAppBrowser, ownerKey, rememberOwned, savePictures, track, type InApp } from '../lib/client'
import { etoOf } from '../lib/shared'
import { makeAlbumPics } from '../lib/albumPic'

type Letter = { id: number; from: string; sticker: string; greet: string | null; tone: string | null; design: string | null; opened: boolean; body: string | null; image: string | null }
type Post = {
  id: string; name: string; theme: string; season: number; isOwner: boolean
  letters: Letter[]; wish: string | null; cheers: number; kanji: { k: string; n: number }[]
}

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
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [shown, setShown] = useState<string[] | null>(null)
  const [inApp, setInApp] = useState<InApp>(null)
  const pics = useRef<Promise<Blob[]> | null>(null)
  const hashKey = useRef<string | null>(null)

  useEffect(() => {
    setInApp(inAppBrowser())
    // Like the post page, /p/<id>/album#k=<key> carries the owner's key into another browser.
    // Kept in a ref: the effect can run twice, and the second run no longer finds the key in the address bar.
    hashKey.current ??= window.location.hash.match(/k=([a-z0-9]{16,48})/)?.[1] ?? null
    const fromHash = hashKey.current
    if (fromHash) history.replaceState(null, '', window.location.pathname)
    const k = fromHash ?? ownerKey(id)
    if (!k) return setError('owner')
    api<Post>(`/p/${id}?k=${k}`)
      .then((p) => {
        if (!p.isOwner) return setError('owner')
        if (fromHash) rememberOwned(id, k, p.name)
        setKey(k)
        setPost(p)
        track('album_opened', { letters: p.letters.filter((l) => l.opened).length })
      })
      .catch((e) => setError(e instanceof ApiError && e.status === 404 ? 'gone' : errorText(e)))
  }, [id])
  useEffect(() => () => shown?.forEach((u) => URL.revokeObjectURL(u)), [shown])

  if (error) {
    return (
      <div className="narrow loading">
        <h1>{error === 'owner' ? 'アルバムは持ち主だけが見られます' : error === 'gone' ? 'ポストが見つかりません' : 'うまく読みこめませんでした'}</h1>
        <p>{error === 'owner' ? 'ポストをつくったブラウザで開くか、持ち主用リンクでポストを開いてからお試しください。' : error === 'gone' ? ERRORS.not_found : error}</p>
        <Link to="/p/$id" params={{ id }} className="btn btn-red">ポストへ</Link>
      </div>
    )
  }
  if (!post || !key) return <div className="narrow loading">読みこんでいます…</div>

  const letters = post.letters.filter((l) => l.opened)
  const sealed = post.letters.length - letters.length
  const total = post.kanji.reduce((s, x) => s + x.n, 0)

  async function saveImages() {
    if (busy || !post || !key) return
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
    <div className="album">
      <div className="album-bar no-print">
        <Link to="/p/$id" params={{ id }} className="album-back">← ポストへもどる</Link>
        <div className="album-actions">
          <button className="btn btn-gold" onClick={saveImages} disabled={!!busy || letters.length === 0}>画像で保存</button>
          <button
            className="btn btn-red"
            disabled={letters.length === 0}
            onClick={() => {
              track('album_printed')
              window.print()
            }}
          >
            印刷・PDFで保存
          </button>
        </div>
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
