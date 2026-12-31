import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, api, inAppBrowser, track, writerKey } from '../lib/client'
import { mountCard, mountPayPal, payWithWallet, preparePay, type CardForm, type PayInfo, type PayReady, type PayResult } from '../lib/pay'

type Method = 'applepay' | 'googlepay' | 'card' | 'paypal'

/** The analytics tracker's id of this browser (Recount's rc_vid), sent with a payment so that it joins this visit. */
export function visitorId() {
  try {
    const v = (window.plausible as { visitorId?: unknown } | undefined)?.visitorId ?? window.localStorage.getItem('rc_vid')
    return typeof v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v) ? v : undefined
  } catch {
    return undefined
  }
}

const SAID: Partial<Record<PayResult, string>> = {
  declined: 'お支払いができませんでした。別のカードやお支払い方法をお試しください。',
  failed: 'お支払いを確認できませんでした。もう一度お試しください。二重に請求されることはありません。',
  invalid: 'カード情報をもう一度ご確認ください。',
}

/** A ref for an offer's card: the ways to pay start loading as the card comes near the screen, before the sheet is opened. */
export function usePrepay(clientId: string | undefined, live: boolean) {
  return useCallback((el: HTMLElement | null) => {
    if (!el || !clientId) return
    const io = new IntersectionObserver((seen) => {
      if (!seen.some((e) => e.isIntersecting)) return
      io.disconnect()
      preparePay(clientId, live).catch(() => {})
    }, { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [clientId, live])
}

/**
 * The ways to pay for 記念切手セット. On a phone whose wallet is ready (Apple Pay on an iPhone, Google Pay on Android)
 * the wallet's button comes first, then PayPal in white and the card form behind a link. Elsewhere the card form is
 * open on top, then PayPal, then the wallet's button if the browser has one.
 * `onPaid` runs once the server has given the set; `onBusy` follows a payment in progress, so the sheet stays open.
 * It also sells お守り (`item` 'omamori', `order` names the charm) and 歌の贈りもの (`item` 'song'): the order then goes to /song/order with `order` (the style and name), the
 * events are named song_…, and `label` is the card button's text.
 * `out`: this sale's page for the phone's own browser. In LINE's browser on Android no wallet can open (76 of the 78 Android
 * visitors who opened a pay sheet in three days were there, none tried to pay), so a button leads there, where Google Pay works.
 * `as`: the writer and the tracker's visitor that page was opened for, in place of this browser's own.
 */
export function PassPay({ postId, clientId, live, yen, stamp, onPaid, onBusy, item = 'pass', earlyArm, order, label, out, as, props }: {
  postId: string; clientId: string; live: boolean; yen: number; stamp?: string; onPaid: (code?: string) => void; onBusy: (busy: boolean) => void
  item?: 'pass' | 'song' | 'omamori' | 'special' | 'gacha' | 'early' | 'osong'; order?: Record<string, string>; label?: string
  /** Sent with every event of this sale (the owner's songs: scope, arm, yen). */
  props?: Record<string, string | number>
  earlyArm?: 'control' | 'low'; out?: string; as?: { w: string; v?: string }
}) {
  const metrics: Record<string, string | number> = props ?? (earlyArm ? { arm: earlyArm, yen, scope: order?.letter === 'all' ? 'all' : 'one' } : {})
  const [ready, setReady] = useState<PayReady | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'none'>('loading')
  const [cardOpen, setCardOpen] = useState(false)
  const [valid, setValid] = useState(false)
  const [busy, setBusy] = useState<Method | null>(null)
  const [said, setSaid] = useState('')
  // Back from PayPal without paying: the ways that need no PayPal account are pointed out.
  const [noAccount, setNoAccount] = useState(false)
  const [tries, setTries] = useState(0)
  const boxes = { number: useRef<HTMLDivElement>(null), expiry: useRef<HTMLDivElement>(null), cvv: useRef<HTMLDivElement>(null) }
  const paypalBox = useRef<HTMLDivElement>(null)
  const googleBox = useRef<HTMLDivElement>(null)
  const form = useRef<CardForm | null>(null)
  // A ref, not state: a second tap before the next render would open a second sheet.
  const inFlight = useRef(false)
  const paid = useRef(onPaid)
  paid.current = onPaid
  const busyOut = useRef(onBusy)
  busyOut.current = onBusy
  const wallet = ready?.wallet ?? null
  const lead = !!wallet?.lead

  const who = useRef(as)
  who.current = as
  // The way out to the phone's browser: LINE on Android, once it is known that no wallet opens here.
  const [outside, setOutside] = useState(false)
  useEffect(() => {
    if (!out || state !== 'ready' || wallet) return
    if (!/Android/i.test(navigator.userAgent) || inAppBrowser() !== 'line') return
    setOutside(true)
    track(`${item}_out_shown`)
  }, [out, state, wallet])
  // The latest choices, read when the order is made.
  const extra = useRef(order)
  extra.current = order
  const create = (kind: Method) => async () => {
    const r = await api<{ order?: string; pass?: boolean }>(`/p/${postId}/${item}/order`, { body: { ...extra.current, w: who.current?.w ?? writerKey(), kind } })
    return r.pass ? 'pass' : (r.order ?? '')
  }
  // The 復元コード that comes with the set, for onPaid.
  const code = useRef<string | undefined>(undefined)
  // The tracker's visitor id goes with the call, so the payment is counted under this visit (the cookie alone did not arrive once).
  const finish = async (order: string) => {
    const r = await api<{ status: string; code?: string }>(`/p/${postId}/${item}/finish`, { body: { ...extra.current, w: who.current?.w ?? writerKey(), order, v: who.current?.v ?? visitorId() } })
    if (r.code) code.current = r.code
    return r.status === 'paid'
  }

  function start(method: Method) {
    inFlight.current = true
    setBusy(method)
    busyOut.current(true)
    setSaid('')
    setNoAccount(false)
    track(`${item}_checkout_opened`, { ...metrics, mode: 'paypal', method })
  }
  function done(method: Method, result: PayResult, info: PayInfo) {
    inFlight.current = false
    setBusy(null)
    busyOut.current(false)
    if (result === 'paid') {
      track(`${item}_paid`, { ...metrics, mode: 'paypal', method, ...(stamp ? { stamp } : {}), ...(extra.current?.style ? { style: extra.current.style } : {}), ...(extra.current?.charm ? { charm: extra.current.charm } : {}) })
      paid.current(code.current)
      return
    }
    if (result === 'cancelled') {
      track(`${item}_cancelled`, { ...metrics, method })
      if (method === 'paypal' && (ready?.wallet || ready?.card)) {
        setNoAccount(true)
        if (ready.card) setCardOpen(true)
      }
      return
    }
    track(`${item}_failed`, { ...metrics,
      method, code: result, stage: info.stage ?? '', reason: info.reason ?? '',
      ...(info.error ? { error: info.error } : {}), ...(info.debug ? { debug: info.debug } : {}), ...(info.network ? { network: info.network } : {}),
    })
    const toCard = (method === 'applepay' || method === 'googlepay') && !!ready?.card && info.reason !== 'pay_limit'
    setSaid(info.reason === 'price_changed' ? '価格が変わりました。ページを再読み込みしてご確認ください。' : info.reason === 'pay_limit' ? 'お支払いの回数が多すぎます。また明日お試しください。' : (toCard && result === 'declined' ? `${method === 'applepay' ? 'Apple Pay' : 'Google Pay'}ではお支払いができませんでした。カード番号を入力してお支払いいただけます。` : (SAID[result] ?? SAID.failed!)))
    // A wallet that didn't go through: the card form is the other way, so it is opened and brought into view.
    if (method !== 'card' && ready?.card) setCardOpen(true)
    if (toCard) setTimeout(() => boxes.number.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 100)
  }

  useEffect(() => {
    let off = false
    setState('loading')
    preparePay(clientId, live).then(
      (r) => {
        if (off) return
        const { wallet: w, card } = r
        setReady(r)
        // Where no wallet leads, the card form is open from the start.
        setCardOpen(card && !w?.lead)
        setState('ready')
        track(`${item}_methods`, { ...metrics, wallet: w?.kind ?? 'none', lead: w?.lead ? 1 : 0, form: card ? 1 : 0 })
      },
      (err) => {
        console.warn('[pay] unavailable', err)
        if (off) return
        setState('none')
        track(`${item}_failed`, { ...metrics, method: 'none', code: 'sdk' })
      },
    )
    return () => { off = true }
  }, [clientId, live, tries])

  useEffect(() => {
    if (!ready || !paypalBox.current) return
    const close = mountPayPal(ready.sdk, paypalBox.current, lead, create('paypal'), finish, { start: () => start('paypal'), done: (r, info) => done('paypal', r, info) })
    return () => close?.()
  }, [ready])

  useEffect(() => {
    const { number, expiry, cvv } = boxes
    if (!ready || !cardOpen || !number.current || !expiry.current || !cvv.current) return
    const f = mountCard(ready.sdk, { number: number.current, expiry: expiry.current, cvv: cvv.current }, create('card'), finish, setValid)
    form.current = f
    return () => { form.current = null; f.close() }
  }, [ready, cardOpen])

  async function payCard() {
    if (!form.current || inFlight.current) return
    start('card')
    const info: PayInfo = {}
    done('card', await form.current.pay(info), info)
  }
  const tapWallet = useRef(() => {})
  tapWallet.current = () => {
    if (!wallet || inFlight.current) return
    const kind = wallet.kind
    start(kind)
    const info: PayInfo = {}
    // No await before this: the sheet must open inside the tap.
    payWithWallet(wallet, yen, 'あけおめポスト', create(kind), finish, info).then(
      (r) => done(kind, r, info),
      (err) => { info.reason = err instanceof ApiError ? err.code : String(err?.statusCode ?? err?.name ?? 'error').slice(0, 40); done(kind, 'failed', info) },
    )
  }

  // Google's own button (its brand rules), drawn by its library into our box.
  useEffect(() => {
    const box = googleBox.current
    if (wallet?.kind !== 'googlepay' || !box) return
    box.replaceChildren(wallet.client.createButton({
      onClick: () => tapWallet.current(),
      buttonType: 'buy', buttonColor: 'black', buttonSizeMode: 'fill', buttonRadius: 999, buttonLocale: 'ja',
      allowedPaymentMethods: wallet.config.allowedPaymentMethods,
    }))
    return () => box.replaceChildren()
  }, [wallet])

  if (state === 'none') {
    return (
      <div className="pay">
        <p className="pay-said" role="alert">お支払いを読み込めませんでした。通信環境か、広告ブロックの設定をご確認ください。</p>
        <button type="button" className="btn btn-ghost" onClick={() => setTries((n) => n + 1)}>もう一度読み込む</button>
      </div>
    )
  }
  const walletButton = wallet && (
    wallet.kind === 'applepay'
      ? <button key="wallet" type="button" className="pay-apple" lang="ja" aria-label="Apple Payで支払う" disabled={!!busy} onClick={() => tapWallet.current()} />
      : <div key="wallet" className="pay-google" ref={googleBox} data-off={busy ? '' : undefined} />
  )
  const card = ready?.card && (
    cardOpen ? (
      <div key="card" className="pay-card">
        <div className="pay-f" ref={boxes.number} aria-label="カード番号" />
        <div className="pay-row">
          <div className="pay-f" ref={boxes.expiry} aria-label="有効期限" />
          <div className="pay-f" ref={boxes.cvv} aria-label="セキュリティコード" />
        </div>
        <button type="button" className="btn btn-red" disabled={!!busy || !valid} onClick={payCard}>
          {busy === 'card' ? 'お支払い中…' : (label ?? `¥${yen}を支払って投函する`)}
        </button>
      </div>
    ) : (
      <button key="card" type="button" className="pay-link" disabled={!!busy} onClick={() => { setCardOpen(true); track(`${item}_card_opened`) }}>
        クレジットカード・デビットカードで支払う
      </button>
    )
  )
  const paypal = <div key="paypal" className="pay-paypal" ref={paypalBox} data-off={busy && busy !== 'paypal' ? '' : undefined} />
  const others = [wallet && (wallet.kind === 'applepay' ? 'Apple Pay' : 'Google Pay'), ready?.card && 'カード'].filter(Boolean).join('か')
  const note = <p key="note" className="pay-note" role="status">{noAccount && `PayPalのアカウントがなくても、${others}で払えます。`}</p>
  return (
    <div className="pay" aria-busy={state === 'loading' || !!busy}>
      {state === 'loading' && <p className="hint">お支払い方法を読み込み中…</p>}
      {outside && out && (
        <>
          <a className="btn pay-out" href={out} onClick={() => track(`${item}_out_tapped`)}>Google Payで支払う</a>
          <p className="pay-out-note">Chromeなどのブラウザが開きます。カード番号の入力はいりません。</p>
          <p className="pay-or">または</p>
        </>
      )}
      {lead
        ? [walletButton, <p key="or" className="pay-or">または</p>, paypal, note, card]
        : [card, paypal, note, walletButton]}
      {(busy === 'applepay' || busy === 'googlepay') && <p className="hint">お支払い中…</p>}
      {said && <p className="pay-said" role="alert">{said}</p>}
      {state === 'ready' && <p className="pay-fine">カード情報はPayPalが安全に処理し、このサイトには保存されません。PayPalアカウントは不要です。</p>}
    </div>
  )
}
