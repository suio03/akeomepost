import { useEffect, useRef, useState } from 'react'
import type { CardData, CardHandle } from '../lib/popupCard'
import { PopupCard } from './PopupCard'

/**
 * The card as one picture, with ways to send or keep it: what an owner without 特別版 gets. The card itself is set up
 * out of sight, opened, and photographed once it lies open.
 */
export function CardStill({ data, onClose, onStep }: { data: CardData; onClose: () => void; onStep: (step: 'made' | 'sent' | 'saved') => void }) {
  const [pic, setPic] = useState<{ file: File; url: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const card = useRef<CardHandle | null>(null)
  const step = useRef(onStep)
  step.current = onStep
  useEffect(() => () => { if (pic) URL.revokeObjectURL(pic.url) }, [pic])
  // A phone that cannot draw the card never says so here: give up after a while.
  useEffect(() => {
    if (pic) return
    const id = setTimeout(() => setFailed(true), 15_000)
    return () => clearTimeout(id)
  }, [!pic])
  const shoot = () => setTimeout(() => card.current?.picture().then((b) => {
    const file = new File([b], 'akeomepost-card.png', { type: 'image/png' })
    setPic({ file, url: URL.createObjectURL(file) })
    step.current('made')
  }, () => setFailed(true)), 500)
  const canSend = !!pic && typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [pic.file] })
  return (
    <div className="card-full card-still" role="dialog" aria-label="カードの画像">
      {!pic && (
        <>
          <PopupCard className="card-still-stage" data={data} bare onHandle={(h) => { card.current = h; h?.toggle() }} onOpened={shoot} />
          <p className="card-still-wait">{failed ? 'このブラウザでは画像をつくれませんでした。' : '画像を用意しています…'}</p>
        </>
      )}
      {pic && (
        <>
          <img src={pic.url} alt="みんなの切手と名前が並ぶカード" />
          <div className="card-still-ways">
            {canSend && <button type="button" className="btn btn-red" onClick={() => navigator.share({ files: [pic.file] }).then(() => step.current('sent'), () => {})}>送る・保存する</button>}
            <a className={canSend ? 'btn' : 'btn btn-red'} href={pic.url} download={pic.file.name} onClick={() => step.current('saved')}>ダウンロード</a>
          </div>
          <p className="card-still-tip">保存できないときは、画像を長押ししてください</p>
        </>
      )}
      <button type="button" className="card-full-x" aria-label="とじる" onClick={onClose}>×</button>
    </div>
  )
}
