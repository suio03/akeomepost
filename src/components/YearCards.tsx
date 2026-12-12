import { useEffect, useState } from 'react'
import { api, errorText, kanjiNudged, markKanjiNudged, ownerKey, shareUrl, track, writerKey } from '../lib/client'
import { KANJI, LIMITS, isKanji } from '../lib/shared'
import { makeKanjiPic } from '../lib/sharePic'
import { PicViewer, ShareIcon, Sheet, lineHref, openOut, usePics, xHref } from './Share'

type Props = {
  post: {
    id: string; name: string; theme: string; season: number; isOwner: boolean
    wish: string | null; cheers: number; cheered: boolean
    kanji: { k: string; n: number }[]; myKanji: string | null
  }
  /** The owner's name with さん, when the post's name gives one. */
  owner: string | null
  flash: (t: string) => void
  reload: () => void | Promise<void>
}

/** Two things on a post that are open before New Year: ことしの一字 (friends sum up the owner's year in one character) and 絵馬 (the owner's wish, which friends cheer). */
export function YearCards(p: Props) {
  return (
    <div className="year-cards">
      <KanjiCard {...p} />
      <EmaCard {...p} />
    </div>
  )
}

function KanjiCard({ post, owner, flash, reload }: Props) {
  const [busy, setBusy] = useState(false)
  const [again, setAgain] = useState(false)
  const [own, setOwn] = useState('')
  /** Owner: the character about to be taken off the board. */
  const [drop, setDrop] = useState<string | null>(null)
  const year = post.season - 1
  const total = post.kanji.reduce((s, x) => s + x.n, 0)
  const top = post.kanji[0]

  async function pick(kanji: string) {
    if (busy) return
    setBusy(true)
    try {
      await api(`/p/${post.id}/kanji`, { body: { w: writerKey(), kanji } })
      track('kanji_picked', { kanji, changed: !!post.myKanji, typed: !(KANJI as readonly string[]).includes(kanji) })
      await reload()
      setAgain(false)
      setOwn('')
    } catch (e) {
      flash(errorText(e))
    }
    setBusy(false)
  }
  async function remove(kanji: string) {
    if (busy) return
    setBusy(true)
    try {
      await api(`/p/${post.id}/settings`, { body: { k: ownerKey(post.id), dropKanji: kanji } })
      track('kanji_removed')
      await reload()
      setDrop(null)
    } catch (e) {
      flash(errorText(e))
    }
    setBusy(false)
  }

  if (!post.isOwner && (!post.myKanji || again)) {
    return (
      <section className="year-card">
        <h2>{owner ?? 'このポストの持ち主'}の{year}年を、漢字ひと文字で</h2>
        <p className="year-sub">タップするだけ。えらんだ字は、だれがえらんだか分からない形で届きます。</p>
        <div className="kanji-grid">
          {KANJI.map((k) => (
            <button type="button" key={k} disabled={busy} aria-pressed={post.myKanji === k} onClick={() => pick(k)}>
              {k}
            </button>
          ))}
        </div>
        <form
          className="kanji-own"
          onSubmit={(e) => {
            e.preventDefault()
            const k = own.trim()
            if (isKanji(k)) pick(k)
            else flash('漢字ひと文字で入れてください。使えない字もあります。')
          }}
        >
          <label htmlFor="kanji-own">ほかの字にする</label>
          <input id="kanji-own" className="input" value={own} placeholder="漢字1字" autoComplete="off" onChange={(e) => setOwn(e.target.value)} />
          <button className="btn btn-gold btn-small" disabled={busy || !own.trim()}>この字にする</button>
        </form>
      </section>
    )
  }

  return (
    <section className="year-card">
      <h2>{post.isOwner ? `友だちがえらんだ、あなたの${year}年` : `みんながえらんだ、${owner ?? '持ち主'}の${year}年`}</h2>
      {top ? (
        <>
          <div className="kanji-top">
            <span className="kanji-seal">{top.k}</span>
            <p>
              <b>{total}人</b>がえらびました
              {!post.isOwner && post.myKanji && <><br />あなたの一字は「{post.myKanji}」</>}
            </p>
          </div>
          {post.isOwner ? (
            <>
              <ul className="kanji-tally">
                {post.kanji.map((x) => (
                  <li key={x.k}>
                    <button type="button" aria-pressed={drop === x.k} aria-label={`${x.k} ${x.n}人`} onClick={() => setDrop(drop === x.k ? null : x.k)}>
                      <b>{x.k}</b>{x.n}
                    </button>
                  </li>
                ))}
              </ul>
              {drop ? (
                <button type="button" className="btn btn-ghost btn-small kanji-drop" disabled={busy} onClick={() => remove(drop)}>
                  「{drop}」を消す
                </button>
              ) : (
                <p className="year-sub kanji-hint">気になる字は、タップして消せます。</p>
              )}
              <KanjiSend post={post} />
            </>
          ) : post.kanji.length > 1 && (
            <ul className="kanji-tally">
              {post.kanji.map((x) => (
                <li key={x.k}><span><b>{x.k}</b>{x.n}</span></li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="year-sub">まだ届いていません。友だちがえらぶと、元旦を待たずにここへふえていきます。</p>
      )}
      {!post.isOwner && (
        <button type="button" className="btn-link year-link" onClick={() => setAgain(true)}>
          えらびなおす
        </button>
      )}
    </section>
  )
}

/**
 * Owner: show the character friends picked. The picture is for stories; LINE and X take words and the link. Every way
 * leads back to this post, where whoever sees it can pick a character too (and so finds the post to write in).
 */
/** Votes before the owner is asked, unprompted, to show the character. */
const NUDGE_AT = 3

function KanjiSend({ post }: { post: Props['post'] }) {
  const pics = usePics()
  const top = post.kanji[0]
  const total = post.kanji.reduce((s, x) => s + x.n, 0)
  /** The ask, with the picture once it is drawn. */
  const [ask, setAsk] = useState<{ url: string | null } | null>(null)
  const id = `kanji:${post.id}:${post.theme}:${post.kanji.slice(0, 6).map((x) => x.k + x.n).join(',')}`
  const make = () => makeKanjiPic({ id: post.id, theme: post.theme, season: post.season, kanji: post.kanji })

  // Once enough friends have picked, and again whenever another character comes out on top: ask to show it, with the picture.
  useEffect(() => {
    if (!top || total < NUDGE_AT || kanjiNudged(post.id).includes(top.k)) return
    let url: string | null = null
    let gone = false
    const t = setTimeout(() => {
      // Another sheet (a reward, the look picker) is open: ask on a later visit.
      if (document.querySelector('.modal-back, .pic-back')) return
      markKanjiNudged(post.id, top.k)
      track('share_prompt_shown', { at: 'kanji', kanji: top.k, n: total })
      setAsk({ url: null })
      pics.load(id, make).then((b) => {
        if (gone) return
        url = URL.createObjectURL(b)
        setAsk((a) => (a ? { url } : a))
      }, () => {})
    }, 1500)
    return () => {
      gone = true
      clearTimeout(t)
      if (url) URL.revokeObjectURL(url)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id, top?.k, total >= NUDGE_AT])

  if (!top) return null
  const year = post.season - 1
  const text = `友だちがえらんだ、わたしの${year}年の漢字は「${top.k}」でした（${total}人）。あなたなら何の字にする？`
  const link = (via: string) => shareUrl(post.id, via, 'kanji')
  const prepare = () => pics.prepare(id, make)
  const send = (via: string, url: string) => {
    track('kanji_shared', { via, kanji: top.k })
    openOut(url)
  }
  const story = () => {
    track('kanji_shared', { via: 'instagram', kanji: top.k })
    pics.share('kanji', id, make, { via: 'instagram', file: `akeomepost-${post.id}-kanji.png`, link: link('instagram') })
  }
  const fromAsk = (via: string) => {
    track('share_prompt_clicked', { at: 'kanji', via })
    setAsk(null)
  }
  return (
    <div className="kanji-send">
      <p className="year-sub">この字を見せて、みんなにもえらんでもらおう</p>
      <div className="kanji-send-row">
        <button
          type="button"
          className="btn btn-ig btn-small"
          onPointerEnter={prepare}
          onTouchStart={prepare}
          disabled={pics.busy === 'kanji'}
          onClick={story}
        >
          <span className="sh-ic">{ShareIcon.instagram}</span>
          {pics.busy === 'kanji' ? 'つくっています…' : 'ストーリー'}
        </button>
        <button type="button" className="btn btn-green btn-small" onClick={() => send('line', lineHref(text, link('line')))}>
          <span className="sh-ic">{ShareIcon.line}</span>LINE
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => send('x', xHref(text, link('x')))}>
          X
        </button>
      </div>
      {ask && (
        <Sheet title="一字が、決まってきたよ" onClose={() => setAsk(null)}>
          <p className="muted nudge-why">
            友だちがえらんだのは「<b>{top.k}</b>」（{total}人）。ストーリーに出すと、見た人もあなたの一字をえらべます。
          </p>
          <div className="nudge-pic">{ask.url ? <img src={ask.url} alt={`わたしの${year}年の一字「${top.k}」`} /> : <span>つくっています…</span>}</div>
          <button type="button" className="btn btn-ig nudge-main" onClick={() => { fromAsk('instagram'); story() }}>
            <span className="sh-ic">{ShareIcon.instagram}</span>ストーリーに投稿する
          </button>
          <button type="button" className="btn btn-green nudge-main" onClick={() => { fromAsk('line'); send('line', lineHref(text, link('line'))) }}>
            <span className="sh-ic">{ShareIcon.line}</span>LINEで見せる
          </button>
          <button type="button" className="btn-link reward-later" onClick={() => setAsk(null)}>
            あとで
          </button>
        </Sheet>
      )}
      {pics.shown && <PicViewer shown={pics.shown} post={post} onClose={pics.close} />}
    </div>
  )
}

function EmaCard({ post, owner, flash, reload }: Props) {
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(post.wish ?? '')

  async function save(wish: string) {
    if (busy) return
    setBusy(true)
    try {
      await api(`/p/${post.id}/settings`, { body: { k: ownerKey(post.id), wish } })
      if (wish) track('wish_set')
      await reload()
      setEditing(false)
      flash(wish ? '絵馬をかけました' : '絵馬をはずしました')
    } catch (e) {
      flash(errorText(e))
    }
    setBusy(false)
  }
  async function cheer() {
    if (busy || post.cheered) return
    setBusy(true)
    try {
      await api(`/p/${post.id}/cheer`, { body: { w: writerKey() } })
      track('wish_cheered')
      await reload()
    } catch (e) {
      flash(errorText(e))
    }
    setBusy(false)
  }

  if (post.isOwner && (!post.wish || editing)) {
    return (
      <section className="year-card">
        <h2>絵馬に、{post.season}年の願いごとを</h2>
        <p className="year-sub">ポストにかけておくと、友だちが「応援」を押せます。書き直すと応援は0にもどります。</p>
        <form
          className="ema-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim()) save(text)
          }}
        >
          <input
            className="input"
            value={text}
            maxLength={LIMITS.wish}
            placeholder="例：第一志望に合格する"
            aria-label="願いごと"
            onChange={(e) => setText(e.target.value)}
          />
          <button className="btn btn-gold" disabled={busy || !text.trim()}>絵馬をかける</button>
        </form>
        {editing && (
          <div className="year-row">
            <button type="button" className="btn-link year-link" onClick={() => setEditing(false)}>やめる</button>
            <button type="button" className="btn-link year-link" onClick={() => save('')}>絵馬をはずす</button>
          </div>
        )}
      </section>
    )
  }
  if (!post.wish) return null

  return (
    <section className="year-card">
      <h2>{post.isOwner ? `あなたの${post.season}年の願いごと` : `${owner ?? '持ち主'}の${post.season}年の願いごと`}</h2>
      <div className="ema-hang">
        <div className="ema">
          <span className="ema-cord" aria-hidden="true" />
          <p>{post.wish}</p>
        </div>
      </div>
      {post.isOwner ? (
        <>
          <p className="year-sub">{post.cheers > 0 ? <><b>{post.cheers}人</b>が応援しています</> : '友だちが応援すると、ここに人数が出ます。'}</p>
          <button type="button" className="btn-link year-link" onClick={() => { setText(post.wish ?? ''); setEditing(true) }}>
            書き直す
          </button>
        </>
      ) : (
        <button type="button" className={`btn ${post.cheered ? 'btn-ghost' : 'btn-red'} ema-cheer`} disabled={busy || post.cheered} onClick={cheer}>
          {post.cheered ? `応援しました（${post.cheers}人）` : post.cheers > 0 ? `応援する（${post.cheers}人）` : '応援する'}
        </button>
      )}
    </section>
  )
}
