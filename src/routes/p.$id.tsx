import { Link, createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Twinkle, seo } from '../components/Chrome'
import { Hagaki } from '../components/Hagaki'
import { Sticker } from '../components/Sticker'
import { CreateForm } from '../components/CreateForm'
import { PicViewer, ResultShare, SharePanel, Sheet, ShareIcon, copyText, inviteText, lineHref, openOut, useSharePic } from '../components/Share'
import {
  IN_APP_NAME, api, errorText, externalUrl, forgetOwned, forgetWritten, inAppBrowser, lastFrom, linkReply, owned, ownerKey, ownerUrl, postUrl,
  rememberOwned, rememberWritten, saveFrom, track, writerKey, type InApp,
} from '../lib/client'
import { LIMITS, STICKERS, STICKER_ART, etoOf, isSticker, isUnlocked, lateLine, matsuEnd } from '../lib/shared'

type Letter = {
  id: number; from: string; sticker: string; mine: boolean; opened: boolean; body: string | null
  /** Owner only: the writer's own post, if they shared it, and whether this browser already wrote back. */
  replyPost: string | null; replied: boolean
}
type MyLetter = { id: number; from: string; sticker: string; body: string; opened: boolean; replyPost: string | null }
type Post = {
  id: string; name: string; theme: string; season: number; closed: boolean; isOwner: boolean
  unlockAt: number; deleteAt: number; now: number
  letters: Letter[]; myLetter: MyLetter | null
}
type Opened = { id: number; from: string; sticker: string; body: string }
type Modal =
  | { kind: 'write' }
  | { kind: 'mine' }
  | { kind: 'open'; letter: Opened }
  | { kind: 'report' }
  | { kind: 'share' }
  | null

export const Route = createFileRoute('/p/$id')({
  // new: just created. from: the visitor's own post they came from to write back (返事).
  validateSearch: (s: Record<string, unknown>) =>
    ({
      new: s.new ? 1 : undefined,
      from: typeof s.from === 'string' && /^[a-z0-9]{8}$/.test(s.from) ? s.from : undefined,
    }) as { new?: number; from?: string },
  head: () =>
    seo({
      title: 'あけおめポストに年賀状を届けよう',
      description: 'ひとこと年賀状を書いて投函しよう。1月1日0時まで封をしたまま届きます。登録不要・無料。',
      path: '/p',
      noindex: true,
    }),
  ssr: false,
  component: PostPage,
})

const PAINT = ['c1', 'c2', 'c3', 'c2', 'c1', 'c3']
const SWING_MS = 950
const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const NO_POST: Post = {
  id: '', name: '', theme: 'frost', season: 0, closed: false, isOwner: false, unlockAt: 0, deleteAt: 0, now: 0, letters: [], myLetter: null,
}

function PostPage() {
  const { id } = Route.useParams()
  const search = Route.useSearch()
  const [post, setPost] = useState<Post | null>(null)
  const [skew, setSkew] = useState(0)
  const [error, setError] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [toast, setToast] = useState('')
  const [justWrote, setJustWrote] = useState(false)
  const [opening, setOpening] = useState<number | null>(null)
  const [inApp, setInApp] = useState<InApp>(null)
  const [, tick] = useState(0)
  const pic = useSharePic(post ?? NO_POST)
  useEffect(() => setInApp(inAppBrowser()), [])

  const flash = useCallback((t: string) => {
    setToast(t)
    window.setTimeout(() => setToast(''), 2600)
  }, [])

  const load = useCallback(async () => {
    const k = ownerKey(id)
    const qs = new URLSearchParams({ w: writerKey() })
    if (k) qs.set('k', k)
    try {
      const p = await api<Post>(`/p/${id}?${qs}`)
      setPost(p)
      setSkew(p.now - Date.now())
      if (p.isOwner && k) rememberOwned(id, k, p.name)
    } catch (e) {
      setError(errorText(e))
    }
  }, [id])

  useEffect(() => {
    // Owner link: /p/<id>#k=<key> saves the key in this browser, then drops it from the address bar.
    const m = window.location.hash.match(/k=([a-z0-9]{16,48})/)
    if (m) {
      rememberOwned(id, m[1], '')
      history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    load()
  }, [id, load])

  // Countdown: redraw every 30 s, and reload the moment the post unlocks.
  const unlocked = post ? Date.now() + skew >= post.unlockAt : false
  useEffect(() => {
    if (!post) return
    const t = window.setInterval(() => {
      tick((n) => n + 1)
      if (!unlocked && Date.now() + skew >= post.unlockAt) load()
    }, 30_000)
    return () => window.clearInterval(t)
  }, [post, skew, unlocked, load])

  if (error) {
    return (
      <div className="narrow loading">
        <h1>ポストが見つかりません</h1>
        <p>{error}</p>
        <Link to="/" className="btn btn-red">
          自分のあけおめポストをつくる
        </Link>
      </div>
    )
  }
  if (!post) return <div className="cal-page"><div className="loading">ポストを開けています…</div></div>

  const link = postUrl(post.id)
  const count = post.letters.length
  const unopened = post.letters.filter((l) => !l.opened)
  const canWrite = !post.isOwner && !post.myLetter && !post.closed && count < LIMITS.lettersPerPost

  async function openLetter(l: Letter) {
    if (!post) return
    if (!unlocked) {
      flash(`${post.season}年1月1日0時になったら開けられます。もう少しだけ待ってね。`)
      return
    }
    if (opening !== null) return
    if (l.opened && l.body) {
      setModal({ kind: 'open', letter: { id: l.id, from: l.from, sticker: l.sticker, body: l.body } })
      return
    }
    // The card swings open while the letter is fetched; the letter shows once both are done.
    setOpening(l.id)
    try {
      const [r] = await Promise.all([
        api<{ letter: Opened }>(`/p/${post.id}/open`, { body: { k: ownerKey(post.id), letter: l.id } }),
        sleep(reducedMotion() ? 0 : SWING_MS),
      ])
      track('letter_opened')
      setModal({ kind: 'open', letter: r.letter })
      await load()
    } catch (e) {
      flash(errorText(e))
    }
    setOpening(null)
  }

  function clickLetter(l: Letter | null) {
    if (!post) return
    if (post.isOwner) {
      if (l) return openLetter(l)
      return flash('まだ空いています。リンクを送って、年賀状を集めよう。')
    }
    if (l?.mine) return setModal({ kind: 'mine' })
    if (l) return flash(`${l.from}さんの年賀状です。中身を読めるのは、ポストの持ち主と書いた本人だけです。`)
    if (post.myLetter) return flash('このポストにはもう出しています。あなたの年賀状は書き直せます。')
    if (post.closed) return flash('このポストは受付を終了しました。')
    setModal({ kind: 'write' })
  }

  // Always show some empty slots so the wall looks like it is waiting for more.
  // Whole rows of 12 fill both the 6-column (desktop) and 4-column (phone) grid.
  const slots = Math.max(12, Math.ceil((count + (post.closed ? 0 : 1)) / 12) * 12)
  const empties = Array.from({ length: slots - count })

  return (
    <div className="cal-page" data-theme={post.theme}>
      <Twinkle count={30} />
      <div className="wrap">
        <div className="cal-head">
          <div className="kicker">
            {post.isOwner ? 'あなたのあけおめポスト' : `${post.season}年 ${etoOf(post.season)}年の年賀状`}
          </div>
          <h1>{post.name}</h1>
          <p>
            {post.isOwner
              ? unlocked
                ? '元旦になりました。届いた年賀状を1通ずつ開けてみよう。'
                : '友だちの年賀状がここに届きます。1月1日0時（日本時間）になったら、まとめて開けられます。'
              : post.myLetter
                ? unlocked
                  ? post.myLetter.opened ? '持ち主があなたの年賀状を開けました。' : '元旦になりました。あなたの年賀状は、持ち主がいつでも開けられます。'
                  : '年賀状は元旦まで封をしたまま届きます。'
                : unlocked
                  ? post.closed ? '元旦になりました。' : `${lateLine(post.season)}投函すると、すぐ持ち主に届きます。`
                  : `ひとこと年賀状を書いて投函しよう。${post.season}年1月1日0時まで封をしたまま届きます。`}
          </p>
          <div className="stats">
            <span className="chip">{count}通 届いています</span>
            {post.isOwner && unlocked && count > 0 && <span className="chip">開封 {count - unopened.length}/{count}</span>}
          </div>
          {!unlocked && <Countdown target={post.unlockAt} skew={skew} />}
        </div>

        {post.isOwner && inApp && <InAppNotice app={inApp} id={post.id} flash={flash} />}

        {!post.isOwner && post.myLetter && (
          <ReplyPrompt
            post={post}
            letter={
              search.from && search.from !== post.id && ownerKey(search.from)
                ? { ...post.myLetter, replyPost: post.myLetter.replyPost ?? search.from }
                : post.myLetter
            }
            justWrote={justWrote}
            flash={flash}
            reload={load}
          />
        )}

        {!post.isOwner && post.closed && !post.myLetter && (
          <div className="notice">
            <h2>受付は終了しました</h2>
            <p className="muted" style={{ margin: 0 }}>このポストはもう年賀状を受け付けていません。</p>
          </div>
        )}

        {post.isOwner && !unlocked && (
          <div className="send-card">
            <h2>リンクを送って、年賀状を集めよう</h2>
            <SharePanel post={post} who="owner" flash={flash} pic={pic} />
          </div>
        )}

        {post.isOwner && search.new && count === 0 && (
          <div className="notice onboard">
            <h2>ポストができました 📮</h2>
            <p>
              リンクを送ったら、<b>持ち主用リンク</b>も保存しておこう。別のスマホやLINEアプリの中で開くとき、これがないとポストを開けません。メモやLINEの「自分だけ」のトークに貼っておくと安心です。
            </p>
            <button type="button" className="btn btn-gold btn-small" onClick={() => copyOwner(post.id, flash)}>
              持ち主用リンクをコピー
            </button>
          </div>
        )}

        {post.isOwner && <OwnerReplies postId={post.id} letters={post.letters} />}

        <Cabinet
          plaque={`${post.season}年 元旦`}
          hint={
            post.isOwner
              ? unlocked
                ? unopened.length ? 'タップして開封' : 'ぜんぶ開けました'
                : '元旦まで封をしています'
              : canWrite
                ? '空いているところに投函'
                : 'あなたの年賀状は金色の枠'
          }
        >
          {post.letters.map((l, i) => (
            <Envelope
              key={l.id}
              l={l}
              paint={PAINT[i % 6]}
              isOwner={post.isOwner}
              ready={post.isOwner && unlocked && !l.opened}
              opening={opening === l.id}
              onClick={() => clickLetter(l)}
            />
          ))}
          {empties.map((_, i) => (
            <EmptySlot key={`e${i}`} plus={canWrite && i === 0} onClick={() => clickLetter(null)} />
          ))}
        </Cabinet>

        {!post.isOwner && (
          <div className="cal-actions">
            {canWrite && (
              <button className="btn btn-gold" onClick={() => setModal({ kind: 'write' })}>
                年賀状を書く
              </button>
            )}
            {post.myLetter && (
              <button className="btn btn-gold" onClick={() => setModal({ kind: 'mine' })}>
                {post.myLetter.opened ? '自分の年賀状を見る' : '自分の年賀状を直す'}
              </button>
            )}
            <button className="btn btn-ghost" onClick={() => setModal({ kind: 'share' })}>
              シェア
            </button>
          </div>
        )}

        {/* Owner on a phone: sending the link stays in reach while looking over the cards. */}
        {post.isOwner && !unlocked && (
          <div className="cal-actions owner-bar">
            <button
              type="button"
              className="btn btn-green"
              onClick={() => { track('link_shared', { from: 'owner_bar', via: 'line' }); openOut(lineHref(inviteText(post), link)) }}
            >
              <span className="sh-ic">{ShareIcon.line}</span>LINEで送る
            </button>
            <button className="btn btn-gold" onClick={() => { pic.prepare('invite'); setModal({ kind: 'share' }) }}>
              ほかのSNS
            </button>
          </div>
        )}

        {post.isOwner && unlocked && unopened.length > 0 && (
          <div className="cal-actions">
            <button className="btn btn-gold" disabled={opening !== null} onClick={() => openLetter(unopened[0])}>
              次の1通を開ける（のこり{unopened.length}通）
            </button>
          </div>
        )}

        {post.isOwner && !unlocked && <ReminderCard post={post} />}
        {post.isOwner && unlocked && <ResultShare post={post} opened={count - unopened.length} pic={pic} flash={flash} />}
        {post.isOwner && unlocked && !post.closed && Date.now() < matsuEnd(post.season) && (
          <div className="send-card">
            <h2>1月7日までは、まだ間に合います</h2>
            <p className="muted" style={{ color: 'rgba(255,255,255,0.78)' }}>松の内のあいだは年賀状。まだ書いていない友だちにもリンクを送ろう。届いた年賀状はすぐ開けられます。</p>
            <SharePanel post={post} who="owner" flash={flash} pic={pic} />
          </div>
        )}
        {post.isOwner && <OwnerTools post={post} flash={flash} reload={load} />}

        {!post.isOwner && (
          <div id="own" style={{ maxWidth: 520, margin: '40px auto 0' }}>
            <CreateForm
              placement="post"
              replyTo={post.myLetter && !post.myLetter.replyPost ? post.id : undefined}
              initialName={post.myLetter ? `${post.myLetter.from}のあけおめポスト` : ''}
            />
          </div>
        )}

        <div className="report-line">
          {post.isOwner ? (
            <Link to="/my" style={{ color: 'inherit' }}>マイポスト一覧</Link>
          ) : (
            <button className="btn-link" onClick={() => setModal({ kind: 'report' })}>
              このポストを報告する
            </button>
          )}
        </div>
      </div>

      {modal?.kind === 'write' && (
        <WriteModal
          post={post}
          onClose={() => setModal(null)}
          onDone={(updated) => {
            setModal(null)
            if (updated) flash('書き直しました')
            else {
              // Writing back from my own post: link it, so the friend sees it as answered.
              const k = search.from && search.from !== post.id ? ownerKey(search.from) : null
              if (k && search.from) {
                linkReply(post.id, search.from, k).then(() => { track('reply_linked', { via: 'reply' }); load() }, () => {})
              }
              setJustWrote(true)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }
            load()
          }}
        />
      )}
      {modal?.kind === 'mine' && post.myLetter && (
        <MineModal
          post={post}
          letter={post.myLetter}
          onClose={() => setModal(null)}
          onEdit={() => setModal({ kind: 'write' })}
          onDeleted={() => {
            setModal(null)
            setJustWrote(false)
            flash('年賀状を取り消しました')
            load()
          }}
        />
      )}
      {modal?.kind === 'open' && (
        <OpenModal
          post={post}
          letter={modal.letter}
          next={unopened.find((l) => l.id !== modal.letter.id) ?? null}
          reply={post.letters.find((l) => l.id === modal.letter.id) ?? null}
          onNext={(l) => { setModal(null); openLetter(l) }}
          onClose={() => { setModal(null); load() }}
        />
      )}
      {modal?.kind === 'report' && <ReportModal post={post} onClose={() => setModal(null)} flash={flash} />}
      {modal?.kind === 'share' && (
        <Sheet title={post.isOwner ? '友だちにリンクを送ろう' : 'このポストをシェア'} onClose={() => setModal(null)}>
          <SharePanel post={post} who={post.isOwner ? 'owner' : 'friend'} flash={flash} pic={pic} />
        </Sheet>
      )}
      {pic.shown && <PicViewer shown={pic.shown} post={post} onClose={pic.close} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function Countdown({ target, skew }: { target: number; skew: number }) {
  const ms = Math.max(0, target - (Date.now() + skew))
  const d = Math.floor(ms / 86400_000)
  const h = Math.floor((ms % 86400_000) / 3600_000)
  const m = Math.floor((ms % 3600_000) / 60_000)
  return (
    <div className="countdown" aria-label={`元旦まであと${d}日${h}時間${m}分`}>
      <span className="cd-label">元旦まで</span>
      <span className="cd-cell"><b>{d}</b>日</span>
      <span className="cd-cell"><b>{h}</b>時間</span>
      <span className="cd-cell"><b>{m}</b>分</span>
    </div>
  )
}

/** The lacquered (or wooden) box the cards sit in; tilts a little toward a mouse pointer. */
function Cabinet({ plaque, hint, children }: { plaque: string; hint: string; children: React.ReactNode }) {
  const cab = useRef<HTMLDivElement>(null)
  const tilt = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cab.current || !matchMedia('(pointer: fine)').matches || reducedMotion()) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    cab.current.style.transform = `rotateX(${(5 - y * 6).toFixed(2)}deg) rotateY(${(x * 7).toFixed(2)}deg)`
  }
  const untilt = () => cab.current?.style.removeProperty('transform')
  return (
    <div className="stage" onMouseMove={tilt} onMouseLeave={untilt}>
      <div className="cab" ref={cab}>
        <div className="cab-top">
          <span className="plaque">{plaque}</span>
          <span className="plaque plaque-hint">{hint}</span>
        </div>
        <div className="doors">{children}</div>
      </div>
    </div>
  )
}

const PLUS = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
)

/** One letter: a 年賀はがき with the sender's sticker as its stamp. Opening swings the card away like a door. */
function Envelope({
  l, paint, isOwner, ready, opening, onClick,
}: { l: Letter; paint: string; isOwner: boolean; ready: boolean; opening: boolean; onClick: () => void }) {
  const open = isOwner && ((l.opened && !!l.body) || opening)
  const cls = ['door', paint, 'filled']
  if (open) cls.push('open')
  else if (ready) cls.push('ready')
  if (l.mine) cls.push('mine')
  const label = `${l.from}さんの年賀状${open ? '（開封済み）' : ready ? '（開封できます）' : '（封をしています）'}`
  const tag = l.mine ? 'あなた' : ready && !opening ? '開けて！' : ''
  return (
    <button type="button" className={cls.join(' ')} onClick={onClick} aria-label={label}>
      <span className="door-in">
        {open && <Sticker s={l.sticker} className="door-stk" decorative />}
      </span>
      <span className="door-leaf">
        <span className="leaf-face leaf-front">
          <Hagaki from={l.from} sticker={l.sticker} />
        </span>
        <span className="leaf-face leaf-back" />
      </span>
      {open && <span className="door-tag from">{l.from}</span>}
      {!open && tag && <span className="door-tag">{tag}</span>}
    </button>
  )
}

function EmptySlot({ plus, onClick }: { plus: boolean; onClick: () => void }) {
  return (
    <button type="button" className="door empty" onClick={onClick} aria-label={plus ? '空き。ここに年賀状を投函する' : '空き'}>
      <span className="door-in">
        {plus && <span className="door-plus">{PLUS}</span>}
        {plus && <span className="door-hint">投函する</span>}
      </span>
    </button>
  )
}

/** Owner: one reminder at 00:00 on New Year's Day in their own calendar app. */
function ReminderCard({ post }: { post: Post }) {
  const [added, setAdded] = useState(false)
  useEffect(() => {
    try {
      setAdded(!!JSON.parse(localStorage.getItem('ap_remind') || '{}')[post.id])
    } catch {}
  }, [post.id])
  const android = /Android/i.test(navigator.userAgent)
  const day = `${post.season}0101`
  const href = android
    ? 'https://calendar.google.com/calendar/render?' +
      new URLSearchParams({
        action: 'TEMPLATE',
        text: `あけおめポストを開ける：${post.name}`,
        dates: `${day}T000000/${day}T001500`,
        ctz: 'Asia/Tokyo',
        details: `届いた年賀状が開けられるようになりました。\n${postUrl(post.id)}`,
      })
    : `/p/${post.id}/reminder.ics`
  return (
    <div className="remind-card">
      <Sticker s="hatsuhinode" className="remind-stk" decorative />
      <div className="remind-copy">
        <h2>{added ? 'リマインダーを追加しました' : '元日0時にお知らせ'}</h2>
        <p>
          {added
            ? '1月1日0時にカレンダーアプリがお知らせします。'
            : 'スマホのカレンダーに、1月1日0時の「開封の時間」を入れておけます。'}
        </p>
      </div>
      <a
        className={`btn btn-small ${added ? 'btn-ghost' : 'btn-gold'}`}
        href={href}
        target={android ? '_blank' : undefined}
        rel="noopener"
        onClick={() => {
          track('reminder_added', { via: android ? 'google' : 'ics' })
          try {
            const m = JSON.parse(localStorage.getItem('ap_remind') || '{}')
            m[post.id] = 1
            localStorage.setItem('ap_remind', JSON.stringify(m))
          } catch {}
          window.setTimeout(() => setAdded(true), 800)
        }}
      >
        {added ? 'もう一度追加' : 'カレンダーに追加'}
      </a>
    </div>
  )
}

/**
 * Friend, after writing: 年賀状 are answered. Their own post lets this post's owner write back,
 * so it is one tap away, with the name already filled in.
 */
function ReplyPrompt({
  post, letter, justWrote, flash, reload,
}: { post: Post; letter: MyLetter; justWrote: boolean; flash: (t: string) => void; reload: () => void }) {
  const [mine, setMine] = useState<{ id: string; k: string; name: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const latest = Object.entries(owned())
      .filter(([pid]) => pid !== post.id)
      .sort((a, b) => b[1].at - a[1].at)[0]
    setMine(latest ? { id: latest[0], k: latest[1].k, name: latest[1].name } : null)
  }, [post.id])

  const sealed = isUnlocked(post.season)
    ? 'ポストの持ち主がすぐに開けられます。開封されるまでは書き直せます。'
    : `${post.season}年1月1日0時にポストの持ち主が開けます。元旦までは何度でも書き直せます。`
  if (letter.replyPost) {
    if (!justWrote) return null
    return (
      <div className="notice">
        <h2>年賀状を投函しました 💌</h2>
        <p className="muted">{sealed}</p>
        <p className="muted" style={{ margin: 0 }}>あなたのポストのことも、持ち主に知らせてあります。</p>
        <Link to="/p/$id" params={{ id: letter.replyPost }} className="btn btn-ghost btn-small" style={{ marginTop: 12 }}>
          自分のポストにもどる
        </Link>
      </div>
    )
  }

  async function share() {
    if (!mine) return
    setBusy(true)
    try {
      await linkReply(post.id, mine.id, mine.k)
      track('reply_linked', { via: 'existing' })
      flash('あなたのポストを知らせました')
      reload()
    } catch (e) {
      flash(errorText(e))
    }
    setBusy(false)
  }

  return (
    <div className="notice reply-prompt">
      <h2>{justWrote ? '年賀状を投函しました 💌' : '返事の年賀状をもらおう'}</h2>
      {justWrote && <p className="muted">{sealed}</p>}
      <p className="reply-why">
        年賀状は、もらったら返すもの。{mine ? 'あなたのポストを知らせると' : 'あなたもポストをつくると'}
        、持ち主に知らせが届いて<b>返事の年賀状</b>をもらえます。
      </p>
      {mine ? (
        <div className="reply-row">
          <button type="button" className="btn btn-red" disabled={busy} onClick={share}>
            「{mine.name || 'あなたのポスト'}」を知らせる
          </button>
          <a href="#own" className="btn-link" onClick={() => track('cta_own_post', { from: 'after_letter' })}>
            新しくつくる
          </a>
        </div>
      ) : (
        <CreateForm
          placement="after_letter"
          compact
          replyTo={post.id}
          initialName={`${letter.from}のあけおめポスト`}
          submitLabel="ポストをつくって知らせる"
        />
      )}
    </div>
  )
}

/** Owner: friends who shared their own post. Writing back is the custom; this keeps track of who is left. */
function OwnerReplies({ postId, letters }: { postId: string; letters: Letter[] }) {
  const rows = letters.filter((l) => l.replyPost)
  if (!rows.length) return null
  const left = rows.filter((l) => !l.replied).length
  return (
    <div className="notice replies">
      <h2>{left ? `返事を書こう（あと${left}人）` : '返事をぜんぶ書きました'}</h2>
      <p className="muted">この友だちもポストをつくりました。年賀状のお返しを届けよう。</p>
      <ul>
        {rows.map((l) => (
          <li key={l.id}>
            <Sticker s={l.sticker} className="reply-stk" decorative />
            <span className="reply-name">{l.from}さん</span>
            {l.replied ? (
              <span className="reply-done">返事ずみ</span>
            ) : (
              <Link
                to="/p/$id"
                params={{ id: l.replyPost! }}
                search={{ from: postId }}
                className="btn btn-gold btn-small"
                onClick={() => track('reply_clicked', { from: 'list' })}
              >
                返事を書く
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function copyOwner(id: string, flash: (t: string) => void) {
  const k = ownerKey(id)
  if (!k) return
  copyText(ownerUrl(id, k)).then(() => flash('持ち主用リンクをコピーしました。人には送らないでね。'))
  track('owner_link_copied')
}

/**
 * Inside LINE, Instagram or TikTok the page has its own storage: the post is remembered only in that app.
 * Ask the owner to keep the owner link, and from LINE offer to reopen it in the phone's browser.
 */
function InAppNotice({ app, id, flash }: { app: Exclude<InApp, null>; id: string; flash: (t: string) => void }) {
  const k = ownerKey(id)
  if (!k) return null
  return (
    <div className="notice inapp">
      <h2>{IN_APP_NAME[app]}の中で開いています</h2>
      <p>
        このままだと、ポストは{IN_APP_NAME[app]}の中にだけ記憶されます。Safari・Chromeでも開けるように、持ち主用リンクを保存しておこう。
      </p>
      <div className="row">
        {app === 'line' && (
          <a className="btn btn-gold btn-small" href={externalUrl(ownerUrl(id, k))} onClick={() => track('open_external')}>
            ブラウザで開く
          </a>
        )}
        <button type="button" className="btn btn-ghost btn-small" onClick={() => copyOwner(id, flash)}>
          持ち主用リンクをコピー
        </button>
      </div>
    </div>
  )
}

function OwnerTools({ post, flash, reload }: { post: Post; flash: (t: string) => void; reload: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const k = ownerKey(post.id)!
  const del = new Date(post.deleteAt)
  return (
    <div className="owner-tools">
      <h2>持ち主用リンク</h2>
      <p>
        <b>別のスマホやパソコン、LINEアプリの中で開くとき</b>に使います。このリンクがあれば誰でも年賀状を開けてしまうので、人には送らないでください。
      </p>
      <div className="row">
        <button className="btn btn-gold btn-small" onClick={() => copyOwner(post.id, flash)}>
          持ち主用リンクをコピー
        </button>
      </div>
      <details className="owner-more">
        <summary>ポストの設定</summary>
        <div className="row">
          <button
            className="btn btn-ghost btn-small"
            onClick={async () => {
              try {
                await api(`/p/${post.id}/settings`, { body: { k, closed: !post.closed } })
                flash(post.closed ? '受付を再開しました' : '受付を終了しました')
                reload()
              } catch (e) {
                flash(errorText(e))
              }
            }}
          >
            {post.closed ? '受付を再開する' : '受付を終了する'}
          </button>
          {!confirmDelete ? (
            <button className="btn btn-ghost btn-small" onClick={() => setConfirmDelete(true)}>
              ポストを削除
            </button>
          ) : (
            <button
              className="btn btn-red btn-small"
              onClick={async () => {
                try {
                  await api(`/p/${post.id}`, { method: 'DELETE', body: { k } })
                  forgetOwned(post.id)
                  window.location.href = '/my'
                } catch (e) {
                  flash(errorText(e))
                }
              }}
            >
              年賀状ごとすべて削除する
            </button>
          )}
        </div>
        <p style={{ marginTop: 14, marginBottom: 0 }}>
          年賀状は{del.getFullYear()}年{del.getMonth() + 1}月{del.getDate()}日ごろに自動で削除されます。残したい年賀状はスクリーンショットで保存してください。
        </p>
      </details>
    </div>
  )
}

function ModalFrame({ children, onClose, sticker }: { children: React.ReactNode; onClose: () => void; sticker?: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${sticker ? ' has-stk' : ''}`} role="dialog" aria-modal="true">
        {sticker && (
          <div className="big-sticker">
            <Sticker s={sticker} />
          </div>
        )}
        <button className="x" onClick={onClose} aria-label="閉じる">
          ×
        </button>
        {children}
      </div>
    </div>
  )
}

function WriteModal({ post, onClose, onDone }: { post: Post; onClose: () => void; onDone: (updated: boolean) => void }) {
  const mine = post.myLetter
  const [from, setFrom] = useState(mine?.from ?? lastFrom())
  const [sticker, setSticker] = useState<string>(mine && isSticker(mine.sticker) ? mine.sticker : STICKERS[0])
  const [body, setBody] = useState(mine?.body ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const r = await api<{ updated?: boolean }>(`/p/${post.id}/letter`, { body: { w: writerKey(), from, sticker, body } })
      saveFrom(from.trim())
      rememberWritten(post.id, post.name)
      track(r.updated ? 'letter_edited' : 'letter_written', { sticker: STICKER_ART[sticker]?.file ?? 'other' })
      onDone(!!r.updated)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }
  return (
    <ModalFrame onClose={onClose}>
      <form onSubmit={submit}>
        <h2>{mine ? '年賀状を書き直す' : `${post.name}に年賀状を書く`}</h2>
        <p className="muted">
          {isUnlocked(post.season)
            ? 'すぐに持ち主に届きます。中身を読めるのは、ポストの持ち主とあなただけ。開封されるまでは書き直せます。'
            : `${post.season}年1月1日0時まで封をしたまま届きます。中身を読めるのは、ポストの持ち主とあなただけ。元旦までは何度でも書き直せます。`}
        </p>
        <div className="field">
          <b>切手（スタンプ）を選ぶ</b>
          <div className="sticker-grid">
            {STICKERS.map((s) => (
              <button type="button" key={s} aria-pressed={sticker === s} onClick={() => setSticker(s)} aria-label={`スタンプ：${STICKER_ART[s]?.name ?? s}`}>
                <Sticker s={s} decorative />
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          メッセージ
          <textarea
            className="input"
            value={body}
            maxLength={LIMITS.body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={'あけましておめでとう！\n昨年はありがとう。今年もよろしくね。'}
            required
          />
          <div className="counter">{body.length}/{LIMITS.body}</div>
        </label>
        <label className="field">
          差出人 <span className="hint">（はがきの表に出ます）</span>
          <input className="input" value={from} maxLength={LIMITS.from} onChange={(e) => setFrom(e.target.value)} placeholder="あなたの名前・ニックネーム" required />
        </label>
        <button className="btn btn-red" style={{ width: '100%' }} disabled={busy}>
          {busy ? '投函しています…' : mine ? 'この内容で書き直す' : '投函する'}
        </button>
        {error && <p className="error">{error}</p>}
      </form>
    </ModalFrame>
  )
}

function MineModal({
  post, letter, onClose, onEdit, onDeleted,
}: { post: Post; letter: MyLetter; onClose: () => void; onEdit: () => void; onDeleted: () => void }) {
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  return (
    <ModalFrame onClose={onClose} sticker={letter.sticker}>
      <p className="modal-kicker">{post.name}へ</p>
      <h2>あなたの年賀状</h2>
      <div className="note-paper">{letter.body}</div>
      <p className="muted">差出人：{letter.from}</p>
      {letter.opened ? (
        <p className="muted">ポストの持ち主がもう開封しました。</p>
      ) : (
        <div className="modal-actions" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-gold btn-small" onClick={onEdit}>
            書き直す
          </button>
          {!confirm ? (
            <button className="btn-link" onClick={() => setConfirm(true)}>
              取り消す
            </button>
          ) : (
            <button
              className="btn-link"
              onClick={async () => {
                try {
                  await api(`/p/${post.id}/letters/${letter.id}`, { method: 'DELETE', body: { w: writerKey() } })
                  forgetWritten(post.id)
                  onDeleted()
                } catch (e) {
                  setError(errorText(e))
                }
              }}
            >
              本当に取り消す
            </button>
          )}
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </ModalFrame>
  )
}

function OpenModal({
  post, letter, next, reply, onNext, onClose,
}: { post: Post; letter: Opened; next: Letter | null; reply: Letter | null; onNext: (l: Letter) => void; onClose: () => void }) {
  const [confirmDel, setConfirmDel] = useState(false)
  const k = ownerKey(post.id)!
  return (
    <ModalFrame onClose={onClose} sticker={letter.sticker}>
      <p className="modal-kicker">謹賀新年</p>
      <h2>{letter.from}さんから</h2>
      <div className="note-paper">{letter.body}</div>
      {reply?.replyPost && !reply.replied && (
        <Link
          to="/p/$id"
          params={{ id: reply.replyPost }}
          search={{ from: post.id }}
          className="btn btn-gold btn-small reply-btn"
          onClick={() => track('reply_clicked', { from: 'letter' })}
        >
          {letter.from}さんに返事を書く
        </Link>
      )}
      <div className="modal-actions" style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
        {next ? (
          <button className="btn btn-red btn-small" onClick={() => onNext(next)}>
            次の1通を開ける
          </button>
        ) : (
          <button className="btn btn-red btn-small" onClick={onClose}>
            閉じる
          </button>
        )}
        {!confirmDel ? (
          <button className="btn-link" onClick={() => setConfirmDel(true)}>
            この年賀状を削除
          </button>
        ) : (
          <button
            className="btn-link"
            onClick={async () => {
              await api(`/p/${post.id}/letters/${letter.id}`, { method: 'DELETE', body: { k } }).catch(() => {})
              onClose()
            }}
          >
            本当に削除する
          </button>
        )}
      </div>
    </ModalFrame>
  )
}

function ReportModal({ post, onClose, flash }: { post: Post; onClose: () => void; flash: (t: string) => void }) {
  const [reason, setReason] = useState('')
  return (
    <ModalFrame onClose={onClose}>
      <h2>このポストを報告する</h2>
      <p className="muted">「{post.name}」の問題を教えてください。複数の人から報告されたポストは非表示になります。</p>
      <textarea className="input" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} placeholder="どんな問題がありますか？" />
      <div style={{ marginTop: 12 }}>
        <button
          className="btn btn-red btn-small"
          onClick={async () => {
            await api(`/p/${post.id}/report`, { body: { reason } }).catch(() => {})
            onClose()
            flash('報告を受け付けました。ありがとうございます。')
          }}
        >
          報告を送る
        </button>
      </div>
    </ModalFrame>
  )
}
