import { useEffect, useRef, useState } from 'react'
import { PopupCard } from './PopupCard'
import type { CardHandle } from '../lib/popupCard'
import { SAMPLE_CARD, SAMPLE_SONG } from '../lib/specialSample'


/** The line sung at `t` seconds, -1 before the first. */
const lineAt = (t: number) => SAMPLE_SONG.reduce((found, l, i) => (l.at <= t + 0.15 ? i : found), -1)

/**
 * 特別版カード as it is when finished, over the whole screen: a card made from made-up letters to ゆい, and its song.
 * The tap that opens the card starts the song; the line being sung is shown with whose letter it is from, and that
 * friend's stamp hops. Once the card has been opened, `make` is offered (the visitor's own card).
 * `onEvent`: the card was opened (`opened`), the song started (`song`, once), was heard to the end (`heard`).
 */
export function SpecialDemo({ quiet, onMake, onClose, onEvent }: {
  /** Something lies over the demo: the song waits. */
  quiet?: boolean
  onMake: (sec: number) => void; onClose: () => void; onEvent: (what: 'opened' | 'song' | 'heard') => void
}) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const card = useRef<CardHandle | null>(null)
  const [open, setOpen] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [ended, setEnded] = useState(false)
  const [offer, setOffer] = useState(false)
  const told = useRef({ opened: false, song: false })
  const index = useRef(-1)
  const event = useRef(onEvent)
  event.current = onEvent

  function song() {
    if (audio.current) return audio.current
    const a = (audio.current = new Audio('/song/sample-special.mp3'))
    a.onplay = () => { setPlaying(true); setEnded(false) }
    a.onpause = () => setPlaying(false)
    a.onended = () => { setEnded(true); setOffer(true); event.current('heard') }
    a.ontimeupdate = () => {
      const t = a.currentTime
      setAt(t)
      // A new line: the friend whose words they are hops; in the chorus, everyone.
      const i = lineAt(t)
      if (i === index.current) return
      index.current = i
      const l = SAMPLE_SONG[i]
      if (l) card.current?.hop(l.from ? SAMPLE_CARD.friends.findIndex((f) => f.name === l.from) : -1)
    }
    return a
  }
  const play = () => song().play().then(() => { if (!told.current.song) { told.current.song = true; event.current('song') } }, () => {})
  useEffect(() => () => audio.current?.pause(), [])
  useEffect(() => { if (quiet) audio.current?.pause() }, [quiet])

  const line = playing || (at > 0 && !ended) ? SAMPLE_SONG[lineAt(at)] : undefined
  return (
    <div className="card-full sp-demo" role="dialog" aria-label="特別版カードの見本">
      <PopupCard
        className="card-full-box" data={SAMPLE_CARD} bare
        onHandle={(h) => { card.current = h }}
        onTurned={(o) => {
          setOpen(o)
          if (!o) return
          setOffer(true)
          // Inside the tap: a phone lets sound start here and nowhere later.
          if (!playing && !ended) play()
          if (!told.current.opened) { told.current.opened = true; event.current('opened') }
        }}
      />
      <p className="sp-demo-tag"><b>見本</b>ゆいさんに届いた年賀状からつくった、特別版カード</p>
      <button type="button" className="card-full-x" aria-label="とじる" onClick={onClose}>×</button>
      <div className="sp-demo-foot">
        {!open ? (
          <p className="sp-demo-hint">カードをタップしてひらく<small>歌が流れます</small></p>
        ) : (
          <div className="sp-demo-song">
            <button type="button" className="sp-play" data-on={playing ? '' : undefined} onClick={() => (playing ? audio.current?.pause() : play())} aria-label={playing ? '歌をとめる' : '歌をきく'}><span /></button>
            {line ? (
              <p><b key={line.at}>{line.text}</b><small>{line.from ? `♪ ${line.from}の年賀状から` : '♪ みんなの年賀状から'}</small></p>
            ) : (
              <p><b>{ended ? 'もういちど きく' : playing ? '♪' : '歌をきく'}</b><small>年賀状の言葉が、そのまま歌詞になります</small></p>
            )}
          </div>
        )}
        {offer && <button type="button" className="btn btn-red sp-demo-make" data-big={ended ? '' : undefined} onClick={() => onMake(Math.round(audio.current?.currentTime ?? 0))}>わたしのカードをつくる</button>}
      </div>
    </div>
  )
}
