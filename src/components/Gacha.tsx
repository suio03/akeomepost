// 新春ガチャ: the owner's capsule machine (GachaRow) and the shelf its ornaments stand on (GachaShelf), which every
// visitor sees under the post's name. See GACHA in ../lib/shared and ../server/gacha.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ApiError, api, errorText, ownerKey, savePictures, track } from '../lib/client'
import { GACHA, gachaItem, gachaNextAt } from '../lib/shared'
import { PassPay } from './PassPay'
import { Sheet } from './Share'

export type GachaMine = { free: number; paid: number; missing: number; sale: boolean }
export type GachaState = { shelf: string[]; mine: GachaMine | null }
type Got = { item: string; luck: number; dup: boolean; paid: boolean }

const art = (id: string) => `/gacha/${id}.webp`
/** Of 100 first turns, how many give each rarity (the weights over all twelve). */
const ODDS = (() => {
  const total = GACHA.items.reduce((n, x) => n + GACHA.weight[x.rare], 0)
  return (['n', 'r', 's'] as const).map((r) => ({
    rare: r, of: Math.round((GACHA.items.filter((x) => x.rare === r).length * GACHA.weight[r] * 1000) / total) / 10,
  }))
})()

export function GachaShelf({ shelf, owner }: { shelf: string[]; owner: boolean }) {
  if (!shelf.length) return null
  return (
    <div className="gc-shelf" aria-label={owner ? 'あなたの置きもの' : 'ポストの置きもの'}>
      {shelf.map((id) => <img key={id} src={art(id)} alt={gachaItem(id)?.name ?? ''} width={44} height={44} loading="lazy" />)}
    </div>
  )
}

/** `first`: the row stands on top of the owner's page (there are turns to use) and its machine moves. */
export function GachaRow({ post, state, letters, first, onChange }: {
  post: { id: string; name: string; payClient?: string; payLive?: boolean }
  state: GachaState; letters: number; first?: boolean; onChange: (s: GachaState) => void
}) {
  const mine = state.mine!
  const turns = mine.free + mine.paid
  const [view, setView] = useState<'turn' | 'book' | 'pay' | null>(null)
  const nextAt = gachaNextAt(letters)
  // Turns are sold while a bought turn can still give something new.
  const canBuy = mine.sale && !!post.payClient && mine.missing > turns
  const shown = useRef(false)
  useEffect(() => {
    if (shown.current) return
    shown.current = true
    track('gacha_shown', { turns: String(Math.min(turns, 5)), have: String(state.shelf.length), at: first ? 'top' : 'low' })
  }, [])
  // gacha_shown is sent when the page has the row, wherever it is; gacha_seen when it is on the screen.
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = row.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return
      io.disconnect()
      track('gacha_seen', { turns: String(Math.min(turns, 5)), at: first ? 'top' : 'low' })
    }, { threshold: 0.6 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div className={`gc-row${first && turns > 0 ? ' gc-row-go' : ''}`} ref={row}>
      <img className="gc-row-art" src="/gacha/machine.webp" alt="" width={84} height={126} />
      <div className="gc-row-text">
        <b>新春ガチャ</b>
        <p>
          {turns > 0
            ? mine.paid > 0
              ? <>いま <strong>{turns}回</strong> まわせます。置きものと、ことしの運勢が出ます。</>
              : <>年賀状が届いたので、無料で <strong>{turns}回</strong> まわせます。置きものと、ことしの運勢が出ます。</>
            : nextAt
              ? <>年賀状が <strong>{nextAt}通</strong> になると、無料で1回まわせます（いま{letters}通）。</>
              : mine.missing > 0 ? <>無料の回数はつかいきりました。</> : <>置きものが、ぜんぶそろいました。</>}
        </p>
        <div className="gc-row-btns">
          {turns > 0
            ? <button type="button" className="btn btn-red btn-small" onClick={() => setView('turn')}>{mine.paid > 0 ? 'ガチャをまわす' : '無料でまわす'}</button>
            : canBuy && <button type="button" className="btn btn-red btn-small" onClick={() => { track('gacha_pay_opened', { from: 'row' }); setView('pay') }}>回数をふやす</button>}
          <button type="button" className="gc-link" onClick={() => { track('gacha_book_opened', { have: String(state.shelf.length) }); setView('book') }}>
            図鑑（{state.shelf.length}/{GACHA.items.length}）
          </button>
        </div>
      </div>
      {view === 'turn' && (
        <Turn post={post} state={state} onChange={onChange} canBuy={canBuy} onClose={() => setView(null)} onBuy={() => { track('gacha_pay_opened', { from: 'turn' }); setView('pay') }} />
      )}
      {view === 'book' && (
        <Sheet title="置きもの図鑑" onClose={() => setView(null)}>
          <Book shelf={state.shelf} />
          {canBuy && <button type="button" className="btn btn-red gc-wide" onClick={() => { track('gacha_pay_opened', { from: 'book' }); setView('pay') }}>回数をふやす</button>}
        </Sheet>
      )}
      {view === 'pay' && (
        <Buy post={post} missing={mine.missing - turns} onClose={() => setView(null)} onPaid={(n) => {
          onChange({ ...state, mine: { ...mine, paid: mine.paid + n } })
          setView('turn')
        }} />
      )}
    </div>
  )
}

function Book({ shelf }: { shelf: string[] }) {
  const have = new Set(shelf)
  return (
    <>
      <p className="gc-note">出た置きものは、ポストの名前の下に並びます。ポストを開いた友だちにも見えます。</p>
      <div className="gc-book">
        {GACHA.items.map((x) => (
          <div key={x.id} className={`gc-cell${have.has(x.id) ? '' : ' no'}`} data-rare={x.rare}>
            <img src={art(x.id)} alt="" width={72} height={72} loading="lazy" />
            <b>{have.has(x.id) ? x.name : '？？？'}</b>
            <i>{GACHA.rare[x.rare]}</i>
          </div>
        ))}
      </div>
      <Odds />
    </>
  )
}

function Odds() {
  return (
    <p className="gc-odds">
      出る割合（1回め）：{ODDS.map((o) => `${GACHA.rare[o.rare]} ${o.of}%`).join('・')}。
      まだ持っていない置きものの中から出ます（重み ふつう{GACHA.weight.n}：レア{GACHA.weight.r}：激レア{GACHA.weight.s}）。
      {GACHA.items.length}種類がそろうまで、同じものは出ません。そろえても特典はありません。
    </p>
  )
}

/** The machine over the page: turn it, tap the capsule, see the ornament and the fortune. */
function Turn({ post, state, onChange, canBuy, onClose, onBuy }: {
  post: { id: string; name: string }; state: GachaState; onChange: (s: GachaState) => void; canBuy: boolean; onClose: () => void; onBuy: () => void
}) {
  const mine = state.mine!
  const turns = mine.free + mine.paid
  // ready → turning (the handle goes round, the server is asked) → capsule (it lies there, to be tapped) → open
  const [step, setStep] = useState<'ready' | 'turning' | 'capsule' | 'open'>('ready')
  const [got, setGot] = useState<Got | null>(null)
  const [error, setError] = useState('')
  const [hold, setHold] = useState('')
  const next = useRef<GachaState | null>(null)
  const item = got ? gachaItem(got.item) : null
  const luck = got ? GACHA.lucks[got.luck] : null

  async function turn() {
    if (step === 'turning') return
    setError(''); setGot(null); setHold(''); setStep('turning')
    try {
      const [r] = await Promise.all([
        api<{ got: Got; shelf: string[]; mine: GachaMine }>(`/p/${post.id}/gacha/pull`, { body: { k: ownerKey(post.id) ?? '' } }),
        new Promise((ok) => window.setTimeout(ok, 1500)),
      ])
      next.current = { shelf: r.shelf, mine: r.mine }
      setGot(r.got)
      setStep('capsule')
      track('gacha_pulled', { paid: r.got.paid ? 1 : 0, rare: gachaItem(r.got.item)?.rare ?? '', luck: GACHA.lucks[r.got.luck].name, dup: r.got.dup ? 1 : 0, have: String(r.shelf.length) })
    } catch (e) {
      setStep('ready')
      setError(e instanceof ApiError && e.code === 'no_turns' ? 'まわせる回数がありません。' : errorText(e))
    }
  }
  function open() {
    setStep('open')
    if (next.current) onChange(next.current)
    track('gacha_capsule_opened', { rare: item?.rare ?? '' })
  }
  async function save() {
    if (!item || !luck) return
    track('gacha_picture', { rare: item.rare, luck: luck.name })
    const blob = await picture(post.name, item, luck)
    if (!(await savePictures([blob], `akeomepost-gacha-${item.id}`))) setHold(URL.createObjectURL(blob))
  }
  return createPortal(
    <div className="gc-over" role="dialog" aria-modal="true" aria-label="新春ガチャ">
      <button type="button" className="gc-x" onClick={onClose} aria-label="閉じる" disabled={step === 'turning'}>×</button>
      {step !== 'open' ? (
        <div className="gc-stage">
          <p className="gc-left">のこり <b>{next.current && step === 'capsule' ? next.current.mine!.free + next.current.mine!.paid : turns}回</b></p>
          <div className={`gc-machine${step === 'turning' ? ' on' : ''}`}>
            <img src="/gacha/machine.webp" alt="ガチャ" width={260} height={390} />
            {step === 'capsule' && got && (
              <button type="button" className="gc-capsule" onClick={open} aria-label="カプセルをあける">
                <img src={item?.rare === 's' ? '/gacha/capsule-gold.webp' : '/gacha/capsule-closed.webp'} alt="" width={120} height={120} />
              </button>
            )}
          </div>
          {step === 'capsule'
            ? <p className="gc-say">カプセルが出ました。<b>タップしてあけよう</b></p>
            : turns > 0
              ? <button type="button" className="btn btn-red gc-go" disabled={step === 'turning'} onClick={turn}>{step === 'turning' ? 'ガラガラ…' : 'ハンドルをまわす'}</button>
              : <>
                  <p className="gc-say">まわせる回数がありません。</p>
                  {canBuy && <button type="button" className="btn btn-red gc-go" onClick={onBuy}>回数をふやす</button>}
                </>}
          {error && <p className="gc-err" role="alert">{error}</p>}
        </div>
      ) : item && luck && got && (
        <div className="gc-stage gc-got" data-rare={item.rare}>
          <i className="gc-rare">{GACHA.rare[item.rare]}</i>
          <div className="gc-prize"><img src={art(item.id)} alt="" width={200} height={200} /></div>
          <h3>{item.name}</h3>
          <p className="gc-new">{got.dup ? 'もう持っている置きものでした。' : 'ポストの名前の下に飾りました。'}</p>
          <div className="gc-luck">
            <small>ことしの運勢</small>
            <b>{luck.name}</b>
            <p>{luck.says}</p>
          </div>
          {hold
            ? <><img className="gc-hold" src={hold} alt="おみくじの画像" /><p className="gc-say">画像を長押しして保存できます。</p></>
            : <button type="button" className="btn btn-gold gc-go" onClick={save}>画像を保存・送る</button>}
          {turns > 0
            ? <button type="button" className="btn btn-red gc-go" onClick={() => { setStep('ready'); void turn() }}>もう1回まわす（のこり{turns}回）</button>
            : canBuy
              ? <button type="button" className="btn btn-red gc-go" onClick={onBuy}>回数をふやす</button>
              : null}
          <button type="button" className="gc-link" onClick={onClose}>とじる</button>
        </div>
      )}
    </div>,
    document.body,
  )
}

function Buy({ post, missing, onClose, onPaid }: {
  post: { id: string; payClient?: string; payLive?: boolean }; missing: number; onClose: () => void; onPaid: (n: number) => void
}) {
  const [pack, setPack] = useState<number>(GACHA.packs[0].n)
  const [paying, setPaying] = useState(false)
  const p = GACHA.packs.find((x) => x.n === pack)!
  return createPortal(
    <div className="gc-pay">
      <Sheet title="ガチャの回数をふやす" onClose={() => { if (!paying) { track('gacha_pay_closed', { pack: String(pack) }); onClose() } }}>
        <div className="gc-packs" role="radiogroup" aria-label="回数">
          {GACHA.packs.map((x) => (
            <button key={x.n} type="button" role="radio" aria-checked={x.n === pack} className={x.n === pack ? 'on' : ''} disabled={paying}
              onClick={() => { setPack(x.n); track('gacha_pack', { pack: String(x.n) }) }}>
              <b>{x.n}回</b>
              <span>¥{x.yen.toLocaleString()}</span>
              <small>1回 約¥{Math.round(x.yen / x.n)}</small>
            </button>
          ))}
        </div>
        <p className="gc-note">まだ持っていない置きものは、あと{missing}種類。{pack >= missing ? 'この回数でぜんぶそろいます。' : `${pack}回で、あたらしい置きものが${pack}つ出ます。`}</p>
        <p className="charm-cost"><b>¥{p.yen.toLocaleString()}<small>（税込）</small></b><span>1回かぎり・自動更新なし・登録不要</span></p>
        <PassPay
          key={pack} item="gacha" postId={post.id} clientId={post.payClient!} live={!!post.payLive} yen={p.yen}
          order={{ k: ownerKey(post.id) ?? '', pack: String(pack) }} onBusy={setPaying} label={`¥${p.yen.toLocaleString()}を支払う`}
          onPaid={() => onPaid(pack)}
        />
        <Odds />
        <p className="kinen-fine">オリジナルのデジタルの飾りです。まわした回数の返金はできません。まわしていない回数は、メールでのご連絡で返金します。</p>
      </Sheet>
    </div>,
    document.body,
  )
}

const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const i = new Image()
  i.onload = () => ok(i)
  i.onerror = no
  i.src = src
})

/** The fortune as a picture to save or send: 1080 × 1350. */
async function picture(post: string, item: { id: string; name: string; rare: 'n' | 'r' | 's' }, luck: { name: string; says: string }): Promise<Blob> {
  const W = 1080, H = 1350
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!
  await document.fonts?.ready
  const font = getComputedStyle(document.body).fontFamily
  g.fillStyle = '#b3261e'; g.fillRect(0, 0, W, H)
  g.fillStyle = '#fff8e8'
  g.beginPath(); g.roundRect(50, 50, W - 100, H - 100, 36); g.fill()
  g.strokeStyle = '#c9a24a'; g.lineWidth = 6
  g.beginPath(); g.roundRect(74, 74, W - 148, H - 148, 24); g.stroke()
  g.textAlign = 'center'
  g.fillStyle = '#b3261e'; g.font = `700 44px ${font}`
  g.fillText('新春ガチャ おみくじ', W / 2, 170)
  g.fillStyle = '#2b2118'; g.font = `900 240px ${font}`
  g.fillText(luck.name, W / 2, 440)
  g.font = `500 40px ${font}`; g.fillStyle = '#4a3b2c'
  // The saying, a sentence a line; a sentence too long for one line breaks at its 、.
  const lines = luck.says.split(/(?<=。)/).flatMap((s) => (s.length <= 17 ? [s] : s.split(/(?<=、)/)))
  lines.forEach((s, i) => g.fillText(s, W / 2, 540 + i * 60))
  try {
    const img = await load(`/gacha/${item.id}.webp`)
    g.drawImage(img, W / 2 - 190, 720, 380, 380)
  } catch { /* the picture goes without the ornament */ }
  g.fillStyle = item.rare === 's' ? '#a8761a' : '#2b2118'; g.font = `800 52px ${font}`
  g.fillText(`${item.name}（${GACHA.rare[item.rare]}）`, W / 2, 1165)
  g.fillStyle = '#7a6a58'; g.font = `500 32px ${font}`
  g.fillText(`${post}　akeomepost.com`, W / 2, 1235)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/png'))
}
