import { useEffect, useRef, useState } from 'react'
import { api, errorText, track, writerKey } from '../lib/client'
import { SONG, type SongStyle } from '../lib/shared'
import { PassPay } from './PassPay'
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

/** Both versions of a song with the words under them. `who` says who is listening, for the count of plays. */
export function SongPlayers({ postId, letter, song, access, who }: {
  postId: string; letter: number; song: { lyrics: string | null; tracks: string[] }; access: { k: string } | { w: string }; who: 'writer' | 'owner'
}) {
  const box = useRef<HTMLDivElement>(null)
  // One at a time: starting a version stops the other.
  const onPlay = (n: number) => (e: React.SyntheticEvent<HTMLAudioElement>) => {
    box.current?.querySelectorAll('audio').forEach((a) => a !== e.currentTarget && a.pause())
    track('song_played', { who, v: n })
  }
  return (
    <div className="song-players" ref={box}>
      {song.tracks.map((v, i) => (
        <label key={v}>
          <span>{song.tracks.length > 1 ? `バージョン${i + 1}` : '歌'}</span>
          <audio controls preload="none" src={songUrl(postId, letter, i + 1, v, access)} onPlay={onPlay(i + 1)} />
        </label>
      ))}
      {song.lyrics && (
        <details className="song-words">
          <summary>歌詞を見る</summary>
          <p>{song.lyrics.replace(/^\[[^\]]+\]\n?/gm, '').trim()}</p>
        </details>
      )}
    </div>
  )
}

/**
 * 歌の贈りもの, on the writer's page after their letter is in the post: three styles, each with the chorus of a sample
 * to hear, then payment; the song is then made (about a minute, the page asks how it stands) and both versions play
 * here. The owner hears them when the letter is opened.
 */
export function SongGift({ postId, letter, owner, opened, song: first, sale, clientId, live, reload }: {
  postId: string; letter: number; owner: string | null; opened: boolean; song: MySong | null
  sale: { yen: number } | null; clientId?: string; live: boolean; reload: () => void
}) {
  const [song, setSong] = useState(first)
  const [style, setStyle] = useState<SongStyle>('wafu')
  const [playing, setPlaying] = useState<SongStyle | null>(null)
  const [sheet, setSheet] = useState(false)
  const [paying, setPaying] = useState(false)
  const [callName, setCallName] = useState(owner ?? '')
  const [said, setSaid] = useState('')
  const audio = useRef<HTMLAudioElement | null>(null)
  const making = song?.status === 'making'
  const offer = !song && !!sale && !!clientId
  const who = owner ? `${owner}さん` : 'ポストの持ち主'

  useEffect(() => { if (first) setSong(first) }, [first])
  useEffect(() => {
    if (offer) track('song_offer_shown')
  }, [offer])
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

  function sample(id: SongStyle) {
    const a = (audio.current ??= new Audio())
    if (playing === id) {
      a.pause()
      return setPlaying(null)
    }
    a.src = `/song/sample-${id}.mp3`
    a.onended = () => setPlaying(null)
    a.play().then(() => setPlaying(id), () => setPlaying(null))
    setStyle(id)
    track('song_sample_played', { style: id })
  }
  function pick(id: SongStyle) {
    if (id !== style) track('song_style_picked', { style: id })
    setStyle(id)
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
        <SongPlayers postId={postId} letter={letter} song={song} access={{ w: writerKey() }} who="writer" />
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
  return (
    <div className="notice song-gift">
      <h2><span aria-hidden="true">♪</span> 年賀状を歌にして贈る</h2>
      <p>あなたの年賀状のことばが、{who}のための歌になります。まずは聴いて、曲調を選んでください。</p>
      <div className="song-styles" role="radiogroup" aria-label="曲調">
        {SONG.styles.map((s) => (
          <div key={s.id} className="song-style" data-on={style === s.id ? '' : undefined}>
            <button type="button" className="song-play" aria-label={`${s.name}のサンプルを${playing === s.id ? '止める' : '聴く'}`} onClick={() => sample(s.id)}>
              <PlayIcon on={playing === s.id} />
            </button>
            <button type="button" className="song-pick" role="radio" aria-checked={style === s.id} onClick={() => pick(s.id)}>
              <b>{s.name}</b>
              <small>{s.note}</small>
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="btn btn-red" onClick={openPay}>この曲調で贈る　¥{sale!.yen}</button>
      <p className="song-fine">税込。2バージョン届きます。サンプルはサビの部分です。</p>
      {sheet && (
        <Sheet title="歌の贈りもの" onClose={() => { if (!paying) { setSheet(false); track('song_pay_closed') } }}>
          <div className="kinen-offer song-pay">
            <p className="kinen-what">{SONG.styles.find((s) => s.id === style)!.name}・2バージョン</p>
            <p className="kinen-price">¥{sale!.yen}<small>（税込）</small></p>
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
