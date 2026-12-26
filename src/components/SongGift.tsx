import { useEffect, useRef, useState } from 'react'
import { api, errorText, track, writerKey } from '../lib/client'
import { PAY_ONCE, SONG, type SongStyle } from '../lib/shared'
import { PassPay, usePrepay } from './PassPay'
import { Sheet } from './Share'

/** A letter's song as its writer sees it (GET /api/p/:id/song). */
export type MySong = {
  status: 'making' | 'done' | 'failed'; style: string; title: string | null; lyrics: string | null
  reason: string | null; retry: boolean; tracks: string[]
}
/** A finished song as the post's owner hears it. */
export type GivenSong = { title: string | null; lyrics: string | null; style: string; tracks: string[] }

const songUrl = (postId: string, letter: number, n: number, v: string, key: { k: string } | { w: string }) =>
  `/api/p/${postId}/letters/${letter}/song/${n}?v=${v}&${'k' in key ? `k=${key.k}` : `w=${key.w}`}`

const PlayIcon = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">
    {on ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}
  </svg>
)

/**
 * A song with its words: one player made of a button, a line that fills and the lyrics. `who` says who is listening,
 * for the count of plays. With `auto` it starts as soon as it is shown (the owner has just tapped the envelope); a
 * browser that refuses sound without a tap of its own leaves the button to press.
 */
export function SongPlayer({ postId, letter, song, access, who, from, auto }: {
  postId: string; letter: number; song: { title: string | null; lyrics: string | null; tracks: string[] }
  access: { k: string } | { w: string }; who: 'writer' | 'owner'; from?: string; auto?: boolean
}) {
  const audio = useRef<HTMLAudioElement>(null)
  const [on, setOn] = useState(false)
  const [at, setAt] = useState(0)
  const started = useRef(false)
  useEffect(() => {
    const a = audio.current
    if (auto && a) a.play().then(() => track('song_played', { who, auto: 1 }), () => {})
    return () => a?.pause()
  }, [auto, who])
  const toggle = () => {
    const a = audio.current
    if (!a) return
    if (!a.paused) return a.pause()
    a.play().then(() => { if (!started.current) track('song_played', { who, auto: 0 }) }, () => {})
  }
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audio.current
    if (!a || !a.duration) return
    const r = e.currentTarget.getBoundingClientRect()
    a.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * a.duration
  }
  if (!song.tracks[0]) return null
  return (
    <div className="song-now" data-on={on ? '' : undefined}>
      {from && <p className="song-from"><span aria-hidden="true">♪</span> {from}さんから歌の贈りもの</p>}
      {song.title && <h3>{song.title}</h3>}
      <div className="song-bars" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="song-ctl">
        <button type="button" className="song-pp" aria-label={on ? '歌を止める' : '歌を聴く'} onClick={toggle}><PlayIcon on={on} /></button>
        <div className="song-line" onClick={seek}><i style={{ width: `${at * 100}%` }} /></div>
      </div>
      {!on && at === 0 && <p className="song-tap">▶ を押すと歌が流れます</p>}
      {song.lyrics && <p className="song-lyric">{song.lyrics.replace(/^\[[^\]]+\]\n?/gm, '').trim()}</p>}
      <audio
        ref={audio} preload={auto ? 'auto' : 'none'} src={songUrl(postId, letter, 1, song.tracks[0], access)}
        onPlay={() => { started.current = true; setOn(true) }} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0) }}
        onTimeUpdate={(e) => setAt(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)}
      />
    </div>
  )
}

/**
 * 歌の贈りもの, on the writer's page after their letter is in the post: three styles, each with the chorus of a sample
 * to hear, then payment; the song is then made (about a minute, the page asks how it stands) and plays here. The
 * owner hears it when the letter is opened.
 */
export function SongGift({ postId, letter, owner, from, body, opened, song: first, sale, clientId, live, reload, fold }: {
  postId: string; letter: number; owner: string | null; from: string; body: string | null; opened: boolean; song: MySong | null
  sale: { yen: number } | null; clientId?: string; live: boolean; reload: () => void
  /** The offer starts as one row (お守り is the card above it) and opens into the card on a tap. */
  fold?: boolean
}) {
  const [folded, setFolded] = useState(!!fold)
  const [song, setSong] = useState(first)
  const [style, setStyle] = useState<SongStyle>('wafu')
  const [playing, setPlaying] = useState<SongStyle | null>(null)
  const [at, setAt] = useState(0)
  const [sheet, setSheet] = useState(false)
  const [paying, setPaying] = useState(false)
  const [callName, setCallName] = useState(owner ?? '')
  const [said, setSaid] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null)
  const making = song?.status === 'making'
  const offer = !song && !!sale && !!clientId
  const prepay = usePrepay(clientId, live)
  const who = owner ? `${owner}さん` : 'ポストの持ち主'

  useEffect(() => { if (first) setSong(first) }, [first])
  useEffect(() => {
    if (offer) track('song_offer_shown', { fold: fold ? 1 : 0 })
  }, [offer, fold])
  useEffect(() => () => audio.current?.pause(), [])

  // While the song is being made: ask how it stands, a few seconds after each answer.
  useEffect(() => {
    if (!making) return
    let off = false
    let timer: ReturnType<typeof setTimeout>
    const ask = async () => {
      try {
        const r = await api<{ song: MySong | null }>(`/p/${postId}/song?w=${writerKey()}`)
        if (off) return
        if (r.song && r.song.status !== 'making') {
          track(r.song.status === 'done' ? 'song_done' : 'song_fail', { style: r.song.style, reason: r.song.reason ?? '' })
          setSong(r.song)
          reload()
          return
        }
        if (r.song) setSong(r.song)
      } catch {}
      if (!off) timer = setTimeout(ask, 4000)
    }
    ask()
    return () => { off = true; clearTimeout(timer) }
  }, [making, postId])

  /** Plays a style's chorus inside the small picture of the owner's opened letter; `by` is what was pressed. */
  function sample(id: SongStyle, by: 'style' | 'picture' = 'style') {
    const a = (audio.current ??= new Audio())
    if (playing === id) {
      a.pause()
      return setPlaying(null)
    }
    a.src = `/song/sample-${id}.mp3`
    a.onended = () => setPlaying(null)
    a.ontimeupdate = () => setAt(a.duration ? a.currentTime / a.duration : 0)
    setAt(0)
    a.play().then(() => setPlaying(id), () => setPlaying(null))
    if (id !== style) track('song_style_picked', { style: id })
    setStyle(id)
    track('song_sample_played', { style: id, by })
  }
  function openPay() {
    audio.current?.pause()
    setPlaying(null)
    setSheet(true)
    track('song_pay_opened', { style })
  }
  async function retry() {
    setSaid('')
    try {
      const r = await api<{ song: MySong | null }>(`/p/${postId}/song/retry`, { body: { w: writerKey() } })
      track('song_retry')
      setSong(r.song)
    } catch (e) {
      setSaid(errorText(e))
    }
  }

  if (!song && !offer) return null
  if (song?.status === 'done') {
    return (
      <div className="notice song-gift">
        <h2><span aria-hidden="true">♪</span> 歌ができました</h2>
        <p>{opened ? `${who}に届いています。` : `${who}が年賀状をひらくと、この歌が流れます。`}</p>
        <SongPlayer postId={postId} letter={letter} song={song} access={{ w: writerKey() }} who="writer" />
      </div>
    )
  }
  if (making) {
    return (
      <div className="notice song-gift" role="status">
        <h2><span className="song-spin" aria-hidden="true">♪</span> 歌を作っています…</h2>
        <p>1分ほどかかります。このページを開いたままお待ちください。</p>
      </div>
    )
  }
  if (song?.status === 'failed') {
    return (
      <div className="notice song-gift">
        <h2>歌を作れませんでした</h2>
        {song.retry ? (
          <>
            <p>お支払いは済んでいます。もう一度お試しください（追加の料金はかかりません）。</p>
            <button type="button" className="btn btn-red" onClick={retry}>もう一度作る</button>
          </>
        ) : (
          <p>申し訳ありません。お支払いは返金します。ページ下の「質問・アイデア」からご連絡ください。</p>
        )}
        {said && <p className="pay-said" role="alert">{said}</p>}
      </div>
    )
  }
  if (folded) {
    return (
      <button type="button" className="song-row" onClick={() => { setFolded(false); track('song_row_opened') }}>
        <i aria-hidden="true">♪</i>
        <span><b>歌も贈れます</b><small>年賀状が1曲の歌になります　¥{sale!.yen}</small></span>
        <u aria-hidden="true">›</u>
      </button>
    )
  }
  return (
    <div className="notice song-gift" ref={prepay}>
      <h2><span aria-hidden="true">♪</span> 年賀状を歌にして贈る</h2>
      <p className="song-cap">{who}がひらくと、こう届いて歌が流れます</p>
      <div className="song-scene">
        <div className="song-paper">
          <p className="song-paper-from">{from}さんから</p>
          <div className="song-now" data-on={playing ? '' : undefined}>
            <p className="song-from"><span aria-hidden="true">♪</span> {from}さんから歌の贈りもの</p>
            <h3>{owner ? `${owner}へ、新年のうた` : '新年のうた'}</h3>
            <div className="song-ctl">
              <button type="button" className="song-pp" aria-label={playing ? 'サンプルを止める' : 'サンプルを聴く'} onClick={() => sample(playing ?? style, 'picture')}>
                <PlayIcon on={!!playing} />
              </button>
              <div className="song-line" aria-hidden="true"><i style={{ width: `${(playing ? at : 0) * 100}%` }} /></div>
              <div className="song-bars" aria-hidden="true"><i /><i /><i /><i /><i /></div>
            </div>
          </div>
          {body && <p className="song-paper-body">{body}</p>}
        </div>
      </div>
      <p className="song-fine song-hear" aria-live="polite">
        {playing ? `${SONG.styles.find((x) => x.id === playing)!.name}のサンプルを再生中` : '曲調を押すと、サンプルが流れます'}
      </p>
      <div className="song-styles" role="radiogroup" aria-label="曲調">
        {SONG.styles.map((s) => (
          <button
            key={s.id} type="button" className="song-style" role="radio" aria-checked={style === s.id} data-on={style === s.id ? '' : undefined}
            aria-label={`${s.name}。${s.note}。${playing === s.id ? 'サンプルを止める' : 'サンプルを聴く'}`} onClick={() => sample(s.id)}
          >
            <PlayIcon on={playing === s.id} />
            <b>{s.name}</b>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-red" onClick={openPay}>この曲調で贈る　¥{sale!.yen}</button>
      <p className="song-fine pay-once">{PAY_ONCE}</p>
      <p className="song-fine">税込。歌詞はあなたの年賀状から作ります。</p>
      <p className="song-fine">年賀状はもう届いています。歌はお好みでどうぞ。</p>
      {sheet && (
        <Sheet title="歌の贈りもの" onClose={() => { if (!paying) { setSheet(false); track('song_pay_closed') } }}>
          <div className="kinen-offer song-pay">
            <p className="kinen-what">{SONG.styles.find((s) => s.id === style)!.name}の歌を1曲</p>
            <p className="kinen-price">¥{sale!.yen}<small>（税込）</small></p>
            <p className="pay-once">{PAY_ONCE}</p>
            <label className="song-name">
              <span>歌の中での呼び名</span>
              <input value={callName} onChange={(e) => setCallName(e.target.value)} maxLength={SONG.callName} placeholder="例：みさき" autoComplete="off" />
              <small>ひらがなで書くと、正しく歌われます。</small>
            </label>
            <p className="kinen-fine">お支払いのあと、1分ほどで歌ができます。歌詞は年賀状のことばからAIが作ります。</p>
            <PassPay
              item="song" postId={postId} clientId={clientId!} live={live} yen={sale!.yen} label={`¥${sale!.yen}を支払って歌を作る`}
              order={{ style, callName: callName.trim() }} onBusy={setPaying}
              onPaid={() => { setSheet(false); setSong({ status: 'making', style, title: null, lyrics: null, reason: null, retry: false, tracks: [] }) }}
            />
          </div>
        </Sheet>
      )}
    </div>
  )
}
