// The owner's songs after New Year, made from the letters they opened (server/osong.ts).
// みんなからの歌 (a card on the post page): the owner hears a sample, picks 3 to 8 letters and reads the words written
// from them, free; payment (on Waffo's page: PayPay, cards, Apple Pay, Google Pay) has the music made, alone or with a video of the friends' cards.
// この手紙を歌に (under an opened letter): paid first, then the words and the music are made.
// A paid song comes with its file and an address where friends can hear it.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ApiError, SITE_URL, api, errorText, ownerKey, track, transient } from '../lib/client'
import { OSONG, PAY_ONCE } from '../lib/shared'
import { visitorId } from './PassPay'
import { Sheet } from './Share'

export type OwnSong = {
  letter: number; status: 'waiting' | 'writing' | 'words' | 'making' | 'done' | 'failed'; reason: string | null; retry: boolean; paid: boolean; picks: number[]
  title: string | null; words: string[]; credits: { line: string; from: string }[]; rewrites: number; v: string | null; share: string | null
  film: { state: 'making' | 'done' | 'failed'; retry: boolean; anon: boolean; v: string | null } | null
}
/** `film`: what the video costs on top of the song, 0 where it is not made. */
export type OsongState = { sale: boolean; arm: string; all: number; one: number; film: number; songs: OwnSong[] }
type PickLetter = { id: number; from: string; body: string | null; opened: boolean }

const PlayIcon = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
    {on ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}
  </svg>
)

const Words = ({ words, by }: { words: string[]; by: Map<string, string> }) => (
  <div className="own-words">
    {words.map((part, i) => (
      <p key={i}>
        {part.split('\n').map((line, j) => (
          <span key={j}>{line}{by.get(line) && <small>{by.get(line)}さんの年賀状から</small>}</span>
        ))}
      </p>
    ))}
  </div>
)

/** A song with its words. Under a sung line that came from a letter stands its sender's name. `hint`: under the play button before the first play. */
export function OwnPlayer({ src, title, kicker, words, credits, hint, onPlay, onEnd, children }: {
  src: string; title: string | null; kicker?: string; words: string[]; credits: { line: string; from: string }[]; hint?: string
  onPlay?: () => void; onEnd?: () => void; children?: React.ReactNode
}) {
  const audio = useRef<HTMLAudioElement>(null)
  const [on, setOn] = useState(false)
  const [at, setAt] = useState(0)
  const started = useRef(false)
  useEffect(() => { const a = audio.current; return () => a?.pause() }, [])
  const toggle = () => {
    const a = audio.current
    if (!a) return
    if (!a.paused) return a.pause()
    a.play().then(() => { if (!started.current) { started.current = true; onPlay?.() } }, () => {})
  }
  const len = (a: HTMLAudioElement) => (Number.isFinite(a.duration) ? a.duration : 0)
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audio.current
    if (!a || !len(a)) return
    const r = e.currentTarget.getBoundingClientRect()
    a.currentTime = Math.min(0.98, Math.max(0, (e.clientX - r.left) / r.width)) * len(a)
  }
  const by = new Map(credits.map((c) => [c.line, c.from]))
  return (
    <div className="song-now own-song" data-on={on ? '' : undefined}>
      {kicker && <p className="song-from"><span aria-hidden="true">♪</span> {kicker}</p>}
      {title && <h3>{title}</h3>}
      <div className="song-bars" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="song-ctl">
        <button type="button" className="song-pp" aria-label={on ? '歌を止める' : '歌を聴く'} onClick={toggle}><PlayIcon on={on} /></button>
        <div className="song-line" onClick={seek}><i style={{ width: `${Math.min(1, at) * 100}%` }} /></div>
      </div>
      {!on && at === 0 && <p className="song-tap">{hint ?? '▶ を押すと歌が流れます'}</p>}
      <Words words={words} by={by} />
      {children}
      <audio
        ref={audio} preload="none" src={src}
        onPlay={() => setOn(true)} onPause={() => setOn(false)}
        onEnded={() => { setOn(false); setAt(0); onEnd?.() }}
        onTimeUpdate={(e) => { const a = e.currentTarget; setAt(len(a) ? a.currentTime / len(a) : 0) }}
      />
    </div>
  )
}

const key = (postId: string) => ownerKey(postId) ?? ''
const audioUrl = (postId: string, s: OwnSong, dl?: boolean) => `/api/p/${postId}/osong/audio?letter=${s.letter}&k=${key(postId)}&v=${s.v}${dl ? '&dl=1' : ''}`
const filmUrl = (postId: string, s: OwnSong, dl?: boolean) => `/api/p/${postId}/osong/film?k=${key(postId)}&v=${s.film?.v}${dl ? '&dl=1' : ''}`
const yenText = (n: number) => `¥${n.toLocaleString()}`

/** One song from the server's data, kept up while something of it is being made: the page asks how it stands every few seconds. */
function useOwnSong(postId: string, letter: number, first: OwnSong | null, scope: 'all' | 'one') {
  const [song, setSong] = useState(first)
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState(false)
  // The words are being written: the request that asks for them answers only when they are done, about 15 seconds later.
  const writing = busy && !!asked && !song?.paid
  // The status last counted in the events: the answer to the request and the page's own asking can both bring the news.
  const told = useRef(first?.status)
  const tell = (now: OwnSong) => {
    if (now.status === told.current) return
    told.current = now.status
    if (now.status === 'words') track('osong_words_ready', { scope })
    if (now.status === 'done') track('osong_ready', { scope })
    if (now.status === 'failed') track('osong_failed', { scope, reason: now.reason ?? '', paid: now.paid ? 1 : 0 })
  }
  useEffect(() => { if (first) setSong(first) }, [first])
  const pending = !!song && (song.status === 'waiting' || song.status === 'writing' || song.status === 'making' || (song.status === 'done' && song.film?.state === 'making'))
  useEffect(() => {
    if (!pending) return
    let off = false
    let timer: ReturnType<typeof setTimeout>
    let last = song
    const ask = async () => {
      try {
        const r = await api<{ song: OwnSong }>(`/p/${postId}/osong?letter=${letter}&k=${key(postId)}`)
        if (off) return
        const now = r.song
        tell(now)
        if (now.film && now.film.state !== last?.film?.state && now.film.state !== 'making') track(now.film.state === 'done' ? 'osong_film_ready' : 'osong_film_failed')
        last = now
        setSong(now)
      } catch {}
      if (!off) timer = setTimeout(ask, 4000)
    }
    timer = setTimeout(ask, 2500)
    return () => { off = true; clearTimeout(timer) }
  }, [pending, postId, letter, scope])
  async function call(path: 'make' | 'film', body: Record<string, unknown>, event: string, props: Record<string, string | number> = {}) {
    setBusy(true)
    setAsked(path === 'make')
    setSaid('')
    // Counted at the tap: who leaves while the words are written has started them too.
    track(event, { scope, ...props })
    if (path === 'make') told.current = 'writing'
    try {
      const r = await api<{ song: OwnSong }>(`/p/${postId}/osong/${path}`, { body: { k: key(postId), letter, ...body } })
      tell(r.song)
      setSong(r.song)
      return true
    } catch (err) {
      // The connection dropped while the words were written (a phone put away): the server finishes them, so look there.
      if (path === 'make' && transient(err)) {
        for (const sec of [1, 3, 6]) {
          await new Promise((done) => setTimeout(done, sec * 1000))
          const now = await api<{ song: OwnSong }>(`/p/${postId}/osong?letter=${letter}&k=${key(postId)}`).then((r) => r.song, () => null)
          if (!now) continue
          if (now.status === 'failed' || (body.rewrite && now.rewrites === song?.rewrites)) break
          tell(now)
          setSong(now)
          return true
        }
      }
      if (path === 'make') track('osong_failed', { scope, reason: err instanceof ApiError ? err.code : 'network', paid: song?.paid ? 1 : 0 })
      told.current = song?.status
      setSaid(errorText(err))
      return false
    } finally {
      setBusy(false)
    }
  }
  /** After payment: the song as the server now has it. */
  const refresh = () => api<{ song: OwnSong }>(`/p/${postId}/osong?letter=${letter}&k=${key(postId)}`).then((r) => setSong(r.song), () => {})
  return { song, call, refresh, busy, writing, said }
}

const WHY: Record<string, string> = {
  lyrics: 'この年賀状の言葉では、歌をつくれませんでした。',
  words: '歌詞を書けませんでした。',
  unsafe: 'この年賀状の言葉は、歌にできない内容をふくむと判定されました。まちがいだと思うときは、お問い合わせください。',
  gone: '歌にする年賀状が見つかりませんでした。',
  tries: '歌をつくれませんでした。お手数ですが、お問い合わせください。全額を返金します。',
}

const Waiting = ({ title, note }: { title: string; note: React.ReactNode }) => (
  <div className="own-making" role="status">
    <div className="song-bars" data-on="" aria-hidden="true"><i /><i /><i /><i /><i /></div>
    <b>{title}</b>
    <small>{note}</small>
  </div>
)

type Buy = { what: 'song' | 'both' | 'film'; yen: number }

/** The sheet where the owner pays: the song, the song with its video, or the video of a song already paid for. */
function PaySheet({ postId, letter, words, scope, buy, arm, onPaid, onClose }: {
  /** The letter's own words, shown first when one letter is made into a song. */
  words?: { from: string; body: string }
  postId: string; letter: number; scope: 'all' | 'one'; buy: Buy; arm: string; onPaid: () => void; onClose: () => void
}) {
  const [paying, setPaying] = useState(false)
  const [said, setSaid] = useState('')
  // The buyer leaves for Waffo's pay page and comes back to the post with ?song=<order> (the post page finishes it).
  async function go() {
    if (paying) return
    setPaying(true)
    setSaid('')
    track('osong_pay_go', props)
    try {
      const r = await api<{ url?: string; pass?: boolean }>(`/p/${postId}/osong/order`, { body: { k: key(postId), letter, v: visitorId(), ...(buy.what !== 'song' ? { film: 1 } : {}) } })
      if (r.url) return window.location.assign(r.url)
      // Already paid for (in another tab, or the return was never seen).
      onPaid()
    } catch (err) {
      setSaid(errorText(err))
    }
    setPaying(false)
  }
  const props = { scope, arm, yen: buy.yen, tier: buy.what }
  return createPortal(
    <div className="over-card">
      <Sheet
        title={buy.what === 'film' ? '歌の動画' : scope === 'one' ? 'この年賀状を歌に' : buy.what === 'both' ? 'みんなからの歌と動画' : 'みんなからの歌'}
        onClose={() => { if (!paying) { track('osong_pay_closed', props); onClose() } }}
      >
        <div className="kinen-offer">
          {words && (
            <>
              <blockquote className="own-words"><p>{words.body}</p><cite>{words.from}さんより</cite></blockquote>
              <Sample from="one" note="見本の年賀状からつくった歌です" />
            </>
          )}
          <ul className="own-points">
            {buy.what !== 'film' && (
              <>
                <li>{scope === 'all' ? <>いま読んだ歌詞が、<b>歌声のついた1曲</b>に（約1分半）</> : <>この年賀状の言葉が、<b>歌声のついた1曲</b>に（約1分）</>}</li>
                <li><b>MP3で保存</b>・友だちに<b>送れるリンク</b>つき</li>
              </>
            )}
            {buy.what !== 'song' && <li><b>年賀状が1枚ずつ出る動画</b>（たて長・MP4）。ストーリーズやLINEに送れます</li>}
          </ul>
          <p className="charm-cost"><b>{yenText(buy.yen)}<small>（税込）</small></b><span>{PAY_ONCE}</span></p>
          <button type="button" className="btn btn-red" disabled={paying} onClick={go}>{paying ? 'お支払いページを開いています…' : `${yenText(buy.yen)}を支払う`}</button>
          <p className="own-ways">PayPay・クレジットカード・Apple Pay・Google Pay</p>
          {said && <p className="error" role="alert">{said}</p>}
          <p className="kinen-fine">
            お支払いのあと、{buy.what === 'film' ? '動画を3〜5分でお作りします。' : `歌を1〜2分でお作りします${buy.what === 'both' ? '（動画はそのあと3〜5分）' : ''}。`}
            このページで受け取れます。お作りできなかったときは、メールでのご連絡で全額を返金します。歌{buy.what === 'song' ? '' : 'と動画'}はAIがつくったものです。お支払いは決済会社 Waffo のページで行います。米ドル建て（約{buy.yen.toLocaleString('ja-JP')}円）のため、為替によって数円前後することがあります。
          </p>
        </div>
      </Sheet>
    </div>,
    document.body,
  )
}

/** A paid song: being made, made (the player, its file, the friends' address, its video), or failed. */
function PaidSong({ postId, song, scope, state, kicker, hook }: {
  postId: string; song: OwnSong; scope: 'all' | 'one'; state: OsongState; kicker: string; hook: ReturnType<typeof useOwnSong>
}) {
  const [copied, setCopied] = useState(false)
  const [addFilm, setAddFilm] = useState(false)
  const props = { scope, arm: state.arm }
  const link = song.share ? `${SITE_URL}/p/${postId}/uta#t=${song.share}` : ''
  if (song.status === 'failed') {
    return (
      <div className="own-making">
        <b>{WHY[song.reason ?? ''] ?? '歌をつくれませんでした。'}</b>
        {song.retry
          ? <button type="button" className="btn btn-gold" disabled={hook.busy} onClick={() => hook.call('make', { again: true }, 'osong_retry')}>{hook.busy ? 'はじめています…' : 'もう一度つくる（無料）'}</button>
          : <small>お支払いは、メールでのご連絡で全額を返金します。</small>}
      </div>
    )
  }
  if (song.status !== 'done') {
    return <Waiting title="歌をつくっています…" note={<>1〜2分かかります。<u>このページを開いたまま</u>お待ちください。閉じてしまっても、あとでこのページを開けば聴けます。</>} />
  }
  const film = song.film
  return (
    <>
      <OwnPlayer
        src={audioUrl(postId, song)} title={song.title} kicker={kicker} words={song.words} credits={song.credits}
        onPlay={() => track('osong_played', props)} onEnd={() => track('osong_heard', props)}
      >
        <div className="own-keep">
          <a className="btn btn-gold" href={audioUrl(postId, song, true)} download onClick={() => track('osong_downloaded', props)}>歌を保存する（MP3）</a>
          <button
            type="button" className="btn own-link"
            onClick={() => { navigator.clipboard?.writeText(link).then(() => { setCopied(true); track('osong_link_copied', props) }, () => {}) }}
          >{copied ? 'コピーしました。友だちに送りましょう' : '友だちに聴かせるリンクをコピー'}</button>
          <small>リンクを知っている人は、この歌を聴けます。年賀状を書いてくれた友だちに送ってみましょう。</small>
          <small>この歌の歌詞と音楽は、AIがつくりました。</small>
        </div>
      </OwnPlayer>
      {film?.state === 'making' && (
        <Waiting title="動画をつくっています…" note={<>3〜5分かかります。歌はもう聴けます。このページを閉じても、あとで開けば受け取れます。</>} />
      )}
      {film?.state === 'failed' && (
        <div className="own-making">
          <b>動画をつくれませんでした。</b>
          {film.retry
            ? <button type="button" className="btn btn-gold" disabled={hook.busy} onClick={() => hook.call('film', { anon: film.anon }, 'osong_film_retry')}>{hook.busy ? 'はじめています…' : 'もう一度つくる（無料）'}</button>
            : <small>お手数ですが、お問い合わせください。動画の代金を返金します。</small>}
        </div>
      )}
      {film?.state === 'done' && (
        <div className="own-film">
          <video src={filmUrl(postId, song)} controls playsInline preload="metadata" onPlay={() => track('osong_film_played')} />
          <a className="btn btn-gold" href={filmUrl(postId, song, true)} download onClick={() => track('osong_film_downloaded')}>動画を保存する（MP4）</a>
          <small>保存できないときは、動画を長押しするか、SafariやChromeでこのページを開いてください。</small>
          {film.retry && (
            <button type="button" className="own-text" disabled={hook.busy} onClick={() => hook.call('film', { anon: !film.anon }, 'osong_film_anon', { anon: film.anon ? 0 : 1 })}>
              {film.anon ? '友だちの名前を出した動画につくりなおす' : '友だちの名前を出さない動画につくりなおす'}
            </button>
          )}
        </div>
      )}
      {!film && scope === 'all' && state.sale && state.film > 0 && (
        <div className="own-buy">
          <button type="button" className="btn own-link" onClick={() => { track('osong_pay_opened', { ...props, tier: 'film', yen: state.film }); setAddFilm(true) }}>この歌を動画にする　{yenText(state.film)}</button>
          <small>歌にあわせて、友だちの年賀状が1枚ずつ出てくるたて長の動画です。</small>
        </div>
      )}
      {addFilm && (
        <PaySheet
          postId={postId} letter={0} scope="all" buy={{ what: 'film', yen: state.film }} arm={state.arm}
          onClose={() => setAddFilm(false)} onPaid={() => { setAddFilm(false); void hook.refresh() }}
        />
      )}
    </>
  )
}

/** The sample: a song made the same way, to hear what is being sold before anything is asked. */
function Sample({ from, note = '音が出ます' }: { from: 'finale' | 'card' | 'one'; note?: string }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [on, setOn] = useState(false)
  const heard = useRef(false)
  useEffect(() => { const a = audio.current; return () => a?.pause() }, [])
  return (
    <button
      type="button" className="own-sample" data-on={on ? '' : undefined}
      onClick={() => {
        const a = audio.current
        if (!a) return
        if (!a.paused) return a.pause()
        a.play().then(() => { if (!heard.current) { heard.current = true; track('osong_sample_played', { from }) } }, () => {})
      }}
    >
      <i><PlayIcon on={on} /></i>
      <span><b>{on ? '見本を流しています' : '見本の歌を聴く'}</b><small>{note}</small></span>
      <audio ref={audio} preload="none" src="/song/sample-special.mp3" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => setOn(false)} />
    </button>
  )
}

const FINALE = 'ake_finale_'
/** Whether this browser has shown the screen after the last letter for this post. */
export const finaleSeen = (postId: string) => { try { return !!localStorage.getItem(FINALE + postId) } catch { return true } }

/** After the owner closes the last letter: who wrote, and one button to the words of the song (free). Shown once. */
export function SongFinale({ postId, writers, letters, onClose, onGo }: { postId: string; writers: string[]; letters: number; onClose: () => void; onGo: () => void }) {
  useEffect(() => {
    try { localStorage.setItem(FINALE + postId, '1') } catch {}
    track('osong_finale_shown', { letters })
  }, [postId])
  return (
    <Sheet title={`${letters}通、ぜんぶ読みました`} onClose={() => { track('osong_finale_closed'); onClose() }}>
      <div className="own-finale">
        <p className="own-finale-from">年賀状をくれたのは</p>
        <ul>{writers.slice(0, 12).map((w) => <li key={w}>{w}</li>)}{writers.length > 12 && <li>ほか{writers.length - 12}人</li>}</ul>
        <p>みんなの言葉を、<b>あなたの名前を歌う1曲</b>に。<br />歌詞は<b>無料</b>で読めます。</p>
        <Sample from="finale" />
        <button type="button" className="btn btn-red" onClick={() => { track('osong_finale_go', { letters }); onGo() }}>歌詞をつくる（無料）</button>
        <button type="button" className="own-text" onClick={() => { track('osong_finale_closed'); onClose() }}>あとで</button>
      </div>
    </Sheet>
  )
}

/** A short piece of a video made the same way, from letters that were written as a sample. */
function FilmSample() {
  const seen = useRef(false)
  return (
    <figure className="own-filmsample">
      <video
        src="/song/sample-film.mp4" poster="/song/sample-film.jpg" controls playsInline preload="none"
        onPlay={() => { if (!seen.current) { seen.current = true; track('osong_film_sample_played') } }}
      />
      <figcaption><b>動画の見本</b>（音が出ます）<br />歌にあわせて、あなたに届いた年賀状が1枚ずつ出てきます。</figcaption>
    </figure>
  )
}

/** みんなからの歌, on the owner's page after New Year: shown once OSONG.pickMin letters are opened, or when the song exists. */
export function MinnaSongCard({ post, state, go, onSong }: {
  post: { id: string; letters: PickLetter[]; payClient?: string; payLive?: boolean }; state: OsongState
  /** Counts up when the screen after the last letter asks for the words: they are started here. */
  go?: number
  onSong?: (song: OwnSong) => void
}) {
  const first = state.songs.find((s) => s.letter === 0) ?? null
  const hook = useOwnSong(post.id, 0, first, 'all')
  const { song, call, busy, writing, said } = hook
  const [picking, setPicking] = useState(false)
  const [ids, setIds] = useState<number[]>([])
  const [buy, setBuy] = useState<Buy | null>(null)
  const [wide, setWide] = useState(false)
  const opened = post.letters.filter((l) => l.opened)
  const offer = !song && state.sale && opened.length >= OSONG.pickMin
  const clientId = state.sale
  const props = { scope: 'all', arm: state.arm, yen: state.all }
  useEffect(() => { if (offer) track('osong_offer_shown', { ...props, letters: opened.length }) }, [offer, post.id])
  useEffect(() => { if (song && song !== first) onSong?.(song) }, [song])
  const box = useRef<HTMLElement | null>(null)
  const start = (from: string) => call('make', {}, 'osong_started', { from, letters: opened.length })
  const went = useRef(go ?? 0)
  useEffect(() => {
    if (!go || go === went.current) return
    went.current = go
    box.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (offer) void start('finale')
  }, [go])
  const both2 = useCallback((el: HTMLElement | null) => { box.current = el }, [])
  if (!song && !offer) {
    // Fewer opened than a song needs: one line that says what opening the letters leads to.
    const left = OSONG.pickMin - opened.length
    if (!state.sale || post.letters.length < OSONG.pickMin || left <= 0 || !opened.length) return null
    return (
      <p className="own-soon"><span aria-hidden="true">♪</span> 年賀状を<b>あと{left}通</b>開けると、みんなの言葉を<b>あなたの歌</b>にできます</p>
    )
  }
  const full = ids.length >= OSONG.pickMax
  // Letters still sealed: one quiet row, so the button that opens the next letter stays the one thing to tap.
  const left = post.letters.length - opened.length
  if (!song && left > 0 && !wide) {
    return (
      <button type="button" className="own-row" ref={both2} onClick={() => { setWide(true); track('osong_row_opened', { ...props, letters: opened.length }) }}>
        <span aria-hidden="true">♪</span>
        <span><b>みんなからの歌</b><small>年賀状の言葉が、あなたの歌に</small></span>
        <u aria-hidden="true">›</u>
      </button>
    )
  }
  const both = state.all + state.film
  const openPay = (b: Buy) => { track('osong_pay_opened', { ...props, tier: b.what, yen: b.yen }); setBuy(b) }
  const by = new Map((song?.credits ?? []).map((c) => [c.line, c.from]))
  const rewrite = !!song && song.status === 'words'
  return (
    <div className="send-card own-card" ref={both2}>
      <h2><span aria-hidden="true">♪</span> みんなからの歌</h2>
      {!song && !writing && (
        <>
          <p className="muted-light">
            年賀状の言葉が、<b>あなたの名前を歌う1曲</b>に。どの歌詞がだれの言葉かも、わかります。
          </p>
          <Sample from="card" />
          <button type="button" className="btn btn-gold" disabled={busy} onClick={() => start('card')}>{busy ? 'はじめています…' : '歌詞をつくる（無料）'}</button>
          <small className="own-note">歌詞を読むまで無料<br />歌にするのは {yenText(state.all)}{state.film > 0 && <>・動画つき {yenText(both)}</>}（税込）</small>
        </>
      )}
      {(writing || (song && !song.paid && (song.status === 'waiting' || song.status === 'writing'))) && (
        <Waiting
          title={!writing && song?.status === 'waiting' ? 'いま混み合っています。順番に書いています' : '歌詞を書いています…'}
          note={<>15〜20秒ほどかかります。<u>このページを開いたまま</u>お待ちください。</>}
        />
      )}
      {song && !writing && !song.paid && song.status === 'failed' && (
        <div className="own-making">
          <b>{WHY[song.reason ?? ''] ?? '歌詞を書けませんでした。'}</b>
          <button type="button" className="btn btn-gold" disabled={busy} onClick={() => call('make', { again: true }, 'osong_retry')}>{busy ? 'はじめています…' : 'もう一度つくる'}</button>
        </div>
      )}
      {song && !writing && !song.paid && song.status === 'words' && (
        <>
          <div className="own-draft">
            <p className="song-from">できあがった歌詞</p>
            {song.title && <h3>{song.title}</h3>}
            <Words words={song.words} by={by} />
          </div>
          {clientId ? (
            <div className="own-buy">
              <p className="own-ask">この歌詞を、<b>歌声のついた歌</b>にしますか？</p>
              {state.film > 0 && <FilmSample />}
              {state.film > 0 && (
                <button type="button" className="btn btn-red own-tier" onClick={() => openPay({ what: 'both', yen: both })}>
                  <span><b>歌 ＋ 動画</b><small>年賀状が1枚ずつ出る、たて長の動画つき</small></span><u>{yenText(both)}</u>
                </button>
              )}
              <button type="button" className={`btn own-tier ${state.film > 0 ? 'btn-gold' : 'btn-red'}`} onClick={() => openPay({ what: 'song', yen: state.all })}>
                <span><b>歌だけ</b><small>約1分半・MP3で保存・送れるリンクつき</small></span><u>{yenText(state.all)}</u>
              </button>
              <small>{PAY_ONCE}<br />歌は、お支払いのあと1〜2分でできます</small>
            </div>
          ) : <small className="own-note">歌にする受付は終了しました。</small>}
          {song.rewrites > 0 && (
            <div className="own-again">
              <button type="button" className="own-text" disabled={busy} onClick={() => call('make', { rewrite: true }, 'osong_rewrite', { how: 'same' })}>{busy ? '書きなおしています…' : '歌詞を書きなおす'}</button>
              <button type="button" className="own-text" disabled={busy} onClick={() => { setIds(song.picks.filter((x) => opened.some((l) => l.id === x))); setPicking(true); track('osong_pick_opened', { ...props, letters: opened.length }) }}>年賀状を自分でえらぶ</button>
              <small>あと{song.rewrites}回まで</small>
            </div>
          )}
        </>
      )}
      {song?.paid && (
        <PaidSong postId={post.id} song={song} scope="all" state={state} kicker="年賀状をくれたみんなから" hook={hook} />
      )}
      {said && !picking && <p className="error" role="alert">{said}</p>}
      {buy && clientId && song && (
        <PaySheet
          postId={post.id} letter={0} scope="all" buy={buy} arm={state.arm}
          onClose={() => setBuy(null)} onPaid={() => { setBuy(null); void hook.refresh() }}
        />
      )}
      {picking && createPortal(
        <div className="over-card">
          <Sheet title="歌にする年賀状" onClose={() => { if (!busy) setPicking(false) }}>
            <p className="sp-pick-note">開けた年賀状から{OSONG.pickMin}〜{OSONG.pickMax}通えらんでください（{ids.length}/{OSONG.pickMax}）。えらんだ年賀状の言葉をつないで、歌詞を書きます。</p>
            <div className="sp-letters">
              {opened.map((l) => {
                const at = ids.indexOf(l.id)
                return (
                  <button
                    key={l.id} type="button" className="sp-letter" aria-pressed={at >= 0} data-on={at >= 0 ? '' : undefined} disabled={at < 0 && full}
                    onClick={() => setIds((now) => (now.includes(l.id) ? now.filter((x) => x !== l.id) : now.length < OSONG.pickMax ? [...now, l.id] : now))}
                  >
                    <span><b>{l.from}</b><small>{l.body ?? ''}</small></span>
                    {at >= 0 && <i>{at + 1}</i>}
                  </button>
                )
              })}
            </div>
            {said && <p className="error" role="alert">{said}</p>}
            <button
              type="button" className="btn btn-red" disabled={busy || ids.length < OSONG.pickMin}
              onClick={() => {
                // Closed at once: the card behind says the words are being written.
                setPicking(false)
                if (rewrite) void call('make', { rewrite: true, picks: ids }, 'osong_rewrite', { how: 'picks', picked: ids.length })
                else void call('make', { picks: ids }, 'osong_started', { picked: ids.length })
              }}
            >{busy ? 'はじめています…' : ids.length < OSONG.pickMin ? `あと${OSONG.pickMin - ids.length}通えらぶ` : 'この年賀状で歌詞をつくる（無料）'}</button>
            <p className="kinen-fine">えらんだ年賀状の文は、歌詞をつくるためにAIのサービスへ送られます。</p>
          </Sheet>
        </div>,
        document.body,
      )}
    </div>
  )
}

/** この手紙を歌に, under a letter the owner has opened: paid for first, then made. */
export function LetterSong({ postId, letter, state }: {
  postId: string; letter: { id: number; from: string; body: string }; state: OsongState
}) {
  const first = state.songs.find((s) => s.letter === letter.id) ?? null
  const hook = useOwnSong(postId, letter.id, first, 'one')
  const { song } = hook
  const [sheet, setSheet] = useState(false)
  const offer = !song && state.sale
  const props = { scope: 'one', arm: state.arm, yen: state.one }
  useEffect(() => { if (offer) track('osong_offer_shown', props) }, [offer, letter.id])
  if (!song && !offer) return null
  return (
    <div className="own-one">
      {!song && (
        <button type="button" className="own-one-go" onClick={() => { track('osong_pay_opened', { ...props, tier: 'song' }); setSheet(true) }}>
          <span aria-hidden="true">♪</span>
          <span><b>この年賀状を歌にする</b><small>この言葉が、歌声のついた1曲に　{yenText(state.one)}</small></span>
          <u aria-hidden="true">›</u>
        </button>
      )}
      {song && <PaidSong postId={postId} song={song} scope="one" state={state} kicker={`${letter.from}さんの年賀状から`} hook={hook} />}
      {hook.said && <p className="error" role="alert">{hook.said}</p>}
      {sheet && (
        <PaySheet
          postId={postId} letter={letter.id} words={letter} scope="one" buy={{ what: 'song', yen: state.one }} arm={state.arm}
          onClose={() => setSheet(false)} onPaid={() => { setSheet(false); void hook.refresh() }}
        />
      )}
    </div>
  )
}
