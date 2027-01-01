import { MADE_IN, madeInOf, type MadeIn } from '../lib/madeIn'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Twinkle, seo } from '../components/Chrome'
import { Hagaki } from '../components/Hagaki'
import { Sticker } from '../components/Sticker'
import { CardFace } from '../components/CardFace'
import { OwnerAsk, type OwnerAsking } from '../components/OwnerAsk'
import { CreateForm, SWATCH } from '../components/CreateForm'
import { Questions } from '../components/Questions'
import { YearCards } from '../components/YearCards'
import { type Kuji, drawKuji, kujiOf, kujiText } from '../lib/kuji'
import { GachaRow, GachaShelf, type GachaState } from '../components/Gacha'
import { DmSheet, PicViewer, ResultShare, SharePanel, Sheet, ShareIcon, StorySheet, copyText, igUrl, inviteText, lineHref, openOut, usePics, useSharePic, xHref, lettersStep } from '../components/Share'
import {
  ApiError, ERRORS, markRewardSeen, markSeen, rewardSeen, seenOf, IN_APP_NAME, api, draftCameBack, draftOf, errorText, forgetDraft, saveDraft, sendPatiently, transient, externalUrl, forgetOwned, forgetWritten, imageUrl, inAppBrowser, lastFrom, linkReply, owned, ownerKey, ownerSure, asideKey,
  ownerUrl, postUrl, rememberOwned, savePictures, shareUrl, rememberWritten, saveFrom, track, uploadImage, writerKey, giftOf, giftUrl, groupsSent, markGroupSent, resendDone, markResendDone, markLinkSent, markSendStep, sendStepDue, linkUnsent, reminded, markReminded, type InApp,
  SITE_URL,
} from '../lib/client'
import { SongGift, SongPlayer, type GivenSong, type MySong } from '../components/SongGift'
import { Charm, CharmReveal, OmamoriGift } from '../components/Omamori'
import { PassPay } from '../components/PassPay'
import { EarlyCard, EarlySheet, type EarlyPick, type EarlyState } from '../components/Early'
import { PopupCard } from '../components/PopupCard'
import { CardStill } from '../components/CardStill'
import { KumiCard, QuizCard } from '../components/QuizCard'
import { SpecialDemo } from '../components/SpecialDemo'
import { finaleSeen, LetterSong, MinnaSongCard, SongFinale, type OsongState } from '../components/OwnSongs'
import { DESIGNS, GREETS, LIMITS, REPORT_REASONS, REWARD_THEMES, SPECIAL_STAMPS, THEMES, TONES, STICKERS, STICKER_ART, TOP_STICKERS, bodyLinesOf, etoOf, faceOf, foilOf, isSpecialStamp, isSticker, isUnlocked, lateLine, matsuEnd, OMAMORI, OSONG, SPECIAL, omamoriKind } from '../lib/shared'
import { prepareImage, type Prepared } from '../lib/compressImage'
import { makeArtPic, makeKujiPic } from '../lib/sharePic'

/** 特別版カード after New Year: the song and lines made from the letters the owner picked. */
type Made = {
  status: 'making' | 'done' | 'failed'; reason: string | null; retry: boolean; picks: number[]
  title: string | null; lyrics: string | null; lines: { letter: number; text: string }[]; track: string | null
}
type LineChoices = { letter: number; from: string; lines: string[] }[]

type Letter = {
  id: number; from: string; sticker: string; mine: boolean; opened: boolean; body: string | null
  /** 絵柄面: the greeting and paper colour of the picture side, with the words. Null on older letters (faceOf fills in). */
  greet: string | null; tone: string | null; design: string | null
  /** Owner only: the writer's own post, if they shared it, and whether this browser already wrote back. */
  replyPost: string | null; replied: boolean
  /** Owner and writer only: a picture is inside. `image` is its version, once the owner may see it. */
  hasImage: boolean; image: string | null
  /** 歌の贈りもの, owner only: a song is inside; the song itself once the letter is opened. */
  hasSong?: boolean; song?: GivenSong | null
  /** お守り: the kind of charm the writer hung on this letter (everyone sees it). */
  omamori?: string | null
  /** For the owner of a sealed letter: its length in characters, and whether it may be opened before New Year (早めに読む). */
  len?: number; early?: boolean
}
type MyLetter = { id: number; from: string; sticker: string; greet: string | null; tone: string | null; design: string | null; body: string; opened: boolean; replyPost: string | null; image: string | null; song?: MySong | null; omamori?: string | null }
type Post = {
  id: string; name: string; theme: string; season: number; closed: boolean; isOwner: boolean
  /** When the post was made (ms); given to the owner only. */
  createdAt: number | null
  madeIn: MadeIn | null
  /** Friends only: how many others who wrote here made a post of their own; 0 when fewer than 3. */
  peers: number
  unlockAt: number; seasonEnd: number; now: number
  letters: Letter[]; myLetter: MyLetter | null
  /** 絵馬 and ことしの一字: see YearCards. */
  wish: string | null; cheers: number; cheered: boolean; kanji: { k: string; n: number }[]; myKanji: string | null
  /** 先に出す年賀状: set on a post made for a friend. `waiting`: the friend has not received it yet. `mine`: this visitor is its sender. */
  gift: { waiting: boolean; mine: boolean } | null
  /** 記念切手: how they are sold here (null: not on sale), and whether this visitor has the season's set. */
  pay?: 'test' | 'paypal' | null; payClient?: string; payLive?: boolean; pass?: boolean; passCode?: string
  /** 歌の贈りもの: its price where it is on sale. */
  song?: { yen: number } | null
  /** お守り: its price where it is on sale. */
  omamori?: { yen: number } | null
  /** 特別版カード, for the owner: on sale or bought. `stand`: the letters chosen to stand on the card. */
  gacha?: GachaState
  /** 早めに読む, for the owner before New Year: see EarlyState. */
  early?: EarlyState | null
  special?: { yen: number; paid: boolean; stand: number[] | null; made?: Made | null } | null
  /** The owner's songs after New Year (OwnSongs.tsx): the prices where they are sold, and the songs made. */
  osong?: OsongState
}
type Opened = { id: number; from: string; sticker: string; greet: string | null; tone: string | null; design: string | null; body: string; image: string | null; song?: GivenSong | null; omamori?: string | null }
type Modal =
  | { kind: 'write' }
  | { kind: 'mine' }
  /** `charm`: the letter's お守り is shown first, then the letter. */
  | { kind: 'open'; letter: Opened; charm?: boolean }
  /** Owner, before New Year: the お守り on a sealed letter. */
  | { kind: 'charm'; from: string; charm: string }
  /** Owner, after the last letter is read: what was read, and the song its words can become. */
  | { kind: 'finale' }
  | { kind: 'report' }
  | { kind: 'share' }
  | { kind: 'story'; from: string }
  | { kind: 'dm'; copied: boolean }
  | { kind: 'ownerlink' }
  | { kind: 'notowner' }
  | { kind: 'look' }
  | { kind: 'rename'; from: string }
  | { kind: 'qa' }
  | { kind: 'reward'; id: string }
  | { kind: 'send'; n: 1 | 2 }
  /** 早めに読む: the payment for one letter (its id) or the whole post. */
  | { kind: 'early'; pick: EarlyPick }
  | null

/** Per post, whether the capsule machine stands on top in this visit (see gachaFirst). */
const gachaTop = new Map<string, boolean>()

export const Route = createFileRoute('/p/$id')({
  // new: just created. from: the visitor's own post they came from to write back (返事).
  // gift: the link a sender gave the friend this post was made for (the server picks the receiver's link card by it).
  validateSearch: (s: Record<string, unknown>) =>
    ({
      new: s.new ? 1 : undefined,
      from: typeof s.from === 'string' && /^[a-z0-9]{8}$/.test(s.from) ? s.from : undefined,
      gift: s.gift ? 1 : undefined,
    }) as { new?: number; from?: string; gift?: number },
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
/** Pages open at midnight on New Year's Day load the post again within this time, not all in the same second. */
const UNLOCK_SPREAD_MS = 20_000
const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const NARROW = '(max-width: 600px)'

/** Phone width, known only after mount (the server renders the wide layout). */
function useNarrow() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia(NARROW)
    const on = () => setNarrow(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow
}
const NO_POST: Post = {
  id: '', name: '', theme: 'frost', season: 0, closed: false, isOwner: false, createdAt: null, madeIn: null, peers: 0, unlockAt: 0, seasonEnd: 0, now: 0, letters: [], myLetter: null,
  wish: null, cheers: 0, cheered: false, kanji: [], myKanji: null, gift: null,
}

function PostPage() {
  const { id } = Route.useParams()
  const search = Route.useSearch()
  const [post, setPost] = useState<Post | null>(null)
  const [skew, setSkew] = useState(0)
  const [error, setError] = useState('')
  const [modal, setModal] = useState<Modal>(null)
  const [songGo, setSongGo] = useState(0)
  const [toast, setToast] = useState('')
  const [justWrote, setJustWrote] = useState(false)
  const [opening, setOpening] = useState<number | null>(null)
  const [inApp, setInApp] = useState<InApp>(null)
  // The key in a gift link (/p/<id>?gift=1#g=<key>): the friend receives the post with it.
  const [giftKey, setGiftKey] = useState<string | null>(null)
  const [, tick] = useState(0)
  const pic = useSharePic(post ?? NO_POST)
  const narrow = useNarrow()
  useEffect(() => setInApp(inAppBrowser()), [])
  // An owner who came through Instagram has their friends there: Instagram is the main way to send, LINE the second.
  const igFirst = inApp === 'instagram'
  // A letter started here and never posted: the write button offers to go on with it.
  const [hasDraft, setHasDraft] = useState(false)
  useEffect(() => setHasDraft(!!draftOf(id)), [id, modal])
  // Kinds of group chat the owner already sent the link to from this browser (GroupPicks).
  const [sentGroups, setSentGroups] = useState<string[]>([])
  useEffect(() => setSentGroups(groupsSent(id)), [id])

  // A post whose link this browser never sent (A new post's send step was left with あとで): said on top at every visit.
  const [unsent, setUnsent] = useState(false)
  useEffect(() => {
    const check = () => setUnsent(linkUnsent(id))
    check()
    // Back from LINE after sending.
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [id, modal, sentGroups])

  const flash = useCallback((t: string) => {
    setToast(t)
    window.setTimeout(() => setToast(''), 2600)
  }, [])

  // The owner looking at their own post as a friend sees it: loaded without the owner key, and only to look at.
  const [peek, setPeek] = useState('')
  const peekNow = useRef('')
  peekNow.current = peek
  // A load that fails for a passing reason (the connection dropped, a busy server) leaves the post on screen and is tried
  // again; only a post that isn't there says so. `retrying`: nothing has loaded yet, so the page says it is trying.
  const [retrying, setRetrying] = useState(false)
  const latest = useRef(0)
  const again = useRef({ n: 0, t: 0 })
  useEffect(() => () => { latest.current++; window.clearTimeout(again.current.t); again.current.n = 0 }, [id, peek])
  // An owner key whose holder may be a friend is not used until they say who they are (OwnerAsk).
  const [ownerAsk, setAskState] = useState<OwnerAsking | null>(null)
  const askNow = useRef<OwnerAsking | null>(null)
  const setAsk = (a: OwnerAsking | null) => { askNow.current = a; setAskState(a) }
  const load = useCallback(async () => {
    const mine = ++latest.current
    window.clearTimeout(again.current.t)
    const k = askNow.current ? null : ownerKey(id)
    const qs = new URLSearchParams(peek === id ? {} : { w: writerKey() })
    if (k && peek !== id) qs.set('k', k)
    try {
      const p = await api<Post>(`/p/${id}?${qs}`)
      if (peekNow.current !== peek || mine !== latest.current) return
      again.current.n = 0
      setRetrying(false)
      setError('')
      setPost(p)
      setSkew(p.now - Date.now())
      if (p.isOwner && k) rememberOwned(id, k, p.name)
    } catch (e) {
      if (peekNow.current !== peek || mine !== latest.current) return
      if (peek) {
        setPeek('')
        flash(errorText(e))
      } else if (e instanceof ApiError && e.code === 'not_found') setError(errorText(e))
      else {
        setRetrying(true)
        // 2, 4, 8, then every 15 seconds, spread out so that phones waiting for midnight don't all return at once.
        const sec = Math.min(15, 2 ** ++again.current.n)
        again.current.t = window.setTimeout(load, sec * 1000 * (0.8 + Math.random() * 0.4))
      }
    }
  }, [id, peek, flash])

  // Back from Waffo's pay page for a song (/p/<id>?song=<order>): the server asks Waffo whether the order is paid. A
  // wallet's payment can land a few seconds after the buyer is back, so it is asked a few times. Then the post is read
  // again, and a letter's own song is shown by opening that letter.
  const [songCheck, setSongCheck] = useState(false)
  const songBack = useRef<number | null>(null)
  useEffect(() => {
    const order = new URLSearchParams(window.location.search).get('song')
    if (!order || !/^song-[a-z0-9]{20}$/.test(order)) return
    let off = false
    setSongCheck(true)
    ;(async () => {
      let r: { paid: boolean; letter: number | null } = { paid: false, letter: null }
      for (let i = 0; i < 8 && !r.paid && !off; i++) {
        if (i) await new Promise((ok) => setTimeout(ok, 2500))
        r = await api<typeof r>(`/p/${id}/osong/finish`, { body: { order } }).catch(() => r)
      }
      if (off) return
      history.replaceState(null, '', window.location.pathname)
      track('osong_pay_back', { paid: r.paid ? 1 : 0, scope: r.letter ? 'one' : 'all' })
      setSongCheck(false)
      if (r.paid) {
        songBack.current = r.letter ?? 0
        flash('お支払いを確認しました。歌をつくっています。')
        void load()
      } else flash('お支払いを確認できませんでした。お支払いずみのときは、少し待ってからページを開きなおしてください。')
    })()
    return () => { off = true }
  }, [id])
  const earlyAsked = useRef<EarlyPick | null>(null)
  useEffect(() => {
    // Owner link: /p/<id>#k=<key>. The key stays in the address bar until the holder has said whose it is, so a reload asks again.
    // From LINE's browser on Android (EarlySheet's way out): the payment for 早めに読む opens here once the post is loaded.
    const e = window.location.hash.match(/early=(all|\d{1,12})/)
    if (e) earlyAsked.current = e[1] === 'all' ? 'all' : Number(e[1])
    const m = window.location.hash.match(/k=([a-z0-9]{16,48})/)
    const kept = ownerKey(id)
    if (ownerSure(id)) {
      setAsk(null)
      if (m) history.replaceState(null, '', window.location.pathname + window.location.search)
    } else setAsk(m ? { k: m[1], from: 'link' } : kept ? { k: kept, from: 'stored' } : null)
    setGiftKey(window.location.hash.match(/g=([a-z0-9]{16,48})/)?.[1] ?? null)
    load()
  }, [id, load])

  useEffect(() => {
    const pick = earlyAsked.current
    if (!post || pick === null || askNow.current) return
    earlyAsked.current = null
    if (!post.isOwner || !post.early?.sale) return
    if (pick !== 'all' && !post.letters.some((l) => l.id === pick && !l.opened && !l.early)) return
    track('early_out_opened')
    setModal({ kind: 'early', pick })
  }, [post])

  useEffect(() => {
    const lid = songBack.current
    if (!post || !lid) return
    const l = post.letters.find((x) => x.id === lid)
    if (!post.osong?.songs.some((x) => x.letter === lid) || !l) return
    songBack.current = null
    void openLetter(l)
  }, [post])

  // The sender of a gift arrives from /send with nothing written yet: the letter form opens by itself, once.
  const sending = !!post?.gift?.waiting && post.gift.mine
  const asked = useRef('')
  useEffect(() => {
    if (!post || !sending || post.myLetter || asked.current === post.id) return
    asked.current = post.id
    setModal({ kind: 'write' })
  }, [post, sending])

  // Redraw every 30 s, at the moment the post unlocks, and when the page comes back to the front: a phone stops the timers
  // of a page in the background. The redraw alone makes the letters openable.
  const unlocked = post ? Date.now() + skew >= post.unlockAt : false
  useEffect(() => {
    if (!post) return
    const check = () => tick((n) => n + 1)
    const t = window.setInterval(check, 30_000)
    const left = post.unlockAt - (Date.now() + skew)
    // setTimeout can't wait longer than about 24 days.
    const at = left > 0 && left < 2 ** 31 ? window.setTimeout(check, left + 20) : 0
    const back = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', back)
    return () => {
      window.clearInterval(t)
      window.clearTimeout(at)
      document.removeEventListener('visibilitychange', back)
    }
  }, [post, skew])

  // Data loaded before the unlock is loaded again after it. Every page open at midnight gets here in the same moment, so
  // around then each waits its own random time; one that comes back to the front later loads at once.
  const loadedAt = post?.now ?? 0
  const opensAt = post?.unlockAt ?? 0
  useEffect(() => {
    if (!unlocked || loadedAt >= opensAt) return
    const late = Date.now() + skew - opensAt > UNLOCK_SPREAD_MS
    const t = window.setTimeout(load, late ? 0 : 1000 + Math.random() * UNLOCK_SPREAD_MS)
    return () => window.clearTimeout(t)
  }, [unlocked, loadedAt, opensAt, skew, load])

  // An owner coming back to a post that has passed 5, 10 or 20 letters is told once about the look it opened.
  const held = post?.letters.length ?? 0
  useEffect(() => {
    // Not after New Year: nobody writes any more, and the sheet would cover the letters the owner came to open.
    if (!post?.isOwner || modal || unlocked) return
    const top = [...REWARD_THEMES].reverse().find((r) => r.at <= held)
    if (!top || top.at <= rewardSeen(post.id)) return
    markRewardSeen(post.id, top.at)
    if (post.theme === top.id) return
    track('reward_shown', { theme: top.id })
    track('share_prompt_shown', { at: 'reward', n: top.at })
    setModal({ kind: 'reward', id: top.id })
  }, [post?.id, post?.isOwner, post?.theme, held, modal, unlocked])

  // A new post goes straight to one full-screen step: send the link. Left unsent, it comes back once on a later visit.
  const stepped = useRef('')
  useEffect(() => {
    if (!post?.isOwner || post.id !== id || post.gift || post.closed || unlocked || held > 0 || modal || stepped.current === id) return
    stepped.current = id
    const n = sendStepDue(id, !!search.new)
    if (!n) return
    markSendStep(id)
    track('send_step_shown', { n })
    setModal({ kind: 'send', n })
  }, [post, id, unlocked, held, modal, search.new])

  // What arrived since the owner last looked at this post in this browser: shown for this visit, then counted as seen.
  const [news, setNews] = useState<{ ids: number[]; kanji: number; cheers: number } | null>(null)
  const newsFor = useRef('')
  useEffect(() => {
    if (!post?.isOwner) return
    const votes = post.kanji.reduce((n, x) => n + x.n, 0)
    if (newsFor.current !== post.id) {
      newsFor.current = post.id
      const seen = seenOf(post.id)
      const n = seen && {
        ids: post.letters.filter((l) => l.id > seen.letter).map((l) => l.id),
        kanji: Math.max(0, votes - seen.kanji),
        cheers: Math.max(0, post.cheers - seen.cheers),
      }
      if (n && (n.ids.length || n.kanji || n.cheers)) {
        setNews(n)
        track('news_shown', { letters: lettersStep(n.ids.length), kanji: n.kanji > 0, cheers: n.cheers > 0 })
      } else setNews(null)
    }
    markSeen(post.id, { letter: Math.max(0, ...post.letters.map((l) => l.id)), kanji: votes, cheers: post.cheers })
  }, [post])
  const askOwnerLink = (from: string) => {
    track('owner_link_asked', { from })
    setModal({ kind: 'ownerlink' })
  }
  const jump = (sel: string) => document.querySelector(sel)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })

  async function wear(theme: string, from: string) {
    if (!post) return
    try {
      await api(`/p/${post.id}/settings`, { body: { k: ownerKey(post.id), theme } })
      track('theme_changed', { theme, from })
      setModal(null)
      flash('着せかえました')
      load()
    } catch (e) {
      flash(errorText(e))
    }
  }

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
  if (!post) {
    return (
      <div className="cal-page">
        <div className="loading">
          {retrying ? (
            <>
              <p>うまくつながりません。<br />自動でもう一度ためしています…</p>
              <button type="button" className="btn btn-gold btn-small" onClick={load}>いますぐ読みこむ</button>
            </>
          ) : 'ポストを開けています…'}
        </div>
      </div>
    )
  }
  if (ownerAsk) {
    return (
      <OwnerAsk
        id={id} name={post.name} ask={ownerAsk}
        onFriend={() => {
          // The post was loaded without the key: it is already the friend's view.
          setAsk(null)
          window.scrollTo(0, 0)
          if (!post.myLetter && !post.closed && post.letters.length < LIMITS.lettersPerPost) setModal({ kind: 'write' })
        }}
        onOwner={() => { setPost(null); setAsk(null); load() }}
      />
    )
  }

  const count = post.letters.length
  const unopened = post.letters.filter((l) => !l.opened)
  const withPics = post.letters.filter((l) => l.hasImage).length
  const withSongs = post.letters.filter((l) => l.hasSong).length
  const withCharms = post.letters.filter((l) => omamoriKind(l.omamori)).length
  // Named kinds of group chat for the owner to send to: on the first screen, and again once 3 letters show it works.
  const groupsOpen = (count === 0 || count >= 3) && sentGroups.length < GROUPS.length
  const canWrite = !post.isOwner && !post.myLetter && !post.closed && count < LIMITS.lettersPerPost
  // A friend who wrote but hasn't told the owner about a post of their own: the bar asks them to make one.
  const needsOwn = !post.isOwner && !!post.myLetter && !post.myLetter.replyPost && !(search.from && search.from !== post.id && ownerKey(search.from))

  // `paid`: just paid to read this letter early; the page's data does not say so yet.
  async function openLetter(l: Letter, paid?: boolean) {
    if (!post) return
    if (!unlocked && !l.early && !paid) {
      if (earlyOn && post.early?.sale && !l.opened) return pickEarly(l.id, 'box')
      if (omamoriKind(l.omamori)) {
        track('omamori_tapped', { charm: l.omamori! })
        return setModal({ kind: 'charm', from: l.from, charm: l.omamori! })
      }
      flash(
        l.hasImage
          ? `${l.from}さんの年賀状には、絵が入っています。何の絵かは、${post.season}年1月1日0時のお楽しみ。`
          : l.hasSong
          ? `${l.from}さんの年賀状には、歌が入っています。${post.season}年1月1日0時に聴けます。`
          : `${post.season}年1月1日0時になったら開けられます。もう少しだけ待ってね。`,
      )
      return
    }
    if (opening !== null) return
    if (l.opened && l.body) {
      setModal({ kind: 'open', letter: { id: l.id, from: l.from, sticker: l.sticker, greet: l.greet, tone: l.tone, design: l.design, body: l.body, image: l.image, song: l.song, omamori: l.omamori } })
      return
    }
    // The card swings open while the letter is fetched; the letter shows once both are done.
    setOpening(l.id)
    try {
      const [r] = await Promise.all([
        api<{ letter: Opened }>(`/p/${post.id}/open`, { body: { k: ownerKey(post.id), letter: l.id } }),
        sleep(reducedMotion() ? 0 : SWING_MS),
      ])
      track('letter_opened', unlocked ? {} : { early: '1' })
      // Opened on this screen at once, whether or not the reload gets through.
      setPost((p) => p && { ...p, letters: p.letters.map((x) => (x.id === l.id ? { ...x, ...r.letter, opened: true } : x)) })
      setModal({ kind: 'open', letter: r.letter, charm: !!omamoriKind(r.letter.omamori) })
      // Before New Year the reload brings the new price of 早めに読む. After it, reading one letter after another needs none.
      if (!unlocked) load()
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
  // Whole rows of 12 fill both the 6-column (desktop) and 4-column (owner's phone) grid.
  // A friend's phone shows 5 smaller columns, so the box and the free slot fit on the first screen.
  const need = count + (post.closed ? 0 : 1)
  const slots = !post.isOwner && narrow ? Math.max(10, Math.ceil(need / 5) * 5) : Math.max(12, Math.ceil(need / 12) * 12)
  const owner = ownerName(post.name)
  const daysLeft = Math.floor((post.unlockAt - (Date.now() + skew)) / 86400_000)
  // A friend about to write on a phone: who is asking up top, days left in a chip; how it works sits under the box.
  const ask = canWrite && !unlocked && daysLeft >= 1
  const empties = Array.from({ length: slots - count })
  // On a phone, an owner with letters comes back for the card and the letters: those come first, and sending moves
  // under them (the bar at the foot of the screen sends too).
  const earlyOn = post.isOwner && !unlocked && !!post.early && post.letters.some((l) => !l.opened && (post.early?.sale || l.early))
  const lean = post.isOwner && !unlocked && narrow && count >= CARD_FROM && !earlyOn
  function pickEarly(pick: EarlyPick, from: string) {
    track(pick === 'all' ? 'early_all_tapped' : 'early_letter_tapped', { from, arm: post!.early!.arm, yen: pick === 'all' ? post!.early!.all : post!.early!.one })
    setModal({ kind: 'early', pick })
  }
  // An owner who has turns sees the capsule machine first; without turns it stays below the send card. Where it stands
  // is decided once a visit: moving it when the last turn is used would close the machine before the capsule is opened.
  const gachaMine = post.isOwner ? post.gacha?.mine : null
  if (gachaMine && !gachaTop.has(post.id)) gachaTop.set(post.id, gachaMine.free + gachaMine.paid > 0)
  const gachaFirst = !!gachaMine && gachaTop.get(post.id) === true
  // After New Year the machine is gone: its turns came from letters arriving, and the page is for reading them now.
  const gachaRow = gachaMine && post.gacha && !unlocked && (
    <GachaRow post={post} state={post.gacha} letters={count} first={gachaFirst} onChange={(gacha) => setPost((p) => (p ? { ...p, gacha } : p))} />
  )
  const songCard = post.isOwner && unlocked && post.osong && (
    <MinnaSongCard
      post={post} state={post.osong} go={songGo}
      // Kept in the page's data: the card moves above the mailbox when the last letter is read, and starts again there.
      onSong={(song) => setPost((p) => (p?.osong ? { ...p, osong: { ...p.osong, songs: [...p.osong.songs.filter((x) => x.letter !== 0), song] } } : p))}
    />
  )
  const songFirst = !!songCard && !unopened.length && count >= OSONG.pickMin
  // Sending first: a letter of the owner's own, to a friend who has no post yet.
  const giftEntry = post.isOwner && !unlocked && (
    <Link to="/send" className="sent-row gift-entry" onClick={() => track('cta_gift', { from: 'owner' })}>
            <svg className="sent-env" viewBox="0 0 34 26" aria-hidden="true">
              <rect x="1" y="1" width="32" height="24" rx="4" />
              <path d="M2 3l15 11L32 3" />
            </svg>
            <span className="sent-copy">
              <b>こちらから先に、年賀状を出す</b>
              <span>ポストがない友だちにも出せます。受け取った友だちから、返事が届きます</span>
            </span>
            <span className="gift-go">書く ›</span>
          </Link>
  )
  const replies = post.isOwner && (
    <>
      <OwnerReplies postId={post.id} letters={post.letters} />
      {Date.now() < matsuEnd(post.season) && <ReplyAsk post={post} igFirst={igFirst} flash={flash} />}
    </>
  )

  const letterModals = (
    <>
      {modal?.kind === 'early' && post.early?.sale && (
        <EarlySheet
          post={post} pick={modal.pick} onClose={() => setModal(null)}
          onPaid={(pick) => {
            setModal(null)
            const l = pick === 'all' ? null : post.letters.find((x) => x.id === pick)
            if (l) openLetter(l, true)
            else { flash('ぜんぶ開けられるようになりました。タップして開けよう。'); load() }
          }}
        />
      )}
      {modal?.kind === 'send' && <SendStep post={post} n={modal.n} igFirst={igFirst} pic={pic} onStory={() => setModal({ kind: 'story', from: 'send_step' })} onClose={() => setModal(null)} />}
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
    </>
  )

  // 先に出す年賀状, the friend's side: the post waits for them; receiving it makes it theirs.
  if (post.gift?.waiting && !post.gift.mine && !post.isOwner && giftKey) {
    return (
      <GiftReceive
        post={post}
        giftKey={giftKey}
        unlocked={unlocked}
        skew={skew}
        onDone={(k, name) => {
          rememberOwned(post.id, k, name, true)
          history.replaceState(null, '', window.location.pathname)
          setGiftKey(null)
          flash(unlocked ? '受け取りました。タップして開けてみよう。' : `受け取りました。${post.season}年1月1日0時に開けられます。`)
          load()
        }}
      />
    )
  }
  // The sender's side, until the friend has received it: write the letter, then send the link.
  if (sending) {
    return (
      <div className="cal-page" data-theme={post.theme} data-role="friend">
        <Twinkle count={30} />
        <div className="wrap">
          <GiftSend
            post={post}
            unlocked={unlocked}
            hasDraft={hasDraft}
            flash={flash}
            reload={load}
            onWrite={() => setModal({ kind: 'write' })}
            onMine={() => setModal({ kind: 'mine' })}
          />
        </div>
        {letterModals}
        {(toast || songCheck) && <div className="toast" role="status">{toast || 'お支払いを確認しています…'}</div>}
      </div>
    )
  }

  const peeking = peek === post.id && !post.isOwner
  return (
    <>
    {peeking && (
      <div className="peek-bar" role="status">
        <b>友だちには、こう見えます</b>
        <button type="button" className="btn btn-gold btn-small" onClick={() => { setPeek(''); window.scrollTo(0, 0) }}>もどる</button>
      </div>
    )}
    <div className="cal-page" data-theme={post.theme} data-role={post.isOwner ? 'owner' : 'friend'} inert={peeking}>
      <Twinkle count={30} />
      <div className="wrap">
        <div className={`cal-head${ask ? ' ask' : ''}`}>
          <div className="kicker">
            {ask && owner && <span className="ask-face" aria-hidden="true">{[...owner][0]}</span>}
            {post.isOwner ? 'あなたのあけおめポスト' : ask && owner ? `${owner}から、年賀状のおねがい` : `${post.season}年 ${etoOf(post.season)}年の年賀状`}
          </div>
          <h1>
            {post.name}
            {post.isOwner && (
              <button type="button" className="rename-pen" aria-label="ポストの名前を変える" title="ポストの名前を変える" onClick={() => setModal({ kind: 'rename', from: 'head' })}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                </svg>
              </button>
            )}
          </h1>
          {post.gacha && <GachaShelf shelf={post.gacha.shelf} owner={post.isOwner} />}
          {!lean && <p>
            {post.isOwner
              ? unlocked
                ? count > 0 && !unopened.length ? '届いた年賀状を、ぜんぶ読みました。何度でも読み返せます。' : '元旦になりました。届いた年賀状を1通ずつ開けてみよう。'
                : '友だちの年賀状がここに届きます。1月1日0時（日本時間）になったら、まとめて開けられます。'
              : post.myLetter
                ? unlocked
                  ? post.myLetter.opened ? '持ち主があなたの年賀状を開けました。' : '元旦になりました。あなたの年賀状は、持ち主がいつでも開けられます。'
                  : '年賀状は元旦まで封をしたまま届きます。'
                : unlocked
                  ? post.closed ? '元旦になりました。' : `${lateLine(post.season)}投函すると、すぐ持ち主に届きます。`
                  : `ひとこと年賀状を書いて投函しよう。${post.season}年1月1日0時まで封をしたまま届きます。`}
          </p>}
          <div className="stats">
            <span className="chip">{count}通 届いています</span>
            {news && news.ids.length > 0 && (
              <button type="button" className="chip chip-new" onClick={() => jump('.stage')}>新しく<b>{news.ids.length}</b>通</button>
            )}
            {news && news.kanji > 0 && (
              <button type="button" className="chip chip-new" onClick={() => jump('.year-cards')}>一字 <b>+{news.kanji}</b></button>
            )}
            {news && news.cheers > 0 && (
              <button type="button" className="chip chip-new" onClick={() => jump('.year-cards')}>応援 <b>+{news.cheers}</b></button>
            )}
            {ask && <span className="chip chip-days">元旦まで あと<b>{daysLeft}</b>日</span>}
            {post.isOwner && unlocked && count > 0 && <span className="chip">開封 {count - unopened.length}/{count}</span>}
            {post.isOwner && withPics > 0 && <span className="chip chip-pic">{PICTURE}絵入り {withPics}通</span>}
            {post.isOwner && withSongs > 0 && <span className="chip">♪ 歌つき {withSongs}通</span>}
            {withCharms > 0 && <span className="chip chip-charm">お守り {withCharms}つ</span>}
          </div>
          {!unlocked && <Countdown target={post.unlockAt} skew={skew} />}
        </div>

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
            onMine={() => setModal({ kind: 'mine' })}
          />
        )}

        {/* After New Year an owner in another app or browser sees a stranger's page and can't open a thing. Not for who wrote here. */}
        {unlocked && !post.isOwner && !peeking && !post.myLetter && !giftKey && count > 0 && (
          <WrongAppNotice
            id={post.id} app={inApp} madeIn={post.madeIn} flash={flash}
            onAsk={asideKey(post.id) ? () => setAsk({ k: asideKey(post.id)!, from: 'help' }) : null}
            onMore={() => { track('owner_help_opened', { app: inApp ?? 'browser', from: 'notice' }); setModal({ kind: 'notowner' }) }}
          />
        )}

        {giftKey && post.gift && !post.gift.waiting && !post.gift.mine && !post.isOwner && (
          <div className="notice">
            <h2>この年賀状は受け取りずみです</h2>
            <p className="muted" style={{ margin: 0 }}>
              受け取ったときのブラウザで開くと、あなたのポストとして開けます。LINEの中で受け取った人は、LINEのトークからもう一度リンクを開いてください。
            </p>
          </div>
        )}

        {!post.isOwner && post.closed && !post.myLetter && (
          <div className="notice">
            <h2>受付は終了しました</h2>
            <p className="muted" style={{ margin: 0 }}>このポストはもう年賀状を受け付けていません。</p>
          </div>
        )}

        {post.isOwner && !unlocked && (
          <ResendNotice post={post} />
        )}

        {post.isOwner && !unlocked && !post.gift && !post.closed && count === 0 && unsent && modal?.kind !== 'send' && (
          <UnsentNotice
            igFirst={igFirst}
            onLine={() => {
              track('link_shared', { from: 'unsent', via: 'line', letters: '0' })
              markLinkSent(post.id)
              setUnsent(false)
              openOut(lineHref(inviteText(post), shareUrl(post.id, 'line', 'owner')))
            }}
            onStory={() => setModal({ kind: 'story', from: 'unsent' })}
          />
        )}

        {earlyOn && (
          <EarlyCard
            post={post} opening={opening} onPick={pickEarly}
            onRead={(lid) => { const l = post.letters.find((x) => x.id === lid); if (l) openLetter(l) }}
          />
        )}

        {/* High on the page: an owner before New Year is waiting, with nothing to open. */}
        {post.isOwner && !unlocked && <QuizCard place="owner_wait" unlocked={false} />}

        {gachaFirst && gachaRow}

        {lean && <CardRow post={post} unlocked={unlocked} big reload={load} />}

        {post.isOwner && !unlocked && !lean && (
          <div className="own-view">
            <p><span>この画面が見えるのは、あなただけ。</span><span>友だちには、年賀状を書くページが開きます。</span></p>
            <button type="button" onClick={() => { track('friend_view_shown', { letters: lettersStep(count) }); setPeek(post.id); window.scrollTo(0, 0) }}>
              友だちの画面を見る
            </button>
          </div>
        )}

        {post.isOwner && !unlocked && !lean && (
          <div className="send-card">
            <SendGoal count={count} theme={post.theme} onLook={() => setModal({ kind: 'look' })} groups={groupsOpen && !igFirst} igFirst={igFirst} />
            {groupsOpen && !igFirst && <GroupPicks post={post} sent={sentGroups} onSent={setSentGroups} />}
            <SharePanel post={post} who="owner" flash={flash} pic={pic} group igFirst={igFirst} onStory={() => setModal({ kind: 'story', from: 'owner' })} onDm={(copied) => setModal({ kind: 'dm', copied })} />
            {/* These all open LINE, so in Instagram's browser they come after its own button. */}
            {groupsOpen && igFirst && (
              <div className="grp-after">
                <p>LINEのグループに送る</p>
                <GroupPicks post={post} sent={sentGroups} onSent={setSentGroups} />
              </div>
            )}
          </div>
        )}

        {/* After New Year only for an owner who bought 特別版: its song is made from here. */}
        {post.isOwner && count >= CARD_FROM && !lean && (!unlocked || !!post.special?.paid) && <CardRow post={post} unlocked={unlocked} reload={load} />}

        {!gachaFirst && gachaRow}

        {post.isOwner && !unlocked && <CharmCarried id={post.id} />}

        {/* Under the send buttons: a new owner's first screen is for sending the link, not for a warning. */}
        {post.isOwner && inApp && <InAppNotice app={inApp} id={post.id} onLink={() => askOwnerLink('inapp')} />}

        {post.isOwner && !inApp && search.new && count === 0 && (
          <div className="notice onboard">
            <h2>ポストができました 📮</h2>
            <p>
              届いた年賀状を開けられるのは、<b>ポストをつくったこのブラウザ</b>です。1月1日0時になったら、同じブラウザで開いてね。別のスマホやアプリでも開きたいときは、自分用のリンクを保存しておけます。
            </p>
            <div className="row">
              <button type="button" className="btn-link" onClick={() => askOwnerLink('onboard')}>
                自分用のリンクを保存
              </button>
            </div>
          </div>
        )}

        {!lean && giftEntry}

        {!unlocked && !lean && replies}

        {/* Every letter read: the mailbox has nothing left to open, and the song (its words, or the song itself) leads. */}
        {songFirst && songCard}

        <Cabinet
          plaque={`${post.season}年 元旦`}
          hint={
            post.isOwner
              ? unlocked
                ? unopened.length ? 'タップして開封' : count ? 'ぜんぶ開けました' : 'まだ届いていません'
                : post.letters.some((l) => l.early && !l.opened) ? 'タップして開封' : '元旦まで封をしています'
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
              price={earlyOn && post.early?.sale && !l.opened && !l.early ? post.early.one : undefined}
              fresh={!!news?.ids.includes(l.id)}
              ready={post.isOwner && !l.opened && (unlocked || !!l.early)}
              opening={opening === l.id}
              onClick={() => clickLetter(l)}
            />
          ))}
          {empties.map((_, i) => (
            <EmptySlot key={`e${i}`} plus={canWrite && i === 0} onClick={() => clickLetter(null)} />
          ))}
        </Cabinet>

        {lean && (
          <>
            <div className="send-card send-lean">
              <SendGoal count={count} theme={post.theme} onLook={() => setModal({ kind: 'look' })} groups={false} igFirst={igFirst} />
            </div>
            {giftEntry}
            {replies}
            <div className="own-view">
              <button type="button" onClick={() => { track('friend_view_shown', { letters: lettersStep(count) }); setPeek(post.id); window.scrollTo(0, 0) }}>
                友だちの画面を見る
              </button>
            </div>
          </>
        )}

        {/* From New Year's Day the letters to open come first, with the button that opens the next one under them. */}
        {post.isOwner && unlocked && unopened.length > 0 && (
          <div className="cal-actions">
            <button className="btn btn-gold" disabled={opening !== null} onClick={() => openLetter(unopened[0])}>
              次の1通を開ける（のこり{unopened.length}通）
            </button>
          </div>
        )}

        {/* The song follows the reading: nothing of it before a letter is opened, the card from OSONG.pickMin. */}
        {!songFirst && songCard}

        {unlocked && replies}

        {ask && (
          <div className="how">
            <ol className="how-steps">
              <li><b>1</b>ひとこと<br />書いて投函</li>
              <li><b>2</b>元旦まで<br />封をして保管</li>
              <li><b>3</b>1月1日0時に<br />{owner ?? '持ち主'}が開ける</li>
            </ol>
            <p className="how-lock">{LOCK}中身を読めるのは、{owner ?? '持ち主'}とあなただけ</p>
          </div>
        )}

        {!post.isOwner && (
          <div className="cal-actions">
            {canWrite && (
              <button className="btn btn-gold btn-main" onClick={() => setModal({ kind: 'write' })}>
                {hasDraft ? '書きかけの年賀状をつづける' : owner ? `${owner}に年賀状を書く` : '年賀状を書く'}
              </button>
            )}
            {post.myLetter && (needsOwn ? (
              <button
                className="btn btn-red"
                onClick={() => {
                  track('cta_own_post', { from: 'bar' })
                  document.getElementById('reply')?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
                }}
              >
                自分のポストもつくる
              </button>
            ) : (
              <button className="btn btn-gold" onClick={() => setModal({ kind: 'mine' })}>
                {post.myLetter.opened ? '自分の年賀状を見る' : '自分の年賀状を直す'}
              </button>
            ))}
            <button className={`btn btn-ghost${canWrite ? ' btn-round' : ''}`} onClick={() => setModal({ kind: 'share' })} aria-label="シェア">
              {canWrite && SHARE_UP}
              <span>シェア</span>
            </button>
          </div>
        )}

        <YearCards post={post} owner={owner} flash={flash} reload={load} />

        {/* Owner on a phone: sending the link stays in reach while looking over the cards. */}
        {post.isOwner && !unlocked && (
          <OwnerBar
            igFirst={igFirst}
            onStory={() => setModal({ kind: 'story', from: 'owner_bar' })}
            onLine={() => { track('link_shared', { from: 'owner_bar', via: 'line', letters: lettersStep(count) }); markLinkSent(post.id); openOut(lineHref(inviteText(post), shareUrl(post.id, 'line', 'owner'))) }}
            onMore={() => { pic.prepare('invite'); setModal({ kind: 'share' }) }}
          />
        )}

        {post.isOwner && unlocked && <KumiCard season={post.season} writers={new Set(post.letters.map((l) => l.from)).size} />}
        {post.isOwner && !unlocked && <ReminderCard post={post} />}
        {post.isOwner && unlocked && <ResultShare post={post} opened={count - unopened.length} pic={pic} flash={flash} />}
        {post.isOwner && unlocked && count > unopened.length && (
          <div className="send-card album-card">
            <h2>年賀状アルバム</h2>
            <p className="muted-light">
              {Date.now() >= post.seasonEnd ? 'お正月が終わりました。' : ''}開けた年賀状を1冊にまとめました。印刷して紙で残したり、画像でスマホに保存したりできます。
              {Date.now() >= post.seasonEnd ? 'もう残さない場合は、下の「ポストの設定」から削除できます。' : ''}
            </p>
            <Link to="/p/$id/album" params={{ id: post.id }} className="btn btn-gold" onClick={() => track('cta_album')}>
              アルバムを見る
            </Link>
          </div>
        )}
        {post.isOwner && unlocked && !post.closed && Date.now() < matsuEnd(post.season) && (
          <div className="send-card">
            <h2>1月7日までは、まだ間に合います</h2>
            <p className="muted" style={{ color: 'rgba(255,255,255,0.78)' }}>松の内のあいだは年賀状。まだ書いていない友だちにもリンクを送ろう。届いた年賀状はすぐ開けられます。</p>
            <SharePanel post={post} who="owner" flash={flash} pic={pic} igFirst={igFirst} onStory={() => setModal({ kind: 'story', from: 'owner' })} onDm={(copied) => setModal({ kind: 'dm', copied })} />
          </div>
        )}
        {post.isOwner && <OwnerTools post={post} flash={flash} reload={load} onLink={() => askOwnerLink('tools')} onLook={() => setModal({ kind: 'look' })} onRename={() => setModal({ kind: 'rename', from: 'tools' })} />}

        {/* An owner in another app or browser is a visitor here: three wrote to the Q&A that their own post took them for someone else (2026-12-29). */}
        {!post.isOwner && !ownerKey(post.id) && (
          <p className="not-owner">
            <button type="button" className="btn-link" onClick={() => { track('owner_help_opened', { app: inApp ?? 'browser' }); setModal({ kind: 'notowner' }) }}>
              自分のポストなのに、持ち主の画面にならないとき
            </button>
          </p>
        )}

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
          {/* Most visitors only ever see a post page, so asking for help has to be possible here, not only at the foot of the home page. */}
          <button className="btn-link" onClick={() => { track('qa_opened', { from: 'post' }); setModal({ kind: 'qa' }) }}>
            使い方の質問・アイデア
          </button>
          <span aria-hidden="true"> ・ </span>
          {post.isOwner ? (
            <Link to="/my" style={{ color: 'inherit' }}>マイポスト一覧</Link>
          ) : (
            <button className="btn-link" onClick={() => setModal({ kind: 'report' })}>
              このポストを報告する
            </button>
          )}
        </div>
      </div>

      {letterModals}
      {modal?.kind === 'open' && (
        <OpenModal
          post={post}
          letter={modal.letter}
          charmFirst={!!modal.charm}
          // Before New Year: a letter that may be opened, then (where 早めに読む is sold) a sealed one, which leads to the payment.
          next={(unlocked ? unopened : [...unopened.filter((l) => l.early), ...(post.early?.sale ? unopened.filter((l) => !l.early) : [])]).find((l) => l.id !== modal.letter.id) ?? null}
          reply={post.letters.find((l) => l.id === modal.letter.id) ?? null}
          onNext={(l) => { setModal(null); openLetter(l) }}
          // Letters may have come in while reading: looked for when the page's data is over a minute old.
          onClose={() => {
            // The last letter closed: once, the screen that looks back on them all.
            const end = unlocked && !unopened.length && count >= OSONG.pickMin && !!post.osong?.sale && !post.osong.songs.some((x) => x.letter === 0) && !finaleSeen(post.id)
            setModal(end ? { kind: 'finale' } : null)
            if (!unlocked || Date.now() + skew - post.now > 60_000) load()
          }}
          flash={flash}
        />
      )}
      {modal?.kind === 'charm' && (
        <Sheet title={`${modal.from}さんから`} onClose={() => setModal(null)}>
          <div className="charm-tip">
            <Charm kind={modal.charm} />
            <div>
              <b>{omamoriKind(modal.charm)!.label}のお守り</b>
              <p>年賀状についています。{post.season}年1月1日0時に、年賀状と一緒に開けられます。</p>
            </div>
          </div>
        </Sheet>
      )}
      {modal?.kind === 'finale' && (
        <SongFinale
          postId={post.id} writers={[...new Set(post.letters.map((l) => l.from))]} letters={count}
          onClose={() => setModal(null)} onGo={() => { setModal(null); setSongGo((n) => n + 1) }}
        />
      )}
      {modal?.kind === 'report' && <ReportModal post={post} onClose={() => setModal(null)} flash={flash} />}
      {modal?.kind === 'qa' && (
        <Sheet title="質問・アイデア" onClose={() => setModal(null)}>
          <Questions from="post" />
        </Sheet>
      )}
      {modal?.kind === 'rename' && (
        <RenameSheet post={post} from={modal.from} onClose={() => setModal(null)} onSaved={() => { setModal(null); flash('ポストの名前を変えました'); load() }} />
      )}
      {modal?.kind === 'look' && (
        <Sheet title="ポストの着せかえ" onClose={() => setModal(null)}>
          <p className="muted look-note">いつでも変えられます。友だちにも同じ見た目で届きます。</p>
          <div className="look-grid">
            {[...THEMES.map((t) => ({ ...t, at: 0 })), ...REWARD_THEMES].map((t) => {
              const left = t.at - count
              return (
                <button
                  type="button"
                  key={t.id}
                  className="look-opt"
                  aria-pressed={post.theme === t.id}
                  disabled={left > 0}
                  onClick={() => (post.theme === t.id ? setModal(null) : wear(t.id, 'sheet'))}
                >
                  <span className="swatch" style={{ background: SWATCH[t.id].bg, ['--sw-r' as string]: SWATCH[t.id].r }} />
                  <b>{t.label}</b>
                  {t.at > 0 && <small>{left > 0 ? `あと${left}通` : `${t.at}通のごほうび`}</small>}
                </button>
              )
            })}
          </div>
        </Sheet>
      )}
      {modal?.kind === 'reward' && (() => {
        const r = REWARD_THEMES.find((x) => x.id === modal.id)
        if (!r) return null
        return (
          <Sheet title={`「${r.label}」がひらきました`} onClose={() => setModal(null)}>
            <p className="reward-kicker">年賀状が{r.at}通 とどきました</p>
            <p className="muted look-note">お祝いに、新しい着せかえをどうぞ。{r.hint}。</p>
            <MiniPost name={post.name} theme={r.id} owner={null} plain />
            <button type="button" className="btn btn-red" style={{ width: '100%' }} onClick={() => wear(r.id, 'reward')}>
              「{r.label}」に着せかえる
            </button>
            {igFirst ? (
              <div className="reward-tell">
                <p>{r.at}通とどいたこと、ストーリーでも知らせよう。見た人も年賀状を書けます。</p>
                <button
                  type="button"
                  className="btn btn-ig"
                  style={{ width: '100%' }}
                  onPointerEnter={() => pic.prepare('invite')}
                  onTouchStart={() => pic.prepare('invite')}
                  disabled={pic.busy === 'invite'}
                  onClick={() => {
                    track('share_prompt_clicked', { at: 'reward', via: 'instagram', n: r.at })
                    track('link_shared', { from: 'reward', via: 'instagram', letters: lettersStep(count) })
                    pic.share('invite', 'instagram', 'owner')
                  }}
                >
                  <span className="sh-ic">{ShareIcon.instagram}</span>
                  {pic.busy === 'invite' ? 'つくっています…' : 'ストーリーに投稿する'}
                </button>
              </div>
            ) : (
              // Of 533 owners shown the story button here none tapped it; 107 used the named groups on the post itself.
              <div className="reward-tell">
                <p>{sentGroups.length ? 'まだ送っていないグループにも送ると、もっと届きます。' : 'グループLINEにも送ると、もっと届きます。'}どのグループに送る？</p>
                <GroupPicks post={post} sent={sentGroups} onSent={setSentGroups} from="reward" onPick={() => track('share_prompt_clicked', { at: 'reward', via: 'line', n: r.at })} />
              </div>
            )}
            <button type="button" className="btn-link reward-later" onClick={() => setModal(null)}>
              あとで
            </button>
          </Sheet>
        )
      })()}
      {modal?.kind === 'share' && (
        <Sheet title={post.isOwner ? '友だちにリンクを送ろう' : 'このポストをシェア'} onClose={() => setModal(null)}>
          {lean && groupsOpen && (
            <div className="grp-sheet">
              <p>どのグループに送る？</p>
              <GroupPicks post={post} sent={sentGroups} onSent={setSentGroups} />
            </div>
          )}
          <SharePanel post={post} who={post.isOwner ? 'owner' : 'friend'} flash={flash} pic={pic} igFirst={post.isOwner && igFirst} onStory={post.isOwner ? () => setModal({ kind: 'story', from: 'owner' }) : undefined} onDm={post.isOwner ? (copied) => setModal({ kind: 'dm', copied }) : undefined} />
        </Sheet>
      )}
      {modal?.kind === 'dm' && <DmSheet post={post} copied={modal.copied} onClose={() => setModal(null)} />}
      {modal?.kind === 'story' && <StorySheet post={post} from={modal.from} pic={pic} onClose={() => setModal(null)} />}
      {modal?.kind === 'ownerlink' && (
        <Sheet title="友だちに送るリンクではありません" onClose={() => setModal(null)}>
          <p className="muted look-note">
            持ち主用リンクは、<b>あなた専用の鍵</b>です。受け取った人は年賀状を書けず、かわりにあなたの年賀状を開けたり、ポストを削除したりできてしまいます。
          </p>
          <button
            type="button"
            className="btn btn-red"
            style={{ width: '100%' }}
            onClick={() => { track('owner_link_to_friends'); pic.prepare('invite'); setModal({ kind: 'share' }) }}
          >
            友だちに送るリンクはこちら
          </button>
          <button type="button" className="btn-link reward-later" onClick={() => { copyOwner(post.id, flash); setModal(null) }}>
            自分用にコピーする
          </button>
        </Sheet>
      )}
      {modal?.kind === 'notowner' && (
        <Sheet title="持ち主の画面にならないとき" onClose={() => setModal(null)}>
          <p className="muted look-note">
            ポストの持ち主は、<b>つくったときのアプリ（ブラウザ）だけ</b>が覚えています。別のアプリで開くと、友だちと同じ画面になります。
            {post.madeIn && <>このポストは<b>{MADE_IN[post.madeIn]}</b>でつくられました。</>}
          </p>
          {(!post.madeIn || (!isApp(post.madeIn) && post.madeIn !== 'pc' && madeInOf(navigator.userAgent) !== post.madeIn)) && (
          <p className="muted look-note">
            <b>プライベートタブ（シークレットタブ）</b>でつくった場合は、そのタブを閉じると記録が消えます。残っていれば、そのタブで開いてください。
          </p>
          )}
          {post.madeIn ? <div className="muted look-note back-to-app"><BackToApp madeIn={post.madeIn} here={madeInOf(navigator.userAgent) === post.madeIn} /></div> : inApp ? (
            <>
              <p className="muted look-note">
                いまは<b>{IN_APP_NAME[inApp]}の中</b>で開いています。SafariやChromeでつくった場合は、そのブラウザでこのページを開いてください。{inApp !== 'line' && 'LINEの中でつくった場合は、LINEのトークでこのポストのリンクをタップしてください。'}
              </p>
              {inApp === 'line' && (
                <a className="btn btn-gold" style={{ width: '100%' }} href={externalUrl(`${SITE_URL}/p/${post.id}`)} onClick={() => track('owner_help_out')}>
                  ブラウザで開く
                </a>
              )}
            </>
          ) : (
            <p className="muted look-note">
              <b>LINEやInstagramの中でつくった場合</b>は、そのアプリのトークや投稿にある、このポストのリンクをタップして開いてください。ほかのブラウザ（Safari・Chrome）でつくった場合は、そのブラウザで開いてください。
            </p>
          )}
          <button
            type="button"
            className={inApp === 'line' && !post.madeIn ? 'btn-link reward-later' : 'btn btn-gold'}
            style={inApp === 'line' && !post.madeIn ? undefined : { width: '100%' }}
            onClick={() => { track('owner_help_copied'); copyText(`${SITE_URL}/p/${post.id}`).then(() => flash('ポストのリンクをコピーしました。つくったときのアプリで開いてね。')) }}
          >
            ポストのリンクをコピー
          </button>
          <p className="muted look-note" style={{ margin: '14px 0 0' }}>
            持ち主の画面で開けたら、ページの下のほうにある<b>「自分用のリンクを保存」</b>を押しておくと、どのアプリからでも開けます。届いた年賀状は消えていません。
          </p>
          {asideKey(post.id) && (
            <button type="button" className="btn-link reward-later" onClick={() => { setModal(null); setAsk({ k: asideKey(post.id)!, from: 'help' }) }}>
              まちがえて「友だち」をえらんだとき
            </button>
          )}
        </Sheet>
      )}
      {pic.shown && <PicViewer shown={pic.shown} post={post} onClose={pic.close} />}
      {(toast || songCheck) && <div className="toast" role="status">{toast || 'お支払いを確認しています…'}</div>}
    </div>
    </>
  )
}

/**
 * An owner whose link was never sent and who has no letters: 37% of the 1,147 posts on 2026-12-27 had none, and the
 * full-screen send step comes back only once. This says so on top of the post at every visit, with the button to send.
 */
function UnsentNotice({ igFirst, onLine, onStory }: { igFirst: boolean; onLine: () => void; onStory: () => void }) {
  useEffect(() => { track('unsent_shown') }, [])
  return (
    <div className="notice unsent" role="status">
      <h2>まだ、だれにも送っていません</h2>
      <p>リンクを送らないと、年賀状は1通も届きません。{igFirst ? 'ストーリーに貼ると、見た友だちが書いてくれます。' : 'グループLINEに貼ると、いちばん届きます。'}</p>
      {igFirst ? (
        <button type="button" className="btn btn-ig" onClick={onStory}>
          <span className="sh-ic">{ShareIcon.instagram}</span>ストーリーに投稿する
        </button>
      ) : (
        <button type="button" className="btn btn-green" onClick={onLine}>
          <span className="sh-ic">{ShareIcon.line}</span>LINEで送る
        </button>
      )}
    </div>
  )
}

/**
 * Owner on a phone: sending the link stays in reach while looking over the cards.
 * Steps aside while the send card's own main button is on screen, so there are never two of them one over the other.
 */
function OwnerBar({ igFirst, onLine, onStory, onMore }: { igFirst: boolean; onLine: () => void; onStory: () => void; onMore: () => void }) {
  const [aside, setAside] = useState(true)
  useEffect(() => {
    const el = document.querySelector('.send-card .send-main')
    if (!el || !('IntersectionObserver' in window)) return setAside(false)
    const io = new IntersectionObserver(([e]) => setAside(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [igFirst])
  return (
    <div className={`cal-actions owner-bar${aside ? ' aside' : ''}`} aria-hidden={aside}>
      {igFirst ? (
        <button type="button" className="btn btn-ig" tabIndex={aside ? -1 : 0} onClick={onStory}>
          <span className="sh-ic">{ShareIcon.instagram}</span>ストーリーに投稿
        </button>
      ) : (
        <button type="button" className="btn btn-green" tabIndex={aside ? -1 : 0} onClick={onLine}>
          <span className="sh-ic">{ShareIcon.line}</span>LINEで送る
        </button>
      )}
      <button type="button" className="btn btn-gold" tabIndex={aside ? -1 : 0} onClick={onMore}>
        コピー・ほか
      </button>
    </div>
  )
}

/**
 * Kinds of group chat, named so the owner thinks of each one ("I have a family group too") instead of a vague "share".
 * Family gets its own words; the others get the usual invite. `utm_campaign` tells the visits of each kind apart.
 */
const GROUPS = [
  { id: 'family', label: '家族' },
  { id: 'best', label: '親友' },
  { id: 'club', label: '部活・サークル' },
  { id: 'class', label: 'クラス・ゼミ' },
  { id: 'work', label: '職場・バイト' },
  { id: 'local', label: '地元の友だち' },
] as const

function GroupPicks({ post, sent, onSent, from = 'group', onPick }: { post: Post; sent: string[]; onSent: (g: string[]) => void; from?: 'group' | 'reward'; onPick?: () => void }) {
  const letters = lettersStep(post.letters.length)
  function pick(g: string) {
    const text = g === 'family'
      ? '今年はLINEで年賀状を集めています📮 ひとこと書いて投函してくれたら、元旦にまとめて開けます'
      : inviteText(post)
    track('group_pick', { group: g, letters, again: sent.includes(g) ? 1 : 0, from })
    track('link_shared', { from, via: 'line', letters })
    onPick?.()
    markGroupSent(post.id, g)
    markLinkSent(post.id)
    onSent([...new Set([...sent, g])])
    openOut(lineHref(text, `${shareUrl(post.id, 'line', 'owner')}&utm_campaign=g_${g}`))
  }
  return (
    <div className="grp-picks">
      {GROUPS.map((g) => {
        const done = sent.includes(g.id)
        return (
          <button key={g.id} type="button" className={`grp-pick${done ? ' done' : ''}`} onClick={() => pick(g.id)}>
            {done && <span aria-hidden="true">✓ </span>}
            {g.label}
            {done && <span className="sr-only">（送った）</span>}
          </button>
        )
      })}
    </div>
  )
}

/**
 * From 2026-12-12 to the fix on 12-15 the 投函 button sat below a phone's screen (0b018f3), and most friends who opened
 * a post couldn't send. An owner of a post made before the fix is told so once, with a button to send the link again to
 * the groups it went to: those friends' half-written letters are still kept in their browsers. Shown until 12-25.
 */
const RESEND_FIXED = Date.parse('2026-12-15T09:00:00Z')
const RESEND_UNTIL = Date.parse('2026-12-26T00:00:00+09:00')
const resendText = (p: Post) => `${p.name}に年賀状を届けてね📮 前は投函できなかった人も、いまは送れます。ひとこと書いて投函してくれたら、元旦にまとめて開けます`

function ResendNotice({ post }: { post: Post }) {
  const due = !!post.createdAt && post.createdAt < RESEND_FIXED && !post.gift && post.now < RESEND_UNTIL
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!due || resendDone(post.id)) return
    setOpen(true)
    track('resend_shown', { letters: lettersStep(post.letters.length) })
  }, [due, post.id])
  if (!open) return null
  const done = (tapped: boolean) => {
    markResendDone(post.id)
    setOpen(false)
    track(tapped ? 'resend_tapped' : 'resend_closed', { letters: lettersStep(post.letters.length) })
  }
  return (
    <div className="notice resend">
      <h2>投函できなかった友だちがいるかもしれません</h2>
      <p>
        12月12日〜15日、スマホで「投函」ボタンが画面の外に出てしまい、押せないことがありました。いまは直っています。{''}
        {'書きかけの'}年賀状は友だちのスマホに残っているので、<b>前に送ったグループにもう一度リンクを送ってもらえると</b>、そのまま投函できます。ご迷惑をおかけしました。
      </p>
      <div className="row">
        <button
          type="button"
          className="btn btn-green btn-small"
          onClick={() => {
            done(true)
            track('link_shared', { from: 'resend', via: 'line', letters: lettersStep(post.letters.length) })
            openOut(lineHref(resendText(post), `${shareUrl(post.id, 'line', 'owner')}&utm_campaign=resend`))
          }}
        >
          前のグループにもう一度送る
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => done(false)}>
          閉じる
        </button>
      </div>
    </div>
  )
}

/**
 * Right after a post is made: one screen, one thing to do. Of the 191 posts up to 2026-12-25, 74% of those whose link was
 * sent got a letter, against 9% of the rest; a third of all posts were never sent. Leaving is always one tap.
 */
function SendStep({ post, n, igFirst, pic, onStory, onClose }: { post: Post; n: 1 | 2; igFirst: boolean; pic: ReturnType<typeof useSharePic>; onStory: () => void; onClose: () => void }) {
  const [copied, setCopied] = useState<'instagram' | 'copy' | null>(null)
  const later = () => {
    if (!copied) track('send_step_closed', { n })
    onClose()
  }
  const esc = useRef(later)
  esc.current = later
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && esc.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const line = () => {
    track('link_shared', { from: 'send_step', via: 'line', letters: '0' })
    markLinkSent(post.id)
    openOut(lineHref(inviteText(post), shareUrl(post.id, 'line', 'owner')))
    onClose()
  }
  const instagram = async () => {
    pic.prepare('invite')
    const ok = await copyText(igUrl(post.id, 'dm'))
    track('link_shared', { from: 'send_step', via: 'instagram', to: 'dm', letters: '0' })
    markLinkSent(post.id)
    if (ok) return setCopied('instagram')
    onClose()
    pic.share('invite', 'instagram', 'owner')
  }
  const copy = async () => {
    if (!(await copyText(shareUrl(post.id, 'copy', 'owner')))) return
    track('link_copied', { from: 'send_step', letters: '0' })
    markLinkSent(post.id)
    setCopied('copy')
  }
  // A screenshot or another copy may have replaced the link meanwhile.
  const [again, setAgain] = useState(false)
  const recopy = async () => {
    if (!copied || !(await copyText(copied === 'instagram' ? igUrl(post.id, 'dm') : shareUrl(post.id, copied, 'owner')))) return
    setAgain(true)
    window.setTimeout(() => setAgain(false), 2000)
  }
  return (
    <div className="modal-back">
      <div className="modal full send-step" role="dialog" aria-modal="true" aria-labelledby="send-step-t">
        <button type="button" className="step-later" onClick={later}>{copied ? '閉じる' : 'あとで'}</button>
        {copied ? (
          <div className="step-body" role="status">
            <h2 id="send-step-t">リンクを<br />コピーしました</h2>
            <p className="step-link"><span className="sh-ic">{ShareIcon.link}</span>akeomepost.com/p/{post.id}</p>
            <p className="step-next">つぎは、友だちに送ろう</p>
            <ol className="step-how">
              <li>{copied === 'instagram' ? <><b>InstagramのDM</b>を開く</> : <>友だちとの<b>トーク</b>を開く</>}</li>
              <li>入力らんを<b>長押し</b>して、<b>貼りつけて送る</b></li>
            </ol>
          </div>
        ) : (
          <div className="step-body">
            <p className="step-tag">{n === 1 ? 'ポストができました' : 'まだ年賀状が届いていません'}</p>
            <h2 id="send-step-t">{n === 1 ? <>あと<b>1</b>ステップ！<br />友だちに送ろう</> : <>友だちに<br />リンクを送ろう</>}</h2>
            <p className="step-lead"><span>リンクを受け取った友だちが、</span><span>年賀状を書いてくれます。</span><span>送らないと、</span><span>ポストは空のままです。</span></p>
            <MiniPost name={post.name} theme={post.theme} owner={null} plain />
          </div>
        )}
        <div className="step-foot">
          {copied ? (
            <>
              <button type="button" className="btn btn-gold send-main" onClick={recopy}>{again ? 'コピーしました' : 'もう一度コピーする'}</button>
              <button type="button" className="btn-link step-copy" onClick={onClose}>自分のポストを見る</button>
            </>
          ) : (
            <>
              {igFirst ? (
                <>
                  <button type="button" className="btn btn-ig send-main" onPointerEnter={() => pic.prepare('story')} onClick={onStory}>
                    <span className="sh-ic">{ShareIcon.instagram}</span>ストーリーに投稿する
                  </button>
                  <button type="button" className="btn btn-ghost step-dm" onClick={instagram}>DMで送る</button>
                </>
              ) : (
                <button type="button" className="btn btn-green send-main" onClick={line}>
                  <span className="sh-ic">{ShareIcon.line}</span>LINEで送る
                </button>
              )}
              <button type="button" className="btn-link step-copy" onClick={copy}>リンクをコピーする</button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** Letter counts an owner is sent toward, one after the other. */
const GOALS = [3, 5, 10, 20, 30, 50, 100]

/** Heading of the owner's send card before New Year: send to group chats first, then how many cards to the next round number. */
function SendGoal({ count, theme, onLook, groups, igFirst }: { count: number; theme: string; onLook: () => void; groups?: boolean; igFirst?: boolean }) {
  const goal = GOALS.find((g) => g > count)
  const next = REWARD_THEMES.find((r) => r.at > count)
  // Letters are coming in: ask for another group chat by name, and keep the count to the next goal underneath.
  const more = groups && count > 0
  if (!goal && !more) return <h2>リンクを送って、年賀状を集めよう</h2>
  return (
    <div className="send-goal">
      <h2>
        {more ? 'ほかのグループにも送ってみる？'
          : count === 0 ? (igFirst ? 'まずはInstagramで送ろう' : groups ? 'どのグループに送る？' : 'まずはグループLINEに送ろう')
          : <>{goal}通まで あと<b>{goal! - count}</b>通</>}
      </h2>
      <p className="muted-light">
        {more
          ? <>もう<b>{count}</b>通 届いています。{goal ? `${goal}通まで あと${goal - count}通。` : ''}まだ送っていないグループはありませんか？</>
          : count === 0
            ? igFirst ? 'DMのグループやストーリーにリンクを貼ると、たくさん届きます。' : '1人ずつ送るより、グループに貼るほうがたくさん届きます。'
            : next && next.at === goal
              ? `${goal}通とどくと、ポストを「${next.label}」に着せかえられます。`
              : 'まだ送っていないグループや友だちにも、リンクを送ってみよう。'}
      </p>
      {count > 0 && goal && (
        <div className="goal-bar" role="img" aria-label={`${goal}通のうち${count}通`}>
          <span style={{ width: `${Math.round((count / goal) * 100)}%` }} />
        </div>
      )}
      {count > 0 && goal && (
        <button type="button" className="reward-steps" onClick={onLook} aria-label="ポストの着せかえを見る">
          {REWARD_THEMES.map((r) => (
            <span key={r.id} className={`reward-step${r === next ? ' next' : ''}${r.at <= count ? ' open' : ''}`}>
              <span className="swatch" style={{ background: SWATCH[r.id].bg, ['--sw-r' as string]: SWATCH[r.id].r }} />
              <b>{r.label}</b>
              <small>{r.at <= count ? (theme === r.id ? '使用中' : '使えます') : `${r.at}通`}</small>
            </span>
          ))}
        </button>
      )}
    </div>
  )
}

function Countdown({ target, skew }: { target: number; skew: number }) {
  const [, tick] = useState(0)
  const ms = Math.max(0, target - (Date.now() + skew))
  // The last minute counts in seconds.
  const last = ms <= 60_000
  useEffect(() => {
    if (!ms) return
    const t = window.setTimeout(() => tick((n) => n + 1), last ? ms % 1000 || 1000 : Math.min(ms - 60_000, 30_000))
    return () => window.clearTimeout(t)
  })
  if (last) {
    const sec = Math.ceil(ms / 1000)
    return (
      <div className="countdown" role="timer" aria-label={`元旦まであと${sec}秒`}>
        <span className="cd-label">元旦まで あと</span>
        <span className="cd-cell"><b>{sec}</b>秒</span>
      </div>
    )
  }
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

/** A framed picture: this letter has a picture inside. */
const PICTURE = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="1.8" />
    <path d="m21 16-5-5-9 9" />
  </svg>
)

const SHARE_UP = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3v12M7 8l5-5 5 5" />
    <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </svg>
)

const LOCK = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </svg>
)

const PLUS = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
)

/** One letter: a 年賀はがき with the sender's sticker as its stamp. Opening swings the card away like a door. */
function Envelope({
  l, paint, isOwner, fresh, ready, opening, onClick, price,
}: { l: Letter; price?: number; paint: string; isOwner: boolean; fresh: boolean; ready: boolean; opening: boolean; onClick: () => void }) {
  const open = isOwner && ((l.opened && !!l.body) || opening)
  const cls = ['door', paint, 'filled']
  if (open) cls.push('open')
  else if (ready) cls.push('ready')
  if (l.mine) cls.push('mine')
  if (fresh && !open) cls.push('fresh')
  if (isSpecialStamp(l.sticker)) cls.push('sp')
  const charm = omamoriKind(l.omamori)
  if (charm && !open) cls.push('has-charm')
  const label = `${l.from}さんの年賀状${l.hasImage ? '・絵入り' : ''}${charm ? `・${charm.label}のお守りつき` : ''}${open ? '（開封済み）' : ready ? '（開封できます）' : '（封をしています）'}`
  const tag = price ? `今すぐ ¥${price}` : l.mine ? 'あなた' : ready && !opening ? '開けて！' : fresh ? '新着' : ''
  return (
    <button type="button" className={cls.join(' ')} onClick={onClick} aria-label={price ? `${label} 今すぐ読む ¥${price}` : label} data-sp={foilOf(l.sticker) ?? undefined}>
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
      {!open && l.hasImage && <span className="door-pic">{PICTURE}</span>}
      {charm && <Charm kind={l.omamori!} className="door-charm" />}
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
    setAdded(reminded(post.id))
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
  const remember = () => {
    markReminded(post.id)
    window.setTimeout(() => setAdded(true), 800)
  }
  return (
    <div className="remind-card">
      <Sticker s="hatsuhinode" className="remind-stk" decorative />
      <div className="remind-copy">
        <h2>{added ? '元旦の予定を用意しました' : '元旦に、すぐ戻ってこられるように'}</h2>
        <p>
          1月1日0時の予定を、カレンダーに入れておけます。時間になったら、ポストをつくったこのブラウザで開いてね。
        </p>
      </div>
      <div className="remind-acts">
        <a
          className={`btn btn-small ${added ? 'btn-ghost' : 'btn-gold'}`}
          href={href}
          target={android ? '_blank' : undefined}
          rel="noopener"
          onClick={() => { track('reminder_added', { via: android ? 'google' : 'ics' }); remember() }}
        >
          カレンダーに入れる
        </a>
      </div>
    </div>
  )
}

/**
 * Friend, after writing: 年賀状 are answered. Their own post lets this post's owner write back,
 * so it is one tap away, with the name already filled in.
 */
/** "ゆいのあけおめポスト" → "ゆい", so the prompt can name the owner. Other names give null. */
function ownerName(postName: string): string | null {
  const m = postName.trim().match(/^(.{1,12})のあけおめポスト$/)
  return m ? m[1] : null
}

/** The friend's own post as it will look, with the owner's reply already waiting in the first slot. */
function MiniPost({ name, theme, owner, plain }: { name: string; theme: string; owner: string | null; plain?: boolean }) {
  return (
    <div className="mini-post" data-theme={theme} aria-hidden="true">
      <span className="mini-plaque">{name || 'あなたのあけおめポスト'}</span>
      <div className="mini-grid">
        {!plain && <span className="mini-slot reply">{owner ?? '返事'}</span>}
        {Array.from({ length: plain ? 8 : 7 }, (_, i) => <span key={i} className="mini-slot" />)}
      </div>
      {!plain && <p>{owner ?? '持ち主'}からの返事が、ここに届きます</p>}
    </div>
  )
}

/**
 * On the post a writer made right after their letter: making it took them away from the page
 * that sells the お守り, so the offer follows them here as one row under the send buttons; a tap opens the same card.
 * `id`: this new post. The post written to is the one CreateForm noted for it.
 */
// The pop-up card: the friends who wrote stand on it with their stamps. The owner's, from the third letter on.
const CARD_FROM = 3
function CardRow({ post, unlocked, big, reload }: { post: Post; unlocked: boolean; big?: boolean; reload: () => void }) {
  // What lies over the page: the owner's card, or on the way to 特別版 its sample (`demo`), then the choice of a
  // plain card or 特別版 over the sample (`choose`), then the payment (`pay`).
  const [view, setView] = useState<'own' | 'demo' | 'choose' | 'pay' | null>(null)
  const [paying, setPaying] = useState(false)
  const [picking, setPicking] = useState(false)
  const [sheet, setSheet] = useState<'song' | 'lines' | null>(null)
  const n = lettersStep(post.letters.length)
  const sp = post.special
  // The song of a special card as it stands: from the page's data, then from asking while it is being made.
  const [made, setMade] = useState<Made | null>(sp?.made ?? null)
  useEffect(() => { setMade(sp?.made ?? null) }, [sp?.made])
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (made?.status !== 'making') return
    let gone = false
    const ask = () => api<{ made: Made | null }>(`/p/${post.id}/special?k=${ownerKey(post.id) ?? ''}`).then((r) => {
      if (gone || !r.made) return
      if (r.made.status !== 'making') track(r.made.status === 'done' ? 'special_song_done' : 'special_song_failed', r.made.reason ? { reason: r.made.reason } : {})
      setMade(r.made)
    }, () => {})
    ask()
    const id = setInterval(ask, 4000)
    return () => { gone = true; clearInterval(id) }
  }, [post.id, made?.status])
  const again = () => {
    setSaid('')
    api<{ made: Made | null }>(`/p/${post.id}/special/make`, { body: { k: ownerKey(post.id), again: true } }).then((r) => setMade(r.made), (err) => setSaid(errorText(err)))
  }
  const sale = !!sp && !sp.paid && !!post.payClient
  const paid = !!sp?.paid
  useEffect(() => { track('card_row_shown', { letters: n }) }, [post.id])
  useEffect(() => { if (sale) track('special_offer_shown', { letters: n }) }, [post.id, sale])
  useEffect(() => {
    if (!view) return
    const was = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = was }
  }, [!view])
  // The first ten who wrote stand on the card; on a special card, those the owner chose come first.
  const byId = [...post.letters].sort((a, b) => a.id - b.id)
  const chosen = paid && sp?.stand ? sp.stand.map((id) => byId.find((l) => l.id === id)).filter((l): l is Letter => !!l) : []
  const friends = [...chosen, ...byId.filter((l) => !chosen.includes(l))].map((l) => ({ name: l.from, sticker: l.sticker }))
  const many = post.letters.length > SPECIAL.stand
  // With 特別版 the card stands up and is turned by hand; without it the owner gets it as one picture.
  const done = made?.status === 'done'
  const card = { title: post.name, owner: ownerName(post.name) ?? '', friends, count: post.letters.length, lines: unlocked && made ? made.lines.map((l) => l.text) : [], sealed: !unlocked, special: paid, slots: paid && !done }
  const openedN = post.letters.filter((l) => l.opened).length
  // While 特別版 is on sale the card opens on its sample; the owner's own card is one choice further on.
  const enter = () => {
    setView(sale ? 'demo' : 'own')
    track('card_row_opened', big ? { letters: n, big: '1' } : { letters: n })
    if (sale) track('special_demo_opened', { letters: n })
  }
  const pick = (which: 'plain' | 'special') => {
    track('special_choice', { pick: which, letters: n })
    setView(which === 'plain' ? 'own' : 'pay')
  }
  return (
    <>
      {big ? (
        <button type="button" className="card-hero" onClick={enter}>
          <img src="/popup/cover.webp" alt="" width={96} height={136} />
          <span>
            <b>{sale ? <>みんなの年賀状が、<br />歌とカードになります</> : <>みんなの年賀状が<br />ポップアップカードに</>}</b>
            <small>{post.letters.length}人の切手と名前が並びます</small>
            <i>{sale ? '見本を見る' : 'カードをひらく'}</i>
          </span>
        </button>
      ) : (
        <button type="button" className="song-row card-row" onClick={enter}>
          <img src="/popup/cover.webp" alt="" width={40} height={56} loading="lazy" />
          {sale
            ? <span><b>みんなの年賀状が、歌とカードになります</b><small>書いてくれた友だちが切手と名前で並ぶカードと、年賀状の言葉でつくる歌</small></span>
            : <span><b>みんなの年賀状が、ポップアップカードになりました</b><small>書いてくれた友だちが切手と名前で並びます。画像で保存できます</small></span>}
          <i>{sale ? '見本を見る' : 'ひらく'}</i>
        </button>
      )}
      {paid && (
        <div className="card-up card-up-done">
          <b>特別版</b>
          <span>
            {!unlocked ? '予約ずみ。元旦に、歌にする年賀状をえらべます'
              : !made ? (openedN >= SPECIAL.pickMin ? '歌にする年賀状をえらびましょう' : `年賀状を${SPECIAL.pickMin}通あけると、歌にする年賀状をえらべます`)
              : made.status === 'making' ? '歌をつくっています… 2〜3分かかります。このページを開いたままお待ちください'
              : made.status === 'failed' ? (made.retry ? '歌をつくれませんでした。もういちど試せます' : '歌をつくれませんでした。全額を返金しますので、お問い合わせからご連絡ください')
              : `歌ができました「${made.title ?? ''}」`}
          </span>
          {unlocked && !made && openedN >= SPECIAL.pickMin && <button type="button" onClick={() => setSheet('song')}>年賀状をえらぶ</button>}
          {made?.status === 'failed' && made.retry && <button type="button" onClick={again}>もういちど つくる</button>}
          {done && <button type="button" onClick={() => setView('own')}>カードをひらいて歌をきく</button>}
          {done && <button type="button" onClick={() => setSheet('lines')}>カードのひとことをかえる</button>}
          {many && <button type="button" onClick={() => setPicking(true)}>並ぶ友だちをえらぶ</button>}
          {said && <span className="error" role="alert">{said}</span>}
        </div>
      )}
      {view === 'own' && paid && createPortal(
        <div className="card-full" role="dialog" aria-label="ポップアップカード">
          <PopupCard
            className="card-full-box"
            data={card}
            onOpened={() => track('card_opened', { letters: n })}
            onPicture={(step) => track('card_picture', { step, letters: n })}
          />
          {paid && many && <button type="button" className="card-full-up" onClick={() => setPicking(true)}>並ぶ友だちをえらぶ</button>}
          {done && made?.track
            ? <OwnSong src={`/api/p/${post.id}/special/song?k=${ownerKey(post.id) ?? ''}&v=${made.track}`} title={made.title ?? ''} />
            : (
              <p className="sp-own-song">
                <i aria-hidden="true">♪</i>
                <span>
                  <b>{made?.status === 'making' ? '歌をつくっています…' : unlocked ? 'ここで、あなたの歌が流れます' : '元旦に、ここであなたの歌が流れます'}</b>
                  <small>年賀状を{SPECIAL.pickMin}〜{SPECIAL.pickMax}通えらんで、歌とひとことにします</small>
                </span>
              </p>
            )}
          <button type="button" className="card-full-x" aria-label="とじる" onClick={() => setView(null)}>×</button>
        </div>,
        document.body,
      )}
      {view === 'own' && !paid && createPortal(
        <CardStill data={card} onClose={() => setView(null)} onStep={(step) => track('card_picture', { step, letters: n })} />,
        document.body,
      )}
      {sale && view && view !== 'own' && createPortal(
        <SpecialDemo
          quiet={view !== 'demo'}
          onEvent={(what) => track(what === 'opened' ? 'special_demo_card_opened' : what === 'song' ? 'special_sample_played' : 'special_sample_heard', { letters: n })}
          onMake={(sec) => { setView('choose'); track('special_make_tapped', { sec, letters: n }) }}
          onClose={() => { setView(null); track('special_demo_closed', { letters: n }) }}
        />,
        document.body,
      )}
      {sale && (view === 'choose' || view === 'pay') && createPortal(
        <div className="over-card">
          <Sheet
            title={view === 'choose' ? 'どちらのカードにしますか' : '特別版カード'}
            onClose={() => { if (!paying) { track('special_sheet_closed', { step: view }); setView('demo') } }}
          >
            {view === 'choose' ? (
              <div className="sp-choose">
                <button type="button" className="sp-opt sp-opt-gold" onClick={() => pick('special')}>
                  <span className="sp-opt-pic"><img src="/popup/sample-special.webp" alt="" width={400} height={404} /><u>♪ 歌つき</u></span>
                  <em aria-hidden="true"><s /><q /></em>
                  <b>特別版</b>
                  <small>歌・ひとこと・金のしるし</small>
                  <i>¥{sp!.yen.toLocaleString()}</i>
                </button>
                <button type="button" className="sp-opt" onClick={() => pick('plain')}>
                  <span className="sp-opt-pic"><img src="/popup/sample-plain.webp" alt="" width={400} height={404} /></span>
                  <em data-none="">歌なし・うごきません</em>
                  <b>ふつうのカード</b>
                  <small>切手と名前の画像 1枚</small>
                  <i>無料</i>
                </button>
              </div>
            ) : (
              <div className="kinen-offer sp-offer">
                {!unlocked && <p className="sp-when">歌とひとことは、<b>元旦に年賀状を開けてから</b>、年賀状を{SPECIAL.pickMin}〜{SPECIAL.pickMax}通えらんでつくります。金のしるしは、いますぐカードにつきます。</p>}
                <p className="charm-cost"><b>¥{sp!.yen.toLocaleString()}<small>（税込）</small></b><span>1回かぎり・自動更新なし・登録不要</span></p>
                <PassPay
                  item="special" postId={post.id} clientId={post.payClient!} live={!!post.payLive} yen={sp!.yen} order={{ k: ownerKey(post.id) ?? '' }} onBusy={setPaying}
                  label={`¥${sp!.yen.toLocaleString()}を支払う`}
                  onPaid={() => { setView('own'); reload() }}
                />
                <p className="kinen-fine">
                  {unlocked ? '' : '元旦（1月1日）より前なら、メールでのご連絡で全額を返金します。'}歌がつくれなかったときも全額を返金します。えらんだ年賀状の文は、歌をつくるためにAIのサービスへ送られます。
                </p>
                <button type="button" className="sp-back" disabled={paying} onClick={() => setView('choose')}>もどる</button>
              </div>
            )}
          </Sheet>
        </div>,
        document.body,
      )}
      {sheet === 'song' && paid && createPortal(
        <div className="over-card">
          <SongPicker post={post} onClose={() => setSheet(null)} onMade={(m) => { setSheet(null); setMade(m) }} />
        </div>,
        document.body,
      )}
      {sheet === 'lines' && made && createPortal(
        <div className="over-card">
          <LinesEditor post={post} made={made} onClose={() => setSheet(null)} onSaved={(lines) => { setSheet(null); setMade({ ...made, lines }) }} />
        </div>,
        document.body,
      )}
      {picking && paid && createPortal(
        <div className="over-card">
          <StandPicker post={post} letters={byId} first={chosen.map((l) => l.id)} onClose={() => setPicking(false)} onSaved={() => { setPicking(false); reload() }} />
        </div>,
        document.body,
      )}
    </>
  )
}

/** The song of the owner's special card, under the card: one button and its title. */
function OwnSong({ src, title }: { src: string; title: string }) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const [on, setOn] = useState(false)
  useEffect(() => () => audio.current?.pause(), [])
  const turn = () => {
    if (!audio.current) {
      const a = (audio.current = new Audio(src))
      a.onplay = () => setOn(true)
      a.onpause = () => setOn(false)
      a.onended = () => track('special_song_heard')
    }
    if (on) audio.current.pause()
    else audio.current.play().then(() => track('special_song_played'), () => {})
  }
  return (
    <div className="sp-demo-song sp-own-play">
      <button type="button" className="sp-play" data-on={on ? '' : undefined} onClick={turn} aria-label={on ? '歌をとめる' : '歌をきく'}><span /></button>
      <p><b>{title || 'あなたの歌'}</b><small>♪ みんなの年賀状からつくった歌</small></p>
    </div>
  )
}

/** After New Year the owner of a special card picks the opened letters its song is made from. */
function SongPicker({ post, onClose, onMade }: { post: Post; onClose: () => void; onMade: (m: Made | null) => void }) {
  const letters = post.letters.filter((l) => l.opened)
  const [ids, setIds] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const full = ids.length >= SPECIAL.pickMax
  async function go() {
    setBusy(true)
    setSaid('')
    try {
      const r = await api<{ made: Made | null }>(`/p/${post.id}/special/make`, { body: { k: ownerKey(post.id), picks: ids } })
      track('special_song_started', { picked: ids.length })
      onMade(r.made)
    } catch (err) {
      setSaid(errorText(err))
      setBusy(false)
    }
  }
  return (
    <Sheet title="歌にする年賀状" onClose={() => { if (!busy) onClose() }}>
      <p className="sp-pick-note">あけた年賀状から{SPECIAL.pickMin}〜{SPECIAL.pickMax}通えらんでください（{ids.length}/{SPECIAL.pickMax}）。えらんだ年賀状の言葉が、1曲の歌と、カードのひとことになります。<b>えらびなおしはできません。</b></p>
      <div className="sp-letters">
        {letters.map((l) => {
          const at = ids.indexOf(l.id)
          return (
            <button
              key={l.id} type="button" className="sp-letter" aria-pressed={at >= 0} data-on={at >= 0 ? '' : undefined} disabled={at < 0 && full}
              onClick={() => setIds((now) => (now.includes(l.id) ? now.filter((x) => x !== l.id) : now.length < SPECIAL.pickMax ? [...now, l.id] : now))}
            >
              <Sticker s={l.sticker} decorative />
              <span><b>{l.from}</b><small>{l.body ?? ''}</small></span>
              {at >= 0 && <i>{at + 1}</i>}
            </button>
          )
        })}
      </div>
      {said && <p className="error" role="alert">{said}</p>}
      <button type="button" className="btn btn-red" disabled={busy || ids.length < SPECIAL.pickMin} onClick={go}>{busy ? 'はじめています…' : ids.length < SPECIAL.pickMin ? `あと${SPECIAL.pickMin - ids.length}通えらぶ` : 'この年賀状で歌をつくる'}</button>
    </Sheet>
  )
}

/** The owner changes the lines on a special card: from each picked letter one of its own sentences, three in all. */
function LinesEditor({ post, made, onClose, onSaved }: { post: Post; made: Made; onClose: () => void; onSaved: (lines: Made['lines']) => void }) {
  const [choices, setChoices] = useState<LineChoices | null>(null)
  const [lines, setLines] = useState(made.lines)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  useEffect(() => {
    api<{ choices: LineChoices }>(`/p/${post.id}/special?k=${ownerKey(post.id) ?? ''}`).then((r) => setChoices(r.choices), (err) => setSaid(errorText(err)))
  }, [post.id])
  const full = lines.length >= SPECIAL.lines
  const tap = (letter: number, text: string) => setLines((now) => {
    const have = now.find((l) => l.letter === letter)
    if (have?.text === text) return now.filter((l) => l !== have)
    if (have) return now.map((l) => (l === have ? { letter, text } : l))
    return now.length < SPECIAL.lines ? [...now, { letter, text }] : now
  })
  async function save() {
    setBusy(true)
    setSaid('')
    try {
      const r = await api<{ lines: Made['lines'] }>(`/p/${post.id}/special/lines`, { body: { k: ownerKey(post.id), lines } })
      track('special_lines_saved', { lines: r.lines.length })
      onSaved(r.lines)
    } catch (err) {
      setSaid(errorText(err))
      setBusy(false)
    }
  }
  return (
    <Sheet title="カードのひとこと" onClose={() => { if (!busy) onClose() }}>
      <p className="sp-pick-note">カードにのせる言葉を{SPECIAL.lines}つまでえらべます（{lines.length}/{SPECIAL.lines}）。年賀状1通につき1つ。カードは画像で保存して人に見せられるので、見せてもよい言葉をえらんでください。</p>
      {!choices && !said && <p className="sp-pick-note">読みこんでいます…</p>}
      {choices?.map((c) => {
        const have = lines.find((l) => l.letter === c.letter)
        return (
          <div key={c.letter} className="sp-line-set">
            <b>{c.from}の年賀状</b>
            {c.lines.length ? c.lines.map((t) => (
              <button key={t} type="button" aria-pressed={have?.text === t} data-on={have?.text === t ? '' : undefined} disabled={!have && full} onClick={() => tap(c.letter, t)}>{t}</button>
            )) : <small>カードにのる長さの文がありません</small>}
          </div>
        )
      })}
      {said && <p className="error" role="alert">{said}</p>}
      <button type="button" className="btn btn-red" disabled={busy || !choices} onClick={save}>{busy ? '保存しています…' : lines.length ? 'このひとことにする' : 'ひとことをのせない'}</button>
    </Sheet>
  )
}

/** The owner of a special card picks whose stamps stand on it, in the order tapped. */
function StandPicker({ post, letters, first, onClose, onSaved }: { post: Post; letters: Letter[]; first: number[]; onClose: () => void; onSaved: () => void }) {
  const [ids, setIds] = useState<number[]>(first)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const full = ids.length >= SPECIAL.stand
  async function save() {
    setBusy(true)
    setSaid('')
    try {
      await api(`/p/${post.id}/special/stand`, { body: { k: ownerKey(post.id), stand: ids } })
      track('special_stand_saved', { chosen: ids.length })
      onSaved()
    } catch (err) {
      setSaid(errorText(err))
      setBusy(false)
    }
  }
  return (
    <Sheet title="カードに並ぶ友だち" onClose={() => { if (!busy) onClose() }}>
      <p className="sp-pick-note">{SPECIAL.stand}人までえらべます（{ids.length}/{SPECIAL.stand}）。えらばないと、先に書いてくれた{SPECIAL.stand}人が並びます。</p>
      <div className="sp-picks">
        {letters.map((l) => {
          const at = ids.indexOf(l.id)
          return (
            <button
              key={l.id} type="button" className="sp-pick" aria-pressed={at >= 0} data-on={at >= 0 ? '' : undefined} disabled={at < 0 && full}
              onClick={() => setIds((now) => (now.includes(l.id) ? now.filter((x) => x !== l.id) : now.length < SPECIAL.stand ? [...now, l.id] : now))}
            >
              <Sticker s={l.sticker} decorative />
              <span>{l.from}</span>
              {at >= 0 && <i>{at + 1}</i>}
            </button>
          )
        })}
      </div>
      {said && <p className="error" role="alert">{said}</p>}
      <button type="button" className="btn btn-red" disabled={busy} onClick={save}>{busy ? '保存しています…' : 'この並びにする'}</button>
    </Sheet>
  )
}

function CharmCarried({ id }: { id: string }) {
  const [to, setTo] = useState<Post | null>(null)
  const [open, setOpen] = useState(false)
  const load = useCallback(async () => {
    let wrote: string | null = null
    try { wrote = localStorage.getItem(`ap_wrote_to:${id}`) } catch {}
    if (!wrote || !/^[a-z0-9]{8}$/.test(wrote)) return
    try {
      setTo(await api<Post>(`/p/${wrote}?${new URLSearchParams({ w: writerKey() })}`))
    } catch {}
  }, [id])
  useEffect(() => { load() }, [load])
  const letter = to?.myLetter
  const offer = !!to && !!letter && !letter.opened && !to.closed && !!to.omamori && !!to.payClient
  const row = offer && !letter.omamori && !open
  useEffect(() => {
    if (row) track('omamori_row_shown')
  }, [row])
  if (!to || !letter || (!open && !row)) return null
  const owner = ownerName(to.name)
  if (!open) {
    return (
      // None of the first 60 writers shown this as a thin row under the in-app notice opened it: it now sits right under
      // the send card, with the charm drawn large enough to be seen and a button that says what a tap does.
      <button type="button" className="song-row charm-carried" onClick={() => { setOpen(true); track('omamori_row_opened') }}>
        <Charm kind={OMAMORI.kinds[0].id} className="row-charm" />
        <span><b>{owner ? `${owner}さん` : '友だち'}への年賀状に、お守りをつけませんか？</b><small>さっき投函した年賀状にかかって、元旦に一緒に届きます</small></span>
        <i>見てみる</i>
      </button>
    )
  }
  return (
    <OmamoriGift
      postId={to.id} owner={owner} from={letter.from} sticker={letter.sticker} given={letter.omamori ?? null}
      sale={to.omamori ?? null} clientId={to.payClient} live={!!to.payLive} reload={load}
      plaque={`${to.season}年 元旦`} hint={isUnlocked(to.season) ? '年賀状と一緒に開けられます' : '元旦まで封をしています'} unlocked={isUnlocked(to.season)}
    />
  )
}

function ReplyPrompt({
  post, letter, justWrote, flash, reload, onMine,
}: { post: Post; letter: MyLetter; justWrote: boolean; flash: (t: string) => void; reload: () => void; onMine: () => void }) {
  const [mine, setMine] = useState<{ id: string; k: string; name: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const latest = Object.entries(owned())
      .filter(([pid]) => pid !== post.id)
      .sort((a, b) => b[1].at - a[1].at)[0]
    setMine(latest ? { id: latest[0], k: latest[1].k, name: latest[1].name } : null)
  }, [post.id])

  const proof = !letter.replyPost && !mine && post.peers > 0
  useEffect(() => {
    if (proof && justWrote) track('peers_shown', { n: post.peers })
  }, [proof, justWrote, post.peers])

  // The invitation to make a post stands above the paid gifts: in experiment invite_first (2026-12-27 to 12-30) 25.3%
  // of writers made a post with the invitation first and 20.6% with the gifts first.

  const unlocked = isUnlocked(post.season)
  const sealed = unlocked
    ? 'ポストの持ち主がすぐに開けられます。開封されるまでは書き直せます。'
    : `${post.season}年1月1日0時にポストの持ち主が開けます。開けられるまでは何度でも書き直せます。`
  const charmSale = !!post.omamori && !!post.payClient
  const songGift = (
    <>
    <OmamoriGift
      postId={post.id} owner={ownerName(post.name)} from={letter.from} sticker={letter.sticker} given={letter.omamori ?? null}
      sale={post.omamori ?? null} clientId={post.payClient} live={!!post.payLive} reload={reload}
      plaque={`${post.season}年 元旦`} hint={unlocked ? '年賀状と一緒に開けられます' : '元旦まで封をしています'} unlocked={unlocked}
    />
    <SongGift
      fold={charmSale && !letter.omamori}
      postId={post.id} letter={letter.id} owner={ownerName(post.name)} from={letter.from} body={letter.body} opened={letter.opened} song={letter.song ?? null}
      sale={post.song ?? null} clientId={post.payClient} live={!!post.payLive} reload={reload}
    />
    </>
  )
  if (letter.replyPost) {
    if (!justWrote) return <>{songGift}<QuizCard place="after_letter" unlocked={unlocked} /><KujiCard post={post} /></>
    return (
      <>
      {songGift}
      <div className="notice">
        <h2>年賀状を投函しました 💌</h2>
        <p className="muted">{sealed}</p>
        <p className="muted" style={{ margin: 0 }}>あなたのポストのことも、持ち主に知らせてあります。</p>
        <Link to="/p/$id" params={{ id: letter.replyPost }} className="btn btn-ghost btn-small" style={{ marginTop: 12 }}>
          自分のポストにもどる
        </Link>
      </div>
      <QuizCard place="after_letter" unlocked={unlocked} />
      <KujiCard post={post} />
      </>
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

  const owner = ownerName(post.name)
  const who = owner ?? '持ち主'
  return (
    <>
      <div className="sent-row" role="status">
        <svg className="sent-env" viewBox="0 0 34 26" aria-hidden="true">
          <rect x="1" y="1" width="32" height="24" rx="4" />
          <path d="M2 3l15 11L32 3" />
        </svg>
        <div className="sent-copy">
          <b>{justWrote ? '投函しました' : 'あなたの年賀状は投函ずみ'}</b>
          <span>{letter.opened ? '持ち主が開けました' : unlocked ? '持ち主がすぐに開けられます' : '元旦まで封をしたまま届きます'}</span>
        </div>
        <button type="button" className="btn-link" onClick={onMine}>
          {letter.opened ? '見る' : '書き直す'}
        </button>
      </div>
      {/* Above the invitation to make a post: the season ends in days, and what is left of its visitors is sent on to すごクイズ. */}
      <QuizCard place="after_letter" unlocked={unlocked} />
      <div className="notice reply-prompt" id="reply">
        {mine ? (
          <>
            <h2>{who}から返事の年賀状をもらおう</h2>
            <p className="reply-why">あなたのポストを知らせると、{who}に知らせが届いて<b>返事の年賀状</b>をもらえます。</p>
            <div className="reply-row">
              <button type="button" className="btn btn-red" disabled={busy} onClick={share}>
                「{mine.name || 'あなたのポスト'}」を知らせる
              </button>
              <a href="#own" className="btn-link" onClick={() => track('cta_own_post', { from: 'after_letter' })}>
                新しくつくる
              </a>
            </div>
          </>
        ) : (
          <>
            {proof && (
              <p className="invite-peers">ここに年賀状を書いた友だちのうち、<b>{post.peers}人</b>が自分のポストをつくりました</p>
            )}
            <h2 className="invite-title">{letter.from}さんにも、<br />年賀状が届くポストを</h2>
            <p className="invite-why">
              つくると<b>{who}</b>に知らせが届いて、<b>返事の年賀状</b>をもらえます。
            </p>
            <CreateForm
              placement="after_letter"
              compact
              dots
              replyTo={post.id}
              initialName={`${letter.from}のあけおめポスト`}
              submitLabel={`つくって、${who}に知らせる`}
              preview={(name, theme) => <MiniPost name={name} theme={theme} owner={owner} />}
            />
          </>
        )}
      </div>
      {songGift}
      {/* Under the invitation: nearly everyone who makes a post after writing does so within two minutes, so the fortune mustn't come first. */}
      <KujiCard post={post} />
    </>
  )
}

/** The sealed card on its own, as the sender and the receiver of a gift see it. */
function GiftCard({ from, sticker }: { from: string; sticker?: string }) {
  return (
    <div className="gift-card" aria-hidden="true">
      <Hagaki from={from} sticker={sticker} />
    </div>
  )
}

/**
 * 先に出す年賀状, the sender's page for a post made for a friend who has not received it yet:
 * write the letter, then send the friend the link they receive the post with. The sender's own post, if there is one,
 * is told to the friend, so a reply can come back.
 */
function GiftSend({
  post, unlocked, hasDraft, flash, reload, onWrite, onMine,
}: {
  post: Post; unlocked: boolean; hasDraft: boolean; flash: (t: string) => void; reload: () => void; onWrite: () => void; onMine: () => void
}) {
  const to = ownerName(post.name) ?? post.name
  const letter = post.myLetter
  const [gift, setGift] = useState<{ g: string; to: string; at: number } | null>(null)
  const [mine, setMine] = useState<{ id: string; k: string; name: string } | null | undefined>(undefined)
  useEffect(() => {
    setGift(giftOf(post.id))
    const latest = Object.entries(owned()).sort((a, b) => b[1].at - a[1].at)[0]
    setMine(latest ? { id: latest[0], k: latest[1].k, name: latest[1].name } : null)
  }, [post.id])
  // My own post goes along with the letter, so the friend can write back.
  const linked = useRef(false)
  useEffect(() => {
    if (!letter || letter.replyPost || !mine || linked.current) return
    linked.current = true
    linkReply(post.id, mine.id, mine.k).then(() => { track('reply_linked', { via: 'gift' }); reload() }, () => {})
  }, [post.id, letter, mine, reload])

  const text = unlocked
    ? `${to}へ年賀状を出したよ📮 このリンクから受け取って、開けてみてね`
    : `${to}へ年賀状を出したよ📮 中身は元旦0時までのお楽しみ。このリンクから受け取ってね`
  return (
    <>
      <div className="cal-head">
        <div className="kicker">こちらから先に出す年賀状</div>
        <h1>{to}さんへの年賀状</h1>
        <p>
          {!letter
            ? `年賀状を書くと、${to}さんに届けるリンクができます。${to}さんがポストを持っていなくても大丈夫。`
            : unlocked
              ? `リンクを送ると、${to}さんが受け取って、すぐに開けられます。`
              : `リンクを送ると、${to}さんが受け取れます。中身は${post.season}年1月1日0時まで開きません。`}
        </p>
      </div>
      <GiftCard from={letter?.from ?? ''} sticker={letter?.sticker} />
      {!letter ? (
        <div className="cal-actions" style={{ marginTop: 0 }}>
          <button type="button" className="btn btn-gold btn-main" onClick={onWrite}>
            {hasDraft ? '書きかけの年賀状をつづける' : `${to}さんに年賀状を書く`}
          </button>
        </div>
      ) : (
        <>
          <div className="notice gift-box">
            <h2>{to}さんに届けよう</h2>
            {gift ? (
              <>
                <p>
                  LINEで{to}さんとのトークに送ってね。受け取った人のポストになるので、<b>{to}さんだけ</b>に送ろう。
                </p>
                <button
                  type="button"
                  className="btn btn-green"
                  onClick={() => { track('gift_sent', { via: 'line' }); openOut(lineHref(text, giftUrl(post.id, gift.g, 'line'))) }}
                >
                  <span className="sh-ic">{ShareIcon.line}</span>LINEで送る
                </button>
                <div className="gift-more">
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => {
                      track('gift_sent', { via: 'copy' })
                      copyText(`${text}\n${giftUrl(post.id, gift.g, 'copy')}`).then((ok) => flash(ok ? 'メッセージとリンクをコピーしました' : 'コピーできませんでした'))
                    }}
                  >
                    リンクをコピー
                  </button>
                  <button type="button" className="btn-link" onClick={onMine}>
                    年賀状を書き直す
                  </button>
                </div>
              </>
            ) : (
              <p style={{ margin: 0 }}>
                届けるリンクは、この年賀状を書いたブラウザにだけ残っています。書いたときのブラウザで、このページを開いてください。
              </p>
            )}
          </div>
          {letter.replyPost ? (
            <p className="muted-light gift-note">
              {to}さんからの返事は、あなたのポストに届きます。<Link to="/p/$id" params={{ id: letter.replyPost }} search={{}}>自分のポストを見る</Link>
            </p>
          ) : mine === null ? (
            <div className="notice reply-prompt">
              <h2 className="invite-title">返事を受け取るポストをつくろう</h2>
              <p className="invite-why">
                つくっておくと、{to}さんが受け取ったときに<b>返事の年賀状</b>を書けます。リンクを送ったあとでどうぞ。
              </p>
              <CreateForm
                placement="gift"
                compact
                dots
                replyTo={post.id}
                initialName={`${letter.from}のあけおめポスト`}
                submitLabel="ポストをつくる"
              />
            </div>
          ) : null}
          <div className="cal-actions">
            <Link to="/send" className="btn btn-ghost" onClick={() => track('cta_gift', { from: 'gift' })}>
              ほかの友だちにも出す
            </Link>
          </div>
        </>
      )}
    </>
  )
}

/**
 * 先に出す年賀状, the friend's page: a letter is waiting for them in a post made in their name.
 * Receiving it makes the post theirs (it gets an owner key of its own); the letter opens on New Year's Day like any other.
 */
function GiftReceive({
  post, giftKey, unlocked, skew, onDone,
}: { post: Post; giftKey: string; unlocked: boolean; skew: number; onDone: (ownerKey: string, name: string) => void }) {
  const first = post.letters[0] ?? null
  const [name, setName] = useState(post.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => track('gift_opened'), [])
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const r = await api<{ ownerKey: string; name: string }>(`/p/${post.id}/claim`, { body: { g: giftKey, w: writerKey(), name } })
      track('gift_claimed')
      onDone(r.ownerKey, r.name)
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }
  return (
    <div className="cal-page" data-theme={post.theme} data-role="friend">
      <Twinkle count={30} />
      <div className="wrap">
        <div className="cal-head">
          <div className="kicker">{post.season}年 {etoOf(post.season)}年の年賀状</div>
          <h1>{first ? `${first.from}さんから、年賀状が届いています` : '年賀状のポストが届いています'}</h1>
          <p>
            {unlocked
              ? '受け取ると、すぐに開けられます。'
              : `中身は${post.season}年1月1日0時（日本時間）に開けられます。それまで、封をしたままお預かりします。`}
          </p>
          {post.letters.length > 1 && (
            <div className="stats">
              <span className="chip">{post.letters.length}通 届いています</span>
            </div>
          )}
          {!unlocked && <Countdown target={post.unlockAt} skew={skew} />}
        </div>
        {first && <GiftCard from={first.from} sticker={first.sticker} />}
        <form className="notice gift-box" onSubmit={submit}>
          <h2>あなたのポストで受け取ろう</h2>
          <p>
            受け取ると、ここが<b>あなたのあけおめポスト</b>になります。ほかの友だちの年賀状も、同じポストに集められます。
          </p>
          <label className="field">
            ポストの名前
            <input className="input" value={name} maxLength={LIMITS.name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </label>
          <button className="btn btn-red" disabled={busy}>
            {busy ? '受け取っています…' : '年賀状を受け取る'}
          </button>
          <p className="create-note">無料です。メールも登録もいりません。</p>
          {error && <p className="error">{error}</p>}
        </form>
      </div>
    </div>
  )
}

/**
 * A thank-you for posting a letter: this year's おみくじ, drawn once per browser. Before the draw it is one row, so the
 * invitation to make a post stays on the first screen; the result can be sent on with the link to this post.
 */
/** Said once, right after the draw, above the share buttons. */
const KUJI_NUDGE: Record<string, string> = {
  daikichi: '大吉！ストーリーで自慢しよう',
  chukichi: 'ストーリーでおすそわけしよう',
  shokichi: 'ストーリーでおすそわけしよう',
  kichi: 'ストーリーでおすそわけしよう',
  suekichi: '末吉は上り調子。見せちゃおう',
}

function KujiCard({ post }: { post: Post }) {
  const [kuji, setKuji] = useState<Kuji | null>(null)
  const [fresh, setFresh] = useState(false)
  const pics = usePics()
  useEffect(() => setKuji(kujiOf(post.season)), [post.season])
  if (!kuji) {
    return (
      <div className="sent-row kuji-row">
        <span className="kuji-box" aria-hidden="true">籤</span>
        <div className="sent-copy">
          <b>{post.season}年のおみくじ</b>
          <span>投函のお礼です。引けるのは1年に1回</span>
        </div>
        <button
          type="button"
          className="btn btn-gold btn-small"
          onClick={() => {
            const k = drawKuji(post.season)
            track('kuji_drawn', { rank: kujiText(k).key })
            track('share_prompt_shown', { at: 'kuji', rank: kujiText(k).key })
            setFresh(true)
            setKuji(k)
          }}
        >
          引く
        </button>
      </div>
    )
  }
  const t = kujiText(kuji)
  const owner = ownerName(post.name)
  /** Just drawn: the moment to ask. Clicks then also count as answers to the ask. */
  const asked = (via: string) => fresh && track('share_prompt_clicked', { at: 'kuji', via, rank: t.key })
  const text = `${post.season}年のおみくじは「${t.rank}」でした🎍 ${owner ? `${owner}の` : ''}あけおめポストに年賀状を書くと引けるよ`
  // The story picture names no one; the copied link (for the Link sticker) leads to the post it was drawn on.
  const picId = `kuji:${post.season}:${post.theme}:${kuji.rank}:${kuji.word}:${kuji.item}`
  const makePic = () => makeKujiPic({ theme: post.theme, season: post.season, rank: t.rank, word: t.word, item: t.item })
  return (
    <div className={`kuji${fresh ? ' fresh' : ''}`} role="status">
      <p className="kuji-kicker">{post.season}年のおみくじ</p>
      <p className="kuji-rank">{t.rank}</p>
      <p className="kuji-word">{t.word}</p>
      <p className="kuji-item">ラッキーアイテム<b>{t.item}</b></p>
      {fresh && <p className="kuji-nudge">{KUJI_NUDGE[t.key]}</p>}
      <div className={`kuji-send${fresh ? ' asked' : ''}`}>
        <button
          type="button"
          className="btn btn-green btn-small"
          onClick={() => { asked('line'); track('kuji_shared', { via: 'line', rank: t.key }); openOut(lineHref(text, shareUrl(post.id, 'line', 'kuji'))) }}
        >
          <span className="sh-ic">{ShareIcon.line}</span>結果をLINEで送る
        </button>
        <button
          type="button"
          className={`btn btn-ig${fresh ? '' : ' btn-small'}`}
          onPointerEnter={() => pics.prepare(picId, makePic)}
          onTouchStart={() => pics.prepare(picId, makePic)}
          disabled={pics.busy === 'kuji'}
          onClick={() => {
            asked('instagram')
            track('kuji_shared', { via: 'instagram', rank: t.key })
            pics.share('kuji', picId, makePic, { via: 'instagram', file: `akeomepost-kuji-${post.season}.png`, link: shareUrl(post.id, 'instagram', 'kuji') })
          }}
        >
          <span className="sh-ic">{ShareIcon.instagram}</span>
          {pics.busy === 'kuji' ? 'つくっています…' : fresh ? 'ストーリーに投稿' : 'ストーリーに'}
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => { asked('x'); track('kuji_shared', { via: 'x', rank: t.key }); openOut(xHref(text, shareUrl(post.id, 'x', 'kuji'))) }}
        >
          Xに書く
        </button>
      </div>
      {pics.shown && <PicViewer shown={pics.shown} post={post} onClose={pics.close} />}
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

/**
 * Owner: most friends who write have no post, so there is nowhere to write back to. The owner asks them for one in their
 * own words, in the group the link went to; the link opens this post, where the form is right under the friend's letter.
 */
const REPLY_ASK = '年賀状を書いてくれてありがとう📮 返事を書きたいので、自分のポストもつくってね。このリンクからつくれます（10秒・登録なし）'

function ReplyAsk({ post, igFirst, flash }: { post: Post; igFirst: boolean; flash: (t: string) => void }) {
  const waiting = post.letters.filter((l) => !l.mine && !l.replyPost).length
  const letters = lettersStep(post.letters.length)
  const shown = waiting > 0
  useEffect(() => {
    if (shown) track('reply_ask_shown', { waiting: lettersStep(waiting) })
    // Once per visit: a letter arriving meanwhile isn't another showing.
  }, [shown, post.id])
  if (!shown) return null
  const url = (via: string) => `${shareUrl(post.id, via, 'owner')}&utm_campaign=reply_ask`
  const copy = async (via: 'instagram' | 'copy') => {
    const ok = await copyText(`${REPLY_ASK}\n${url(via)}`)
    if (via === 'copy') track('link_copied', { from: 'reply_ask', letters })
    else track('link_shared', { from: 'reply_ask', via, letters })
    flash(ok ? 'メッセージをコピーしました。DMやグループに貼ってね' : 'コピーできませんでした')
  }
  return (
    <div className="notice reply-ask">
      <h2>年賀状をくれた人に、<br />返事を書こう</h2>
      <p>
        まだポストがない友だちが<b>{waiting}人</b>います。ポストをつくってもらうと、あなたから返事の年賀状を届けられます。
      </p>
      <div className="row">
        {igFirst ? (
          <button type="button" className="btn btn-ig" onClick={() => copy('instagram')}>
            <span className="sh-ic">{ShareIcon.instagram}</span>Instagramでお願いする
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-green"
            onClick={() => { track('link_shared', { from: 'reply_ask', via: 'line', letters }); openOut(lineHref(REPLY_ASK, url('line'))) }}
          >
            <span className="sh-ic">{ShareIcon.line}</span>LINEでお願いする
          </button>
        )}
        <button type="button" className="btn-link" onClick={() => copy('copy')}>メッセージをコピー</button>
      </div>
    </div>
  )
}

/** Only from the sheet that says what this link is: owners took it for the invitation and sent it to their friends (2026-12-25). */
function copyOwner(id: string, flash: (t: string) => void) {
  const k = ownerKey(id)
  if (!k) return
  copyText(ownerUrl(id, k)).then(() => flash('自分用のリンクをコピーしました。友だちには送らないでね。'))
  track('owner_link_copied')
}

/**
 * Inside LINE, Instagram or TikTok the page has its own storage: the post is remembered only in that app.
 * Ask the owner to keep the owner link, and from LINE offer to reopen it in the phone's browser.
 */
function InAppNotice({ app, id, onLink }: { app: Exclude<InApp, null>; id: string; onLink: () => void }) {
  const k = ownerKey(id)
  if (!k) return null
  return (
    <div className="notice inapp">
      <h2>{IN_APP_NAME[app]}の中で開いています</h2>
      <p>
        このままだと、ポストは{IN_APP_NAME[app]}の中にだけ記憶されます。Safari・Chromeでも開けるように、自分用のリンク（持ち主用リンク）を保存しておこう。<b>友だちには送らないでね。</b>
      </p>
      <div className="row">
        {app === 'line' && (
          <a className="btn btn-gold btn-small" href={externalUrl(ownerUrl(id, k))} onClick={() => track('open_external')}>
            ブラウザで開く
          </a>
        )}
        <button type="button" className="btn-link" onClick={onLink}>
          自分用のリンクを保存
        </button>
      </div>
    </div>
  )
}

/** An app with its own browser and messages, which has no private tabs. */
const isApp = (m: MadeIn) => m === 'line' || m === 'instagram' || m === 'facebook' || m === 'tiktok' || m === 'x'

/** How an owner gets back to the app their post was made in. `here`: the app they are in now is the same one. */
function BackToApp({ madeIn, here }: { madeIn: MadeIn; here: boolean }) {
  const name = MADE_IN[madeIn]
  const app = isApp(madeIn)
  // The same browser and still no owner: a private tab forgets its posts when it is closed (seen 2027-01-01), as another phone never knew them.
  if (here) {
    return (
      <ul>
        {!app && madeIn !== 'pc' && <li><b>プライベートタブ（シークレットタブ）でつくった</b>：そのタブが残っていれば、そこで開く</li>}
        <li><b>別の{madeIn === 'pc' ? 'パソコンやブラウザ' : 'スマホ'}でつくった</b>：つくったときの{madeIn === 'pc' ? 'もの' : 'スマホ'}で開く</li>
        <li><b>「自分用のリンク」を保存した</b>：そのリンクで開く</li>
      </ul>
    )
  }
  if (madeIn === 'pc') return <p>ポストをつくったパソコンの、同じブラウザで開いてください。</p>
  return (
    <ol>
      <li>下のボタンで、ポストのリンクをコピー</li>
      {madeIn === 'line' ? <li>LINEで自分だけのトークに送って、タップ</li>
        : madeIn === 'instagram' ? <li>InstagramのDMで自分に送って、タップ</li>
        : app ? <li>{name}のメッセージで自分に送って、タップ</li>
        : <li>{name}を開いて、上の検索らんに貼りつけて開く</li>}
    </ol>
  )
}

/**
 * A visitor after New Year who may be the owner in the wrong app: the first questions after midnight were all "I can't
 * open my cards" (2027-01-01). Names the app the post was made in where it is known, else says which app to use by the
 * one they are in. `onAsk`: this browser holds the owner key of someone who said they were a friend, so one tap brings
 * the question back.
 */
function WrongAppNotice({ id, app, madeIn, flash, onAsk, onMore }: { id: string; app: InApp; madeIn: MadeIn | null; flash: (t: string) => void; onAsk: (() => void) | null; onMore: () => void }) {
  const kind = onAsk ? 'aside' : 'app'
  const [now] = useState(() => (typeof navigator === 'undefined' ? null : madeInOf(navigator.userAgent)))
  useEffect(() => {
    track('wrong_app_shown', { app: app ?? 'browser', kind, made: madeIn ?? 'unknown', same: madeIn ? String(now === madeIn) : 'unknown' })
  }, [id])
  const here = !!madeIn && now === madeIn
  return (
    <div className="notice wrong-app">
      <h2>このポストをつくった方へ</h2>
      {onAsk ? (
        <p>「友だち」をえらんだため、いまは友だちの画面です。つくった本人なら、下のボタンから年賀状を開けられます。</p>
      ) : madeIn ? (
        <>
          {here
            ? <p>このポストは、いまと同じ<b>{MADE_IN[madeIn]}</b>でつくられました。本人なのに年賀状を読めないときは：</p>
            : <p>このポストは<b>{MADE_IN[madeIn]}</b>でつくられました。いまは{now ? <><b>{MADE_IN[now]}</b>で開いているので</> : '別のアプリで開いているので'}、年賀状を読めません。</p>}
          <BackToApp madeIn={madeIn} here={here} />
        </>
      ) : (
        <>
          <p>年賀状は、<b>ポストをつくったときのアプリ</b>で開くと読めます。いまは<b>{now ? MADE_IN[now] : app ? IN_APP_NAME[app] : 'SafariやChromeなど'}</b>で開いています。</p>
          <ul>
            {app !== 'line' && <li><b>LINEでつくった</b>：LINEのトークに送ったリンクをタップ</li>}
            {app !== 'instagram' && <li><b>Instagramでつくった</b>：Instagramの中でリンクをタップ</li>}
            {app && <li><b>SafariやChromeでつくった</b>：{app === 'line' ? '下のボタンをタップ' : 'そのアプリでこのページを開く'}</li>}
          </ul>
        </>
      )}
      <div className="row">
        {onAsk ? (
          <button type="button" className="btn btn-gold btn-small" onClick={() => { track('wrong_app_ask'); onAsk() }}>つくった本人です</button>
        ) : madeIn ? !here && madeIn !== 'pc' && (
          <button
            type="button" className="btn btn-gold btn-small"
            onClick={() => { track('owner_help_copied', { from: 'notice', made: madeIn }); copyText(`${SITE_URL}/p/${id}`).then((ok) => flash(ok ? `コピーしました。${MADE_IN[madeIn]}で開いてね。` : 'コピーできませんでした。')) }}
          >
            リンクをコピー
          </button>
        ) : app === 'line' && (
          <a className="btn btn-gold btn-small" href={externalUrl(`${SITE_URL}/p/${id}`)} onClick={() => track('owner_help_out', { from: 'notice' })}>SafariやChromeで開く</a>
        )}
        <button type="button" className="btn-link" onClick={onMore}>くわしく見る</button>
      </div>
    </div>
  )
}

/** The owner gives the post another name. The link and the letters stay as they are. */
function RenameSheet({ post, from, onClose, onSaved }: { post: Post; from: string; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(post.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { track('rename_opened', { from }) }, [])
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (name.trim() === post.name) return onClose()
    setBusy(true)
    setError('')
    try {
      await api(`/p/${post.id}/settings`, { body: { k: ownerKey(post.id), name } })
      track('post_renamed', { from })
      onSaved()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }
  return (
    <Sheet title="ポストの名前を変える" onClose={onClose}>
      <form className="ask-name" onSubmit={submit}>
        <p>リンクも、届いた年賀状も、そのままです。友だちにも新しい名前で見えます。</p>
        <input autoFocus value={name} maxLength={LIMITS.name} onChange={(e) => setName(e.target.value)} placeholder="例：ゆいのあけおめポスト" aria-label="ポストの名前" autoComplete="off" enterKeyHint="done" />
        <button className="btn btn-red" disabled={busy || !name.trim()}>{busy ? '変えています…' : 'この名前にする'}</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </Sheet>
  )
}

function OwnerTools({ post, flash, reload, onLink, onLook, onRename }: { post: Post; flash: (t: string) => void; reload: () => void; onLink: () => void; onLook: () => void; onRename: () => void }) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const k = ownerKey(post.id)!
  const hasLetters = post.letters.some((l) => l.opened)
  return (
    <div className="owner-tools">
      <h2>持ち主用リンク（自分専用）</h2>
      <p>
        <b>別のスマホやパソコン、LINEアプリの中で開くとき</b>に使います。このリンクがあれば誰でも年賀状を開けてしまうので、人には送らないでください。
      </p>
      <div className="row">
        <button className="btn btn-ghost btn-small" onClick={onLink}>
          自分用のリンクを保存
        </button>
      </div>
      <details className="owner-more">
        <summary>ポストの設定</summary>
        <div className="row">
          <button className="btn btn-ghost btn-small" onClick={onRename}>
            名前を変える
          </button>
          <button className="btn btn-ghost btn-small" onClick={onLook}>
            着せかえ
          </button>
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
          {confirmDelete && hasLetters && (
            <>
              <b>削除すると元にもどせません。</b>残したい年賀状は、先に<Link to="/p/$id/album" params={{ id: post.id }}>アルバム</Link>を印刷するか、画像で保存してください。
              <br />
            </>
          )}
          年賀状は、あなたが削除するまで残ります。ただし、13か月のあいだ一度も開かれなかったポストは自動で削除されます。
        </p>
      </details>
    </div>
  )
}

function ModalFrame({ children, onClose, sticker, center, full, backRef }: {
  children: React.ReactNode; onClose: () => void; sticker?: string
  /** A letter being read: centred, like the sheets that carry a sticker. */
  center?: boolean
  /** Phones: a full-screen page with a fixed footer instead of a bottom sheet. */
  full?: boolean; backRef?: React.Ref<HTMLDivElement>
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-back" ref={backRef} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${sticker ? ' has-stk' : ''}${sticker || center ? ' ctr' : ''}${full ? ' full' : ''}`} role="dialog" aria-modal="true">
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

/** The picture on my letter while writing: the one already sent, a newly chosen one, or none. */
type Pick = { kind: 'sent'; url: string } | { kind: 'new'; prep: Prepared; url: string } | null

const mb = (n: number) => `${(n / 1_000_000).toFixed(n < 1_000_000 ? 2 : 1)}MB`
const imageError = (e: unknown) => (e instanceof Error && ERRORS[e.message]) || errorText(e)

function WriteModal({ post, onClose, onDone }: { post: Post; onClose: () => void; onDone: (updated: boolean) => void }) {
  const mine = post.myLetter
  // What was being written here last time and never arrived comes back first.
  const [kept] = useState(() => draftOf(post.id))
  const [help, setHelp] = useState(false)
  const [from, setFrom] = useState(kept?.from || (mine?.from ?? lastFrom()))
  const [sticker, setSticker] = useState<string>(
    kept && isSticker(kept.sticker) ? kept.sticker : mine && isSticker(mine.sticker) ? mine.sticker : STICKERS[0],
  )
  // The picture side: a draft's choice first, then the letter's own (an older letter's defaults).
  const [face] = useState(() => (mine ? faceOf(mine) : null))
  const [greet, setGreet] = useState<string>(GREETS.find((g) => g.id === kept?.greet)?.id ?? face?.greet.id ?? GREETS[0].id)
  const [tone, setTone] = useState<string>(TONES.find((t) => t.id === kept?.tone)?.id ?? face?.tone.id ?? TONES[0].id)
  const [design, setDesign] = useState<string>(DESIGNS.find((d) => d.id === kept?.design)?.id ?? face?.design.id ?? DESIGNS[0].id)
  const [body, setBody] = useState(kept?.body ?? mine?.body ?? '')
  const [pick, setPick] = useState<Pick>(
    mine?.image ? { kind: 'sent', url: imageUrl(post.id, mine.id, mine.image, { w: writerKey() }) } : null,
  )
  const [busy, setBusy] = useState(false)
  const [again, setAgain] = useState(0)
  const [error, setError] = useState('')
  const [faceOpen, setFaceOpen] = useState(false)
  // The other stamps: open from the start when the letter already carries one of them.
  const [moreStamps, setMoreStamps] = useState(() => !TOP_STICKERS.includes(sticker))
  // Which blank field stopped 投函: said beside it, since in-app browsers often hide the browser's own bubble.
  const [missing, setMissing] = useState<'body' | 'from' | null>(null)
  // The name asked for in a sheet of its own; null while the sheet is shut.
  const [askName, setAskName] = useState<string | null>(null)
  const bodyEl = useRef<HTMLTextAreaElement>(null)
  const fromEl = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (pick?.kind === 'new') URL.revokeObjectURL(pick.url) }, [pick])
  useEffect(() => { if (draftCameBack(post.id, kept)) track('draft_restored') }, [post.id, kept])
  // Where the form loses people: opened, 投函 tapped, the send reached, a send that takes long, closed without posting.
  const typed = useRef(false)
  typed.current = !!body.trim()
  useEffect(() => {
    track('letter_form_opened', { draft: kept ? 1 : 0, rewrite: mine ? 1 : 0 })
    return () => { if (!posted.current) track('letter_form_closed', { typed: typed.current ? 1 : 0 }) }
  }, [])
  const open = useRef(true)
  const posted = useRef(false)
  useEffect(() => { open.current = true; return () => { open.current = false } }, [])
  // Kept in this browser as it is typed, until it is posted.
  useEffect(() => {
    if (posted.current) return
    const same = mine && mine.body === body && mine.from === from && mine.sticker === sticker && face?.greet.id === greet && face?.tone.id === tone && face?.design.id === design
    if (!body.trim() || same) forgetDraft(post.id)
    else saveDraft(post.id, { from, sticker, greet, tone, design, body })
  }, [post.id, mine, face, from, sticker, greet, tone, design, body])

  const lines = bodyLinesOf(body).length
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const blank = !body.trim() ? 'body' : !from.trim() ? 'from' : null
    setMissing(blank)
    // Lines past the eighth are not kept by the server: a writer lost the end of a letter without a word (2026-12-30).
    if (blank !== 'body' && lines > LIMITS.bodyLines) {
      track('letter_invalid', { field: 'lines', n: lines })
      bodyEl.current?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
      bodyEl.current?.focus({ preventScroll: true })
      return
    }
    if (blank === 'from') {
      // The name is the one thing most often forgotten (1 writer in 6): ask for it here, over the letter, and go on.
      track('letter_invalid', { field: blank })
      setAskName('')
      return
    }
    if (blank) {
      track('letter_invalid', { field: blank })
      const el = blank === 'body' ? bodyEl.current : fromEl.current
      el?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
      el?.focus({ preventScroll: true })
      return
    }
    void send(sticker)
  }
  /** The name asked for after 投函 was pressed without one: fills 差出人 and posts the letter. */
  function sendNamed(e: React.FormEvent) {
    e.preventDefault()
    const name = (askName ?? '').trim()
    if (!name) return
    setFrom(name)
    setMissing(null)
    setAskName(null)
    track('letter_name_given')
    void send(sticker, name)
  }
  async function send(sticker: string, name: string = from) {
    setBusy(true)
    setError('')
    setAgain(0)
    track('letter_submit', { image: pick?.kind === 'new' ? 1 : 0 })
    const slow = window.setTimeout(() => track('letter_slow', { online: navigator.onLine ? 1 : 0 }), 10_000)
    let saved = false
    let tries = 0
    const wait = (n: number) => { tries = n; setAgain(n) }
    const alive = () => open.current
    try {
      const r = await sendPatiently(
        () => api<{ updated?: boolean }>(`/p/${post.id}/letter`, { body: { w: writerKey(), from: name, sticker, greet, tone, design, body } }),
        wait, alive,
      )
      saved = true
      posted.current = true
      forgetDraft(post.id)
      if (pick?.kind === 'new') await sendPatiently(() => uploadImage(post.id, pick.prep.blob), wait, alive)
      else if (!pick && mine?.image) await api(`/p/${post.id}/letter/image`, { method: 'DELETE', body: { w: writerKey() } })
      saveFrom(name.trim())
      rememberWritten(post.id, post.name)
      // A first try can arrive while its answer is lost: the next one then comes back as a rewrite of a letter that is new.
      const updated = !!r.updated && !!mine
      track(updated ? 'letter_edited' : 'letter_written', { sticker: isSpecialStamp(sticker) ? sticker : (STICKER_ART[sticker]?.file ?? 'other'), greet, tone, design, image: pick ? 1 : 0 })
      if (tries) track('letter_retried', { tries })
      onDone(updated)
    } catch (err) {
      if (!open.current) return
      // The words went in but the picture didn't: say so; sending again retries only what is missing.
      if (saved) rememberWritten(post.id, post.name)
      track('letter_failed', { code: err instanceof ApiError ? err.code : 'network', tries })
      setError(
        saved
          ? `年賀状は投函しました。画像は届いていません：${imageError(err)}`
          : transient(err)
            ? 'いま、つながりにくくなっています。書いた内容はこの端末に残してあるので、少し待ってからもう一度「投函する」を押してください。ページを閉じても消えません。'
            : errorText(err),
      )
      setBusy(false)
      setAgain(0)
    } finally {
      window.clearTimeout(slow)
    }
  }
  const owner = ownerName(post.name)
  const who = owner ?? '持ち主'
  const stamps = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLDivElement>(null)
  // Phones: keep the page (and its 投函 button) inside the part of the screen the keyboard leaves.
  useEffect(() => {
    const vv = window.visualViewport
    const el = back.current
    if (!vv || !el) return
    const fit = () => {
      if (!window.matchMedia(NARROW).matches) { el.style.removeProperty('height'); el.style.removeProperty('top'); return }
      el.style.height = `${vv.height}px`
      el.style.top = `${vv.offsetTop}px`
    }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit) }
  }, [])
  // The page behind must not move while a letter is written: a swipe in the form used to scroll it, and at its
  // top the in-app browser's pull-to-refresh reloaded the page and closed the form (seen in recordings, 2026-12-15).
  // Pinning the body keeps it where it was (overflow: hidden alone doesn't hold in every in-app browser).
  useEffect(() => {
    const y = window.scrollY
    const root = document.documentElement
    const body = document.body
    const was = { over: root.style.overscrollBehavior, cssText: body.style.cssText }
    root.style.overscrollBehavior = 'none'
    body.style.position = 'fixed'
    body.style.top = `${-y}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.overflow = 'hidden'
    body.style.overscrollBehavior = 'none'
    return () => {
      root.style.overscrollBehavior = was.over
      body.style.cssText = was.cssText
      window.scrollTo({ top: y, behavior: 'instant' })
    }
  }, [])
  const pickStamp = () => {
    const on = stamps.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
    on?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' })
    on?.focus({ preventScroll: true })
  }
  return (
    <>
    {/* While help is open, Escape closes only that, not the letter. */}
    <ModalFrame onClose={help ? () => setHelp(false) : onClose} full backRef={back}>
      <form onSubmit={submit} className="wm" noValidate>
        <div className="wm-head">
          <h2>{mine ? '年賀状を書き直す' : owner ? `${owner}への年賀状` : `${post.name}に年賀状を書く`}</h2>
        </div>
        <div className="wm-body">
          <p className="wm-rule">
            {LOCK}
            {isUnlocked(post.season) ? 'すぐに届きます' : '封をして届き、元旦に開きます（持ち主は早めに開けることもできます）'}・読めるのは{who}とあなただけ
          </p>
          <div className="wm-card" data-sp={foilOf(sticker) ?? undefined}>
            <div className="wm-card-top">
              <span className="wm-zip" aria-hidden="true"><i /><i /><i /></span>
              <button type="button" className="wm-stamp" onClick={pickStamp} aria-label={`切手：${STICKER_ART[sticker]?.name ?? sticker}。変える`}>
                <span className="wm-stamp-frame" data-foil={foilOf(sticker) ?? undefined}><Sticker s={sticker} decorative /></span>
                <small>切手を変える</small>
              </button>
            </div>
            <label className={`wm-msg${missing === 'body' || lines > LIMITS.bodyLines ? ' wm-missing' : ''}`}>
              <span className="sr-only">メッセージ</span>
              <textarea
                ref={bodyEl}
                value={body}
                maxLength={LIMITS.body}
                onChange={(e) => { setBody(e.target.value); if (missing === 'body' && e.target.value.trim()) setMissing(null) }}
                aria-invalid={missing === 'body' || undefined}
                placeholder={'あけましておめでとう！\n昨年はありがとう。今年もよろしくね。'}
                required
              />
            </label>
            {lines > LIMITS.bodyLines && (
              <p className="wm-lines" role="alert">
                いま{lines}行です。届くのは{LIMITS.bodyLines}行までなので、改行を{lines - LIMITS.bodyLines}つ減らしてください。
              </p>
            )}
            <div className="wm-card-foot">
              <span className="wm-nenga" aria-hidden="true">年賀</span>
              <label className={`wm-from${from.trim() ? '' : ' wm-blank'}${missing === 'from' ? ' wm-missing' : ''}`}>
                <span>差出人</span>
                {!from.trim() && <span className="wm-need">必須</span>}
                <input
                  ref={fromEl}
                  value={from}
                  maxLength={LIMITS.from}
                  onChange={(e) => { setFrom(e.target.value); if (missing === 'from' && e.target.value.trim()) setMissing(null) }}
                  placeholder="なまえ"
                  required
                  aria-invalid={missing === 'from' || undefined}
                  aria-describedby={missing === 'from' ? 'wm-missing' : undefined}
                />
                <span>より</span>
              </label>
            </div>
          </div>
          {missing && (
            <p className="error wm-missing-note" id="wm-missing" role="alert">
              {missing === 'body' ? 'メッセージを書いてください。' : '差出人（はがきの右下）に名前を入れてください。'}
            </p>
          )}
          <div className="counter">{body.length}/{LIMITS.body}</div>
          <div className="field">
            <b>切手 <span className="hint">（絵柄にもなります）</span></b>
            <div className="sticker-grid" ref={stamps}>
              {[...TOP_STICKERS, ...(moreStamps ? [...SPECIAL_STAMPS.map((x) => x.id), ...STICKERS].filter((s) => !TOP_STICKERS.includes(s)) : [])].map((s) => (
                <button
                  type="button" key={s} data-foil={foilOf(s) ?? undefined} aria-pressed={sticker === s} aria-label={`スタンプ：${STICKER_ART[s]?.name ?? s}`}
                  onClick={() => { if (isSpecialStamp(s) && sticker !== s) track('stamp_special_picked', { stamp: s }); setSticker(s) }}
                >
                  <Sticker s={s} decorative />
                </button>
              ))}
            </div>
            {!moreStamps && (
              <button type="button" className="btn-link stamps-more" onClick={() => { track('stamps_more_opened'); setMoreStamps(true) }}>
                ほかの切手を見る（{STICKERS.length + SPECIAL_STAMPS.length - TOP_STICKERS.length}）
              </button>
            )}
          </div>
          <div className="field">
            {/* Closed at first: the stamp already decides the picture, and the form stays short on a phone. */}
            <button type="button" className="face-row" aria-expanded={faceOpen} onClick={() => { if (!faceOpen) track('face_opened'); setFaceOpen(!faceOpen) }}>
              {!faceOpen && <CardFace sticker={sticker} greet={greet} tone={tone} design={design} from={from.trim()} year={post.season} />}
              <span><b>絵柄</b> <span className="hint">（開けたときに出る面）</span></span>
              <small>{faceOpen ? 'とじる' : '変える'}</small>
            </button>
            {faceOpen && <div className="face-pick">
              <CardFace sticker={sticker} greet={greet} tone={tone} design={design} from={from.trim()} year={post.season} />
              <div className="face-opts">
                <div className="face-greets face-designs" role="group" aria-label="デザイン">
                  {DESIGNS.map((d) => (
                    <button type="button" key={d.id} aria-pressed={design === d.id} onClick={() => setDesign(d.id)}>
                      {d.label}
                    </button>
                  ))}
                </div>
                <div className="face-greets" role="group" aria-label="賀詞">
                  {GREETS.map((g) => (
                    <button type="button" key={g.id} aria-pressed={greet === g.id} onClick={() => setGreet(g.id)}>
                      {g.label}
                    </button>
                  ))}
                </div>
                <div className="face-tones" role="group" aria-label="色">
                  {TONES.map((t) => (
                    <button type="button" key={t.id} aria-pressed={tone === t.id} onClick={() => setTone(t.id)} aria-label={`色：${t.label}`} style={{ background: t.bg }} />
                  ))}
                </div>
              </div>
            </div>}
          </div>
          <ImageField pick={pick} setPick={setPick} disabled={busy} />
          {kept && !error && <p className="hint wm-kept">書きかけの内容を戻しました。</p>}
          {error && <p className="error" ref={(el) => el?.scrollIntoView({ block: 'nearest' })}>{error}</p>}
          <p className="wm-help">
            <button type="button" className="btn-link" onClick={() => { track('qa_opened', { from: 'letter', error: error ? 1 : 0 }); setHelp(true) }}>
              うまく投函できないときは、運営に質問する
            </button>
          </p>
        </div>
        <div className="wm-foot">
          {busy && again > 0 && <p className="wm-wait" role="status">つながりにくくなっています。このまま待つと、自動で送り直します。書いた内容は消えません。</p>}
          <button className="btn btn-red" style={{ width: '100%' }} disabled={busy} onClick={() => track('letter_send_tapped')}>
            {busy
              ? again ? `もう一度送っています…（${again}回目）` : pick?.kind === 'new' ? '画像といっしょに投函しています…' : '投函しています…'
              : mine ? 'この内容で書き直す' : '投函する'}
          </button>
        </div>
      </form>
    </ModalFrame>
    {/* Over the letter, not instead of it: what was written stays as it is underneath. */}
    {askName !== null && (
      <Sheet title="差出人のおなまえ" onClose={() => { setAskName(null); track('letter_name_closed') }}>
        <form className="ask-name" onSubmit={sendNamed}>
          <p>だれからの年賀状か、{ownerName(post.name) ?? 'ポストの持ち主'}に伝わる名前を入れてください。</p>
          <input autoFocus value={askName} maxLength={LIMITS.from} onChange={(e) => setAskName(e.target.value)} placeholder="なまえ・ニックネーム" aria-label="差出人のおなまえ" enterKeyHint="send" />
          <button className="btn btn-red" disabled={!askName.trim()}>{mine ? 'この名前で書き直す' : 'この名前で投函する'}</button>
        </form>
      </Sheet>
    )}
    {help && (
      <Sheet title="質問・アイデア" onClose={() => setHelp(false)}>
        <Questions from="letter" />
      </Sheet>
    )}
    </>
  )
}

/** Optional: one picture or drawing. Shrunk in the browser before it is sent. */
function ImageField({ pick, setPick, disabled }: { pick: Pick; setPick: (p: Pick) => void; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [working, setWorking] = useState<number | null>(null)
  const [error, setError] = useState('')
  async function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setWorking(file.size)
    try {
      const prep = await prepareImage(file)
      setPick({ kind: 'new', prep, url: URL.createObjectURL(prep.blob) })
      track('image_chosen', { shrunk: prep.blob !== file ? 1 : 0 })
    } catch (err) {
      setError(imageError(err))
    }
    setWorking(null)
  }
  return (
    <div className="field">
      <b>
        画像 <span className="hint">（任意・1枚まで）</span>
      </b>
      <input ref={input} type="file" accept="image/*" hidden onChange={choose} />
      {pick ? (
        <div className="img-pick">
          <img src={pick.url} alt="添える画像" />
          <div className="img-pick-side">
            <span className="img-pick-size">
              {pick.kind === 'new'
                ? pick.prep.blob.size < pick.prep.before
                  ? `${mb(pick.prep.before)} → ${mb(pick.prep.blob.size)}`
                  : mb(pick.prep.blob.size)
                : '送信ずみ'}
            </span>
            <button type="button" className="btn btn-ghost btn-small" disabled={disabled || working !== null} onClick={() => input.current?.click()}>
              変更
            </button>
            <button type="button" className="btn-link" disabled={disabled} onClick={() => setPick(null)}>
              削除
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="img-add" disabled={disabled || working !== null} onClick={() => input.current?.click()}>
          {PICTURE}
          {working !== null ? `画像を小さくしています…（${mb(working)}）` : '画像を追加'}
        </button>
      )}
      <p className="hint img-note">描いたイラストや写真を1枚。大きい画像は自動で小さくなり、撮影場所などの情報は消してから届きます。</p>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

function MineModal({
  post, letter, onClose, onEdit, onDeleted,
}: { post: Post; letter: MyLetter; onClose: () => void; onEdit: () => void; onDeleted: () => void }) {
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  return (
    <ModalFrame onClose={onClose} center>
      <p className="modal-kicker">{post.name}へ</p>
      <h2>あなたの年賀状</h2>
      <CardFace className="letter-face" sticker={letter.sticker} greet={letter.greet} tone={letter.tone} design={letter.design} from={letter.from} year={post.season} />
      {letter.image && (
        <img className="letter-img" src={imageUrl(post.id, letter.id, letter.image, { w: writerKey() })} alt="添えた画像" />
      )}
      <div className="note-paper">{letter.body}</div>
      <p className="muted">差出人：{letter.from}</p>
      {letter.opened ? (
        <>
          <p className="muted">ポストの持ち主がもう開封しました。</p>
          {!confirm ? (
            <button className="btn-link" onClick={() => setConfirm(true)}>
              この年賀状を取り下げる
            </button>
          ) : (
            <p className="muted">
              取り下げると、持ち主のポストとアルバムからこの年賀状が消えます。元にはもどせません。{' '}
              <button
                className="btn-link"
                onClick={async () => {
                  try {
                    await api(`/p/${post.id}/letters/${letter.id}`, { method: 'DELETE', body: { w: writerKey() } })
                    track('letter_withdrawn')
                    forgetWritten(post.id)
                    onDeleted()
                  } catch (e) {
                    setError(errorText(e))
                  }
                }}
              >
                本当に取り下げる
              </button>
            </p>
          )}
        </>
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

const savePicture = (blob: Blob, name: string) => savePictures([blob], name)

function OpenModal({
  post, letter, charmFirst, next, reply, onNext, onClose, flash,
}: {
  post: Post; letter: Opened; charmFirst: boolean; next: Letter | null; reply: Letter | null; onNext: (l: Letter) => void; onClose: () => void
  flash: (t: string) => void
}) {
  const charm = omamoriKind(letter.omamori)
  const [reveal, setReveal] = useState(charmFirst && !!charm)
  const [confirmDel, setConfirmDel] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [shown, setShown] = useState<{ url: string; credit: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const k = ownerKey(post.id)!
  const src = letter.image ? imageUrl(post.id, letter.id, letter.image, { k }) : null
  const blob = useRef<Promise<Blob> | null>(null)
  const picture = () => (blob.current ??= fetch(src!).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('server')))))
  useEffect(() => () => { if (shown) URL.revokeObjectURL(shown.url) }, [shown])

  async function save(credit: boolean) {
    setBusy(true)
    try {
      const art = await picture()
      const out = credit ? await makeArtPic(art, letter.from, post.season, post.theme) : art
      track(credit ? 'art_pic_made' : 'image_saved')
      // Credit pictures always open on screen first, so the owner sees the name on it before posting.
      if (credit || !(await savePicture(out, `akeomepost-${letter.from}`))) setShown({ url: URL.createObjectURL(out), credit })
    } catch {
      flash(ERRORS.server)
    }
    setBusy(false)
  }

  if (reporting) {
    return <LetterReport post={post} letter={letter} onBack={() => setReporting(false)} onDone={() => { onClose(); flash('報告しました。この年賀状はポストから消えました。') }} />
  }
  if (reveal && letter.omamori) {
    return (
      <ModalFrame onClose={onClose} center>
        <CharmReveal kind={letter.omamori} from={letter.from} to={ownerName(post.name)} season={post.season} onRead={() => setReveal(false)} />
      </ModalFrame>
    )
  }
  return (
    <ModalFrame onClose={onClose} center>
      <p className="modal-kicker">謹賀新年</p>
      <h2>{letter.from}さんから</h2>
      {charm && (
        <button type="button" className="charm-row" onClick={() => setReveal(true)}>
          <Charm kind={letter.omamori!} />
          <span><b>{charm.label}のお守り</b><small>もう一度見る・壁紙にして保存</small></span>
          <u aria-hidden="true">›</u>
        </button>
      )}
      {letter.song && <SongPlayer key={letter.id} postId={post.id} letter={letter.id} song={letter.song} access={{ k }} who="owner" from={letter.from} auto />}
      {foilOf(letter.sticker) && (
        <p className="kinen-note">
          <span className="kinen-stamp" data-foil={foilOf(letter.sticker)}><Sticker s={letter.sticker} decorative /></span>
          記念切手で届きました
        </p>
      )}
      <CardFace className={`letter-face${foilOf(letter.sticker) ? ' foiled' : ''}`} sticker={letter.sticker} greet={letter.greet} tone={letter.tone} design={letter.design} from={letter.from} year={post.season} />
      {src && (
        <>
          <a href={src} target="_blank" rel="noopener" className="letter-img-link" aria-label="画像を大きく表示">
            <img className="letter-img" src={src} alt={`${letter.from}さんからの画像`} />
          </a>
          <div className="img-actions">
            <button type="button" className="btn btn-gold btn-small" disabled={busy} onClick={() => save(false)}>
              画像を保存
            </button>
            <button type="button" className="btn btn-ghost btn-small" disabled={busy} onClick={() => save(true)}>
              名前入りで見せる
            </button>
          </div>
        </>
      )}
      <div className="note-paper">{letter.body}</div>
      {/* Under the words it would sing: the offer comes after the letter is read, not before. */}
      {!letter.song && post.osong && letter.body && <LetterSong key={`own-${letter.id}`} postId={post.id} letter={letter} state={post.osong} />}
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
            {post.early && next.early === false ? `次の1通も今すぐ読む ¥${post.early.one}` : '次の1通を開ける'}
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
        <button className="btn-link" onClick={() => setReporting(true)}>
          報告する
        </button>
      </div>
      {shown &&
        createPortal(
        <div className="pic-back" onClick={(e) => e.target === e.currentTarget && setShown(null)} role="dialog" aria-modal="true" aria-label="画像">
          <div className="pic-box">
            <img src={shown.url} alt={`${letter.from}さんの画像`} className="art" />
            <div className="pic-copy">
              <b>{matchMedia('(pointer: coarse)').matches ? '画像を長押しして保存' : '画像を保存'}</b>
              <p>
                {shown.credit
                  ? '描いた人の名前が入ります。X・インスタに載せるときは、ひとこと添えて描いた人にも知らせよう。年賀状のメッセージは入りません。'
                  : 'この画像は、あなたのポストにだけ届いたものです。'}
              </p>
              <div className="pic-actions">
                <a className="btn btn-gold btn-small" href={shown.url} download={`akeomepost-${letter.from}.png`}>
                  画像を保存
                </a>
                <button className="btn btn-ghost btn-small" onClick={() => setShown(null)}>
                  閉じる
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body,
        )}
    </ModalFrame>
  )
}

/** Owner: report a letter. It leaves the post right away; a copy goes to the operator for review. */
function LetterReport({ post, letter, onBack, onDone }: { post: Post; letter: Opened; onBack: () => void; onDone: () => void }) {
  const [reason, setReason] = useState<string>('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function send() {
    setBusy(true)
    setError('')
    try {
      await api(`/p/${post.id}/letters/${letter.id}/report`, { body: { k: ownerKey(post.id), reason, note } })
      track('letter_reported', { reason })
      onDone()
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  return (
    <ModalFrame onClose={onBack}>
      <h2>{letter.from}さんの年賀状を報告</h2>
      <p className="muted">報告すると、この年賀状はあなたのポストから消えます。内容は運営が確認し、必要なら書いた人が画像を送れないようにします。</p>
      <fieldset className="report-reasons">
        <legend>どんな問題ですか？</legend>
        {REPORT_REASONS.map(([id, label]) => (
          <label key={id} className={reason === id ? 'on' : ''}>
            <input type="radio" name="reason" checked={reason === id} onChange={() => setReason(id)} />
            {label}
          </label>
        ))}
      </fieldset>
      <textarea className="input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="くわしく（任意）" />
      <div className="modal-actions" style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-red btn-small" disabled={!reason || busy} onClick={send}>
          報告して削除する
        </button>
        <button className="btn-link" onClick={onBack}>
          やめる
        </button>
      </div>
      {error && <p className="error">{error}</p>}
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
