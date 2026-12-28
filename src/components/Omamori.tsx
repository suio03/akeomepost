import { useEffect, useRef, useState } from 'react'
import { expArm, externalUrl, savePictures, track, writerKey } from '../lib/client'
import { OMAMORI, OMAMORI_NOTE, PAY_ONCE, omamoriCode, omamoriGrade, omamoriKind, type OmamoriGrade, type OmamoriKind } from '../lib/shared'
import { makeCharmPic } from '../lib/sharePic'
import { Hagaki } from './Hagaki'
import { PassPay, usePrepay, visitorId } from './PassPay'
import { Sheet } from './Share'

/** One お守り: the picture with its kind written on the empty label. Sized by its width. `kind` may carry a grade (`kenko.kin`). */
export function Charm({ kind, className }: { kind: string; className?: string }) {
  const k = omamoriKind(kind)
  if (!k) return null
  const grade = omamoriGrade(kind).id
  return (
    <span className={`charm${className ? ` ${className}` : ''}`} data-n={k.label.length} data-grade={grade === 'nami' ? undefined : grade} aria-hidden="true">
      <img src={`/omamori/${k.id}.webp`} alt="" draggable={false} />
      <span className="charm-label">{k.label}</span>
    </span>
  )
}

/**
 * Experiment charm_sheet, on the sheet that takes the payment. In 14 days 81 visitors opened it, 1 tried to pay, and half
 * of those who closed it did so within 2.6 s: it showed a small picture, the price and the ways to pay. `preview` shows
 * first what the owner gets on New Year's Day (as CharmReveal draws it), `preview_100` the same at ¥100.
 */
const SHEET_ARMS = ['control', 'preview', 'preview_100'] as const
const sheetArm = () => expArm('ak_exp_charm_sheet', SHEET_ARMS)
/**
 * Experiment charm_ladder, on the offer under a posted letter. In two days 4,203 writers saw the one charm at ¥300, 1,133
 * picked a kind, 196 opened the pay sheet and 1 paid. `ladder` shows the charm in three grades with their prices
 * (OMAMORI.grades), the plain one chosen first; `control` sells the plain one only. Drawn apart from charm_sheet.
 */
const LADDER_ARMS = ['control', 'ladder'] as const
const ladderArm = () => expArm('ak_exp_charm_ladder', LADDER_ARMS)

/**
 * Under a posted letter: the writer can hang an お守り on it for the post's owner. Shows the owner's post in small with
 * the charm on the writer's own card, six kinds to pick from and the price; paying opens a sheet. Once given it says so.
 */
export function OmamoriGift({ postId, owner, from, sticker, given, sale, clientId, live, plaque, hint, unlocked, reload }: {
  postId: string; owner: string | null; from: string; sticker: string; given: string | null; unlocked?: boolean
  sale: { yen: number } | null; clientId?: string; live: boolean; plaque: string; hint: string; reload: () => void
}) {
  const [arm] = useState(sheetArm)
  const [ladder] = useState(ladderArm)
  const [kind, setKind] = useState<OmamoriKind>(OMAMORI.kinds[0].id)
  const [grade, setGrade] = useState<OmamoriGrade>(OMAMORI.grades[0].id)
  const [sheet, setSheet] = useState(false)
  const [paying, setPaying] = useState(false)
  const [done, setDone] = useState<string | null>(given)
  useEffect(() => { if (given) { setDone(given); setSheet(false) } }, [given])
  // Paid in the phone's browser (PassPay's `out`): coming back to this page with the sheet open asks the server again.
  const again = useRef(reload)
  again.current = reload
  useEffect(() => {
    if (!sheet) return
    const back = () => { if (document.visibilityState === 'visible') again.current() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [sheet])
  const offer = !done && !!sale && !!clientId
  const prepay = usePrepay(clientId, live)
  useEffect(() => {
    if (!offer) return
    track('omamori_offer_shown')
    track('experiment_exposure', { experiment: 'charm_sheet', arm })
    track('experiment_exposure', { experiment: 'charm_ladder', arm: ladder })
  }, [offer, arm, ladder])
  const trial = arm === 'preview_100'
  /** The plain grade's price here; the other grades cost what OMAMORI.grades says. */
  const plainYen = trial ? OMAMORI.trialYen : (sale?.yen ?? OMAMORI.yen)
  const yenOf = (g: OmamoriGrade) => (g === 'nami' ? plainYen : OMAMORI.grades.find((x) => x.id === g)!.yen)
  const yen = yenOf(grade)
  const order: Record<string, string> = { charm: kind, grade, ...(trial ? { price: 'trial' } : {}) }
  const who = owner ? `${owner}さん` : 'ポストの持ち主'
  /** /p/<id>/gift for the phone's browser: the writer's key and the choice go in the fragment, which is not sent to the server. */
  const outUrl = () => {
    const v = visitorId()
    const q = new URLSearchParams({ w: writerKey(), c: kind, g: grade, ...(trial ? { t: '1' } : {}), ...(v ? { v } : {}) })
    return externalUrl(`${window.location.origin}/p/${postId}/gift#${q}`)
  }
  /** The charm as it is written on a letter: what was given, or what is chosen now. */
  const code = done ?? omamoriCode(kind, grade)
  const k = omamoriKind(code)!
  const g = omamoriGrade(code)

  if (!done && !offer) return null
  const scene = (
    <div className="charm-scene" aria-hidden="true">
      <p className="charm-plq">{plaque}</p>
      <div className="charm-doors">
        <span className="charm-door"><Hagaki from="" sticker="" /></span>
        <span className="charm-door has">
          <Hagaki from={from} sticker={sticker} />
          <Charm key={code} kind={code} className="door-charm pop" />
          <span className="door-tag">あなた</span>
        </span>
        <span className="charm-door"><Hagaki from="" sticker="" /></span>
      </div>
      <p className="charm-hint">{hint}</p>
    </div>
  )
  if (done) {
    return (
      <div className="notice charm-gift">
        <h2>{k.label}のお守りを贈りました</h2>
        <p className="charm-sub">{who}のポストで、あなたの年賀状にかかっています。</p>
        {scene}
      </div>
    )
  }
  return (
    <div className="notice charm-gift" ref={prepay}>
      <h2>年賀状と一緒に、お守りを贈りませんか？</h2>
      <p className="charm-sub">贈ると、あなたの年賀状にお守りがかかります。</p>
      <p className="charm-cap"><b className="charm-mihon">見本</b>贈ると、{who}にはこう見えます</p>
      {scene}
      <div className="charm-picks" role="radiogroup" aria-label="お守りの種類">
        {OMAMORI.kinds.map((o) => (
          <button
            key={o.id} type="button" className="charm-pick" role="radio" aria-checked={kind === o.id} data-on={kind === o.id ? '' : undefined}
            aria-label={`${o.label}。${o.wish}`}
            onClick={() => { if (o.id !== kind) track('omamori_picked', { charm: o.id }); setKind(o.id) }}
          >
            <Charm kind={o.id} />
            <small>{o.short}</small>
          </button>
        ))}
      </div>
      <p className="charm-wish" aria-live="polite">「{k.wish}」</p>
      {ladder === 'ladder' && (
        <>
          <div className="charm-grades" role="radiogroup" aria-label="お守りの格">
            {OMAMORI.grades.map((o) => (
              <button
                key={o.id} type="button" className="charm-grade" role="radio" aria-checked={grade === o.id} data-on={grade === o.id ? '' : undefined}
                aria-label={`${o.label}。${o.says}。${yenOf(o.id).toLocaleString()}円`}
                onClick={() => { if (o.id !== grade) track('omamori_grade_picked', { grade: o.id }); setGrade(o.id) }}
              >
                <Charm kind={omamoriCode(kind, o.id)} />
                <b>{o.label}</b>
                <small>¥{yenOf(o.id).toLocaleString()}</small>
              </button>
            ))}
          </div>
          <p className="charm-says" aria-live="polite">{g.says}</p>
        </>
      )}
      <button type="button" className="btn btn-red" onClick={() => { setSheet(true); track('omamori_pay_opened', { charm: kind, arm, ladder, grade }) }}>
        このお守りを贈る　¥{yen.toLocaleString()}
      </button>
      <p className="charm-fine pay-once">{PAY_ONCE}</p>
      <p className="charm-fine">贈らなくても、年賀状はそのまま届きます。</p>
      <p className="charm-fine">税込。{OMAMORI_NOTE}</p>
      {sheet && (
        <Sheet title={arm !== 'control' && owner ? `${who}へのお守り` : 'お守りを贈る'} onClose={() => { if (!paying) { setSheet(false); track('omamori_pay_closed', { arm }) } }}>
          <div className="kinen-offer charm-pay">
            {arm === 'control' ? (
              <>
                <Charm kind={code} className="charm-pay-pic" />
                <p className="kinen-what">{k.label}のお守り{grade === 'nami' ? '' : `（${g.label}）`}を1つ</p>
                <p className="kinen-price">¥{yen.toLocaleString()}<small>（税込）</small></p>
                <p className="pay-once">{PAY_ONCE}</p>
              </>
            ) : (
              <>
                <p className="charm-see">{unlocked ? `年賀状を開けた${who}には、こう届きます` : `1月1日、${who}にはこう届きます`}</p>
                <div className="charm-prev" aria-hidden="true">
                  <div className="charm-rays" />
                  <Charm kind={code} />
                  <div className="charm-txt">
                    <p>{from}さんから</p>
                    <h3>{k.label}のお守り{grade === 'nami' ? '' : `（${g.label}）`}</h3>
                    <em>「{k.wish}」</em>
                  </div>
                </div>
                <p className="kinen-what">{unlocked ? '年賀状といっしょに、すぐ届きます' : '年賀状といっしょに、元日に届きます'}</p>
                <p className="charm-cost"><b>¥{yen.toLocaleString()}<small>（税込）</small></b><span>1回かぎり・自動更新なし・登録不要</span></p>
              </>
            )}
            <PassPay
              item="omamori" postId={postId} clientId={clientId!} live={live} yen={yen} order={order} onBusy={setPaying} out={outUrl()}
              label={`¥${yen.toLocaleString()}を支払って贈る`}
              onPaid={() => { setSheet(false); setDone(code); reload() }}
            />
            <p className="kinen-fine">{arm === 'control' ? `${OMAMORI_NOTE}${who}のポストで年賀状にかかり、元旦に年賀状と一緒に開きます。` : OMAMORI_NOTE}</p>
          </div>
        </Sheet>
      )}
    </div>
  )
}

const DOTS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2
  return { x: Math.round(Math.cos(a) * 130), y: Math.round(Math.sin(a) * 130) }
})

/**
 * The owner opened a letter that carries an お守り: it drops in with light behind it, says who gave it and what it wishes,
 * and can be saved as a phone wallpaper. `onRead` goes on to the letter.
 */
export function CharmReveal({ kind, from, to, season, onRead }: { kind: string; from: string; to: string | null; season: number; onRead: () => void }) {
  const k = omamoriKind(kind)
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState<string | null>(null)
  useEffect(() => {
    if (k) track('omamori_opened', { charm: k.id })
  }, [k])
  if (!k) return null
  async function save() {
    setBusy(true)
    try {
      const blob = await makeCharmPic({ kind: k!.id, label: k!.label, from, to, season })
      track('omamori_wallpaper', { charm: k!.id })
      // Where the page can't hand over a file (in-app browsers), the picture is shown to be long-pressed.
      if (!(await savePictures([blob], `akeomepost-omamori-${k!.id}`))) setShown(URL.createObjectURL(blob))
    } catch {}
    setBusy(false)
  }
  return (
    <div className="charm-open">
      <div className="charm-rays" aria-hidden="true" />
      {DOTS.map((d, i) => <i key={i} className="charm-dot" style={{ '--x': `${d.x}px`, '--y': `${d.y}px` } as React.CSSProperties} aria-hidden="true" />)}
      <Charm kind={kind} className="charm-big" />
      <div className="charm-txt">
        <p>{from}さんから</p>
        <h3>{k.label}のお守り</h3>
        <em>「{k.wish}」</em>
      </div>
      {shown ? (
        <div className="charm-shown">
          <img src={shown} alt={`${k.label}のお守りの壁紙`} />
          <b>画像を長押しして保存</b>
        </div>
      ) : null}
      <div className="charm-btns">
        <button type="button" className="btn btn-gold btn-small" disabled={busy} onClick={save}>{busy ? '作っています…' : '壁紙にして保存'}</button>
        <button type="button" className="btn btn-ghost btn-small" onClick={onRead}>年賀状を読む</button>
      </div>
    </div>
  )
}
