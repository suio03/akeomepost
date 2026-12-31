// A song made from a post's letters, as a friend hears it: the owner who bought it sends /p/<id>/uta#t=<token>.
// The whole song, its words and whose letter each line came from; below, the way to a post of one's own.
import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { seo } from '../components/Chrome'
import { OwnPlayer } from '../components/OwnSongs'
import { api, errorText, track } from '../lib/client'

type Shared = { name: string; to: string; letter: number; title: string | null; words: string[]; credits: { line: string; from: string }[]; v: string | null; film: string | null }

export const Route = createFileRoute('/p_/$id/uta')({
  head: () => seo({ title: '年賀状からできた歌 | あけおめポスト', description: '届いた年賀状の言葉からできた歌です。', path: '/p', noindex: true }),
  ssr: false,
  component: UtaPage,
})

function UtaPage() {
  const { id } = Route.useParams()
  const [song, setSong] = useState<Shared | null>(null)
  const [t, setT] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const token = new URLSearchParams(window.location.hash.slice(1)).get('t') ?? ''
    if (!/^[a-z0-9]{16}$/.test(token)) return setError('このリンクでは歌を聴けません。送ってくれた人に、もう一度リンクを送ってもらってください。')
    setT(token)
    api<Shared>(`/p/${id}/osong/shared?t=${token}`).then(
      (r) => { setSong(r); track('osong_friend_opened', { scope: r.letter ? 'one' : 'all' }) },
      (err) => setError(errorText(err)),
    )
  }, [id])
  const scope = song?.letter ? 'one' : 'all'
  return (
    <main className="page uta-page">
      {error && <p className="error" role="alert">{error}</p>}
      {song && (
        <>
          <h1>{song.to}さんへの歌</h1>
          <p className="muted-light">{song.to}さんに届いた年賀状の言葉からできた歌です。あなたの言葉も、歌のなかにあるかもしれません。歌詞と音楽は、AIがつくりました。</p>
          <OwnPlayer
            src={`/api/p/${id}/osong/audio?t=${t}&v=${song.v}`} title={song.title} kicker={song.letter ? '年賀状から' : '年賀状をくれたみんなから'}
            words={song.words} credits={song.credits}
            onPlay={() => track('osong_friend_played', { scope })} onEnd={() => track('osong_friend_heard', { scope })}
          />
          {song.film && (
            <div className="own-film">
              <video src={`/api/p/${id}/osong/film?t=${t}&v=${song.film}`} controls playsInline preload="metadata" onPlay={() => track('osong_friend_film_played')} />
            </div>
          )}
          <div className="send-card own-card">
            <h2>あなたのポストにも、年賀状は届いていますか</h2>
            <p className="muted-light">あけおめポストは、友だちから年賀状が届く自分だけのポストです。届いた年賀状は、歌にもできます。</p>
            <Link to="/" className="btn btn-gold" onClick={() => track('osong_friend_cta', { scope })}>自分のポストをつくる</Link>
          </div>
        </>
      )}
    </main>
  )
}
