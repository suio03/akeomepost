import { useEffect, useRef, useState } from 'react'
import type { CardData, CardHandle } from '../lib/popupCard'

/** The pop-up card. three.js and the card's code are fetched when this is first shown, never with the page. */
export function PopupCard({ data, className, onOpened, onFriend, onPicture, onTurned, onHandle, bare }: {
  data: CardData; className?: string; onOpened?: () => void; onFriend?: (index: number) => void
  /** Given, the open card has 画像を保存: the picture is shown with ways to send or keep it, and the page hears each step. */
  onPicture?: (step: 'made' | 'sent' | 'saved') => void
  /** The card began to open (true) or to fold. Called inside the tap that did it, so that sound may start there. */
  onTurned?: (open: boolean) => void
  /** The card's handle once it is ready, null when it is gone. */
  onHandle?: (h: CardHandle | null) => void
  /** Without the button that folds the open card. */
  bare?: boolean
}) {
  const [pic, setPic] = useState<{ file: File; url: string } | null>(null)
  const shut = () => setPic((p) => { if (p) URL.revokeObjectURL(p.url); return null })
  const make = () => handleRef.current?.picture().then((b) => {
    const file = new File([b], 'akeomepost-card.png', { type: 'image/png' })
    setPic({ file, url: URL.createObjectURL(file) })
    onPicture?.('made')
  }).catch(() => {})
  // The phone's own sheet (LINE, Instagram, the photo library), where the browser can hand a picture to it.
  const canSend = !!pic && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [pic.file] })
  const send = () => pic && navigator.share({ files: [pic.file] }).then(() => onPicture?.('sent')).catch(() => {})
  const pill = { border: 0, borderRadius: 999, padding: '12px 22px', fontWeight: 700, fontSize: 16, textDecoration: 'none' } as const
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const handleRef = useRef<CardHandle | null>(null)
  const friend = useRef(onFriend)
  friend.current = onFriend
  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => setNote(''), 2400)
    return () => clearTimeout(id)
  }, [note])
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const opened = useRef(onOpened)
  opened.current = onOpened
  const turned = useRef(onTurned)
  turned.current = onTurned
  const given = useRef(onHandle)
  given.current = onHandle
  const key = JSON.stringify(data)
  useEffect(() => {
    let handle: CardHandle | null = null
    let gone = false
    setState('loading')
    setOpen(false)
    import('../lib/popupCard')
      .then((m) => {
        const d = JSON.parse(key) as CardData
        return m.mountCard(box.current!, d, {
          opened: () => opened.current?.(),
          turned: (o) => { setOpen(o); turned.current?.(o) },
          // Before the new year a friend's piece only says that the letter is still shut.
          friend: (i) => (d.sealed ? setNote(`${d.friends[i]?.name ?? ''}の年賀状は、元旦までひみつ`) : friend.current?.(i)),
        })
      })
      .then((h) => {
        if (gone) return h.dispose()
        handle = h
        handleRef.current = h
        given.current?.(h)
        setState('ready')
      })
      .catch(() => { if (!gone) setState('failed') })
    return () => {
      gone = true
      given.current?.(null)
      handle?.dispose()
    }
  }, [key])
  return (
    <div ref={box} className={className} style={{ position: 'relative' }} data-state={state}>
      {state === 'loading' && <p style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', margin: 0 }}>カードを用意しています…</p>}
      {state === 'failed' && <p style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', margin: 0 }}>このブラウザではカードを表示できません。</p>}
      {state === 'ready' && open && onPicture && (
        <button type="button" onClick={make} style={{ position: 'absolute', left: 12, bottom: 12, border: 0, borderRadius: 999, padding: '8px 16px', background: '#c2421f', color: '#fffdf8', fontWeight: 700, boxShadow: '0 2px 8px rgba(80,50,10,0.18)' }}>画像を保存</button>
      )}
      {state === 'ready' && open && !bare && (
        <button type="button" onClick={() => handleRef.current?.toggle()} style={{ position: 'absolute', right: 12, bottom: 12, border: 0, borderRadius: 999, padding: '8px 16px', background: 'rgba(255,253,248,0.92)', color: '#c2421f', fontWeight: 700, boxShadow: '0 2px 8px rgba(80,50,10,0.18)' }}>とじる</button>
      )}
      {pic && (
        <div role="dialog" aria-label="カードの画像" onClick={shut} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(31,36,51,0.92)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '16px 16px calc(16px + env(safe-area-inset-bottom))' }}>
          <img src={pic.url} alt="ポップアップカード" onClick={(e) => e.stopPropagation()} style={{ minHeight: 0, flex: '0 1 auto', maxHeight: '70%', maxWidth: '100%', borderRadius: 12, WebkitTouchCallout: 'default', userSelect: 'auto' }} />
          <div onClick={(e) => e.stopPropagation()} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            {canSend && <button type="button" onClick={send} style={{ ...pill, background: '#c2421f', color: '#fffdf8' }}>送る・保存する</button>}
            <a href={pic.url} download={pic.file.name} onClick={() => onPicture?.('saved')} style={{ ...pill, background: canSend ? '#fffdf8' : '#c2421f', color: canSend ? '#c2421f' : '#fffdf8' }}>ダウンロード</a>
          </div>
          <p style={{ margin: 0, color: '#fffdf8', fontSize: 13, textAlign: 'center' }}>保存できないときは、画像を長押ししてください</p>
          <button type="button" onClick={shut} style={{ ...pill, padding: '8px 18px', background: 'transparent', color: '#fffdf8', fontSize: 14 }}>とじる</button>
        </div>
      )}
      {note && <p role="status" style={{ position: 'absolute', left: '50%', top: 14, transform: 'translateX(-50%)', margin: 0, padding: '8px 16px', borderRadius: 999, background: 'rgba(31,36,51,0.88)', color: '#fffdf8', fontWeight: 700, whiteSpace: 'nowrap' }}>{note}</p>}
    </div>
  )
}
