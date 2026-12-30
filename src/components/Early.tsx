// 早めに読む: the owner pays to open letters before New Year (EARLY in ../lib/shared). EarlyCard stands on top of the
// owner's page and lists the sealed letters; EarlySheet is the payment. The server assigns the early_price arm.
import { useEffect, useState } from 'react'
import { externalUrl, ownerKey, ownerUrl, track } from '../lib/client'
import { PassPay, usePrepay } from './PassPay'
import { Sheet } from './Share'

/** `sale`: still sold here. `all`: the price of the whole post now. `hasAll`: the whole post is bought. `singles`: letters bought one by one. */
export type EarlyState = { arm: 'control' | 'low'; sale: boolean; one: number; all: number; hasAll: boolean; singles: number }
export type EarlyLetter = { id: number; from: string; opened: boolean; hasImage?: boolean; len?: number; early?: boolean }
export type EarlyPick = number | 'all'
type EarlyPost = { id: string; payClient?: string; payLive?: boolean; early?: EarlyState | null; letters: EarlyLetter[] }

const SHOWN = 4
const yen = (n: number) => `¥${n.toLocaleString()}`

export function EarlyCard({ post, opening, onPick, onRead }: {
  post: EarlyPost; opening: number | null; onPick: (pick: EarlyPick, from: string) => void; onRead: (id: number) => void
}) {
  const early = post.early!
  const sealed = post.letters.filter((l) => !l.opened)
  const ready = sealed.filter((l) => l.early)
  const locked = sealed.filter((l) => !l.early)
  const [more, setMore] = useState(false)
  const prepay = usePrepay(early.sale ? post.payClient : undefined, !!post.payLive)
  const step = sealed.length >= 10 ? '10+' : sealed.length >= 4 ? '4-9' : String(sealed.length)
  useEffect(() => { track('early_shown', { sealed: step, sale: early.sale ? '1' : '0' }) }, [step, early.sale])
  const eligible = early.sale && locked.length > 0
  useEffect(() => {
    if (eligible) track('experiment_exposure', { experiment: 'early_price', arm: early.arm })
  }, [post.id, eligible, early.arm])
  if (!sealed.length) return null
  // Letters that may be opened come first.
  const list = early.sale ? [...ready, ...locked] : ready
  const shown = more ? list : list.slice(0, SHOWN)
  const bought = early.hasAll || early.singles > 0
  return (
    <section className="early" ref={prepay} aria-label="早めに読む">
      <h2>{early.hasAll ? 'ぜんぶ、いますぐ読めます' : bought ? 'つづきも、いますぐ読めます' : <>元旦まで待てない？<br />いますぐ読めます</>}</h2>
      <p className="early-sub">
        {early.hasAll
          ? 'これから届く年賀状も、届いたらすぐに開けられます。'
          : `${sealed.length}通の年賀状が、封をしたまま届いています。`}
      </p>
      {eligible && <p className="early-fine">1月1日0時（日本時間）からは無料で読めます。</p>}
      <ul className="early-list">
        {shown.map((l) => (
          <li key={l.id}>
            <span className="early-who"><b>{l.from}</b>さん</span>
            <span className="early-len">{l.len ? `${l.len}文字` : ''}{l.hasImage ? '・絵入り' : ''}</span>
            {l.early
              ? <button type="button" className="early-go on" disabled={opening !== null} onClick={() => onRead(l.id)}>開ける</button>
              : <button type="button" className="early-go" onClick={() => onPick(l.id, 'card')}>今すぐ読む {yen(early.one)}</button>}
          </li>
        ))}
      </ul>
      {list.length > SHOWN && !more && (
        <button type="button" className="early-more" onClick={() => { setMore(true); track('early_more') }}>ほか{list.length - SHOWN}通を見る</button>
      )}
      {eligible && (
        <>
          <button type="button" className="btn btn-gold early-all" onClick={() => onPick('all', 'card')}>
            {bought ? `のこりも今すぐ読む ${yen(early.all)}` : `${sealed.length}通ぜんぶ今すぐ読む ${yen(early.all)}`}
          </button>
          <p className="early-fine">{locked.length > 1 && `1通あたり約${yen(Math.round(early.all / locked.length))}。`}元旦までに届く分も含みます。</p>
        </>
      )}
    </section>
  )
}

/** The payment: this letter alone, or every letter of the post. `pick` 'all': no letter was chosen, only the whole post is offered. */
export function EarlySheet({ post, pick, onPaid, onClose }: { post: EarlyPost; pick: EarlyPick; onPaid: (pick: EarlyPick) => void; onClose: () => void }) {
  const early = post.early!
  const locked = post.letters.filter((l) => !l.opened && !l.early)
  const letter = pick === 'all' ? null : post.letters.find((l) => l.id === pick) ?? null
  const [all, setAll] = useState(!letter)
  const [paying, setPaying] = useState(false)
  const price = all ? early.all : early.one
  const what = all ? 'all' : 'one'
  useEffect(() => { track('early_pay_opened', { arm: early.arm, pick: letter ? 'letter' : 'all', first: all ? 'all' : 'one', yen: String(price) }) }, [])
  const k = ownerKey(post.id) ?? ''
  const close = () => { if (!paying) { track('early_pay_closed', { pick: what }); onClose() } }
  return (
    <Sheet title="いますぐ読む" onClose={close}>
      {letter && (
        <div className="early-opts" role="radiogroup" aria-label="読む年賀状">
          <button type="button" role="radio" aria-checked={!all} className={all ? '' : 'on'} disabled={paying} onClick={() => { setAll(false); track('early_option', { pick: 'one' }) }}>
            <span><b>この1通だけ</b><small>{letter.from}さんの年賀状{letter.len ? `（${letter.len}文字${letter.hasImage ? '・絵入り' : ''}）` : ''}</small></span>
            <i>{yen(early.one)}</i>
          </button>
          <button type="button" role="radio" aria-checked={all} className={all ? 'on' : ''} disabled={paying} onClick={() => { setAll(true); track('early_option', { pick: 'all' }) }}>
            <span>
              <b>{locked.length}通ぜんぶ</b>
              <small>{locked.length > 1 ? `1通 約${yen(Math.round(early.all / locked.length))}・` : ''}元旦までに届く年賀状も、すぐ読めます</small>
            </span>
            <i>{yen(early.all)}</i>
          </button>
        </div>
      )}
      {!letter && (
        <p className="gc-note">届いている{locked.length}通と、元旦までに届く年賀状を、ぜんぶすぐに読めます。</p>
      )}
      <p className="charm-cost"><b>{yen(price)}<small>（税込）</small></b><span>1回かぎり・自動更新なし・登録不要</span></p>
      <PassPay
        key={what + price} item="early" earlyArm={early.arm} postId={post.id} clientId={post.payClient!} live={!!post.payLive} yen={price}
        order={{ k, quotedYen: String(price), letter: all ? 'all' : String(letter!.id) }} onBusy={setPaying} label={`${yen(price)}を支払って読む`}
        out={k ? externalUrl(`${ownerUrl(post.id, k)}&early=${all ? 'all' : letter!.id}`) : undefined}
        onPaid={() => onPaid(all ? 'all' : letter!.id)}
      />
      <p className="kinen-fine">1月1日0時（日本時間）からは無料で読めます。</p>
      <p className="kinen-fine">開けた年賀状は、書いた人の画面に「開封済み」と表示され、書き直せなくなります。デジタルの商品のため、お支払い後の返金はできません。</p>
    </Sheet>
  )
}
