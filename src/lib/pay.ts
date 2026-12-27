// Paying for 記念切手セット on our own page, through PayPal's JS SDK: Apple Pay or Google Pay, a card form (PayPal's Card Fields:
// three inputs it hosts inside iframes, so card numbers never touch our page or server) and PayPal's own button.
// Buyers need no PayPal account for the first two. The server makes the order and captures it (src/server/paypal.ts).

/* eslint-disable @typescript-eslint/no-explicit-any */
export type PaySdk = any

/** paid: the server has given the set. cancelled: the buyer closed the wallet sheet. invalid: the card form is incomplete. */
export type PayResult = 'paid' | 'cancelled' | 'declined' | 'failed' | 'invalid'
/** Makes our order and PayPal's; returns PayPal's order id, or 'pass' when this browser already has the set. */
export type Create = () => Promise<string>
/** Captures on the server and says whether the set is paid for. */
export type Finish = (order: string) => Promise<boolean>

function loadScript(src: string, attrs: Record<string, string> = {}) {
  return new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.async = true
    for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v)
    s.onload = () => resolve()
    s.onerror = () => { s.remove(); reject(new Error(`Failed to load ${src}`)) }
    document.head.appendChild(s)
  })
}

let loading: Promise<PaySdk> | undefined

/**
 * PayPal's SDK, loaded once; throws where it can't be (a blocker, no connection). Raced against a clock: a script
 * that neither loads nor fails would leave the buyer waiting for good. A failed load can be tried again.
 */
export function loadPay(clientId: string): Promise<PaySdk> {
  loading ??= (async () => {
    const q = new URLSearchParams({ 'client-id': clientId, components: 'buttons,card-fields,applepay,googlepay', currency: 'JPY', intent: 'capture', locale: 'ja_JP' })
    await Promise.race([
      // Its own namespace, so nothing else that loads PayPal's SDK clashes with it.
      loadScript(`https://www.paypal.com/sdk/js?${q}`, { 'data-namespace': 'paypalPass' }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('PayPal SDK timed out')), 10_000)),
    ])
    const sdk = (window as any).paypalPass
    if (!sdk) throw new Error('PayPal SDK missing')
    return sdk
  })()
  loading.catch(() => { loading = undefined })
  return loading
}

/** PayPal's issue code from an SDK error (`details[0].issue`, also inside a JSON message), else its name. */
export function issueOf(err: any): string {
  let issue = err?.details?.[0]?.issue ?? err?.issue
  if (!issue && typeof err?.message === 'string') issue = err.message.match(/"issue"\s*:\s*"([A-Z_]+)"/)?.[1]
  return String(issue ?? err?.name ?? 'error').slice(0, 40)
}

/**
 * What PayPal said about a wallet payment it didn't confirm: its error name and message, and the debug id its support
 * asks for. A message can quote what was sent (the billing address, the token), so it is cut before any quoted value,
 * and digits and non-ASCII text are dropped.
 */
function noteError(info: PayInfo, err: any) {
  info.reason = issueOf(err)
  const said = String(err?.message ?? '').split(/got invalid value|[{\[]/i)[0].replace(/[^\x20-\x7e]+/g, '').replace(/\d+/g, '#').trim()
  info.error = [err?.errorName, said].filter(Boolean).join(': ').slice(0, 120)
  if (err?.paypalDebugId) info.debug = String(err.paypalDebugId).slice(0, 40)
}

/**
 * The server's word on an order that exists. If it can't be reached the money may have moved, so it is asked a few
 * times before giving up; asking again later is safe, and so is paying again (a browser that has the set is not charged).
 */
async function settle(finish: Finish, order: string): Promise<PayResult> {
  for (let i = 0; ; i++) {
    try {
      return (await finish(order)) ? 'paid' : 'declined'
    } catch (err) {
      if (i >= 3) return 'failed'
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)))
    }
  }
}

/** Where a payment stopped, for the _failed events. `network`: the card's brand in Apple Pay (Visa, JCB…). */
export type PayInfo = { stage?: 'sheet' | 'fields' | 'order' | 'confirm' | 'capture'; reason?: string; error?: string; debug?: string; network?: string }

export type WalletKind = 'applepay' | 'googlepay'
/**
 * The wallet this browser can pay with. `lead`: on a phone the wallet's button comes first, since that is how people
 * pay there; on a computer it comes last, under the card form.
 */
export type Wallet = { kind: WalletKind; sdk: any; config: any; client?: any; lead: boolean }

/**
 * Apple Pay wherever the browser has it (an iPhone, an iPad, Safari on a Mac); else Google Pay on Android and in
 * Chrome and its kin on a computer. Not in an app's own browser on Android ("; wv)"): the sheet usually can't open
 * there. Null where neither is ready, or the PayPal account may not take it on this domain; undefined when asking failed.
 */
export async function walletFor(sdk: PaySdk, live: boolean): Promise<Wallet | null | undefined> {
  try {
    const ua = navigator.userAgent
    const w = window as any
    if (w.ApplePaySession?.canMakePayments?.()) {
      if (!sdk.Applepay) return null
      const ap = sdk.Applepay()
      const config = await ap.config()
      return config?.isEligible ? { kind: 'applepay', sdk: ap, config, lead: /iPhone/i.test(ua) } : null
    }
    if (/iPhone|iPad|iPod/.test(ua) || /; wv\)/.test(ua) || !(/Android/i.test(ua) || /Chrome\//.test(ua)) || !sdk.Googlepay) return null
    await loadScript('https://pay.google.com/gp/p/js/pay.js')
    const gp = sdk.Googlepay()
    const config = await gp.config()
    if (!config?.isEligible) return null
    const client = new w.google.payments.api.PaymentsClient({ environment: live ? 'PRODUCTION' : 'TEST' })
    const { result } = await client.isReadyToPay({
      apiVersion: config.apiVersion,
      apiVersionMinor: config.apiVersionMinor,
      allowedPaymentMethods: config.allowedPaymentMethods,
      existingPaymentMethodRequired: true,
    })
    return result ? { kind: 'googlepay', sdk: gp, config, client, lead: /Android.+Mobile/i.test(ua) } : null
  } catch (err) {
    console.warn('[pay] wallet unavailable', err)
    return undefined
  }
}

/** Opens the wallet's sheet for `yen`. Call straight from the tap: both wallets need its user gesture. */
export function payWithWallet(w: Wallet, yen: number, label: string, create: Create, finish: Finish, info: PayInfo): Promise<PayResult> {
  return w.kind === 'applepay' ? payWithApple(w, yen, label, create, finish, info) : payWithGoogle(w, yen, create, finish, info)
}

async function payWithGoogle(w: Wallet, yen: number, create: Create, finish: Finish, info: PayInfo): Promise<PayResult> {
  const c = w.config
  info.stage = 'sheet'
  let data: any
  try {
    data = await w.client.loadPaymentData({
      apiVersion: c.apiVersion,
      apiVersionMinor: c.apiVersionMinor,
      allowedPaymentMethods: c.allowedPaymentMethods,
      merchantInfo: c.merchantInfo,
      transactionInfo: { countryCode: c.countryCode, currencyCode: 'JPY', totalPriceStatus: 'FINAL', totalPrice: String(yen), totalPriceLabel: '合計' },
    })
  } catch (err: any) {
    if (err?.statusCode === 'CANCELED') return 'cancelled'
    info.reason = String(err?.statusCode ?? err?.name ?? 'error').slice(0, 40)
    return 'failed'
  }
  info.stage = 'order'
  const order = await create().catch(() => null)
  if (order === 'pass') return 'paid'
  if (!order) return 'failed'
  info.stage = 'confirm'
  try {
    const { status } = await w.sdk.confirmOrder({ orderId: order, paymentMethodData: data.paymentMethodData })
    // The bank's 3-D Secure window; returns when it closes, passed or not: the capture tells which.
    if (status === 'PAYER_ACTION_REQUIRED') await w.sdk.initiatePayerAction({ orderId: order })
    else if (status !== 'APPROVED') {
      info.reason = String(status).slice(0, 40)
      return 'declined'
    } else info.stage = 'capture'
  } catch (err) {
    // A decline, or a lost response on an order PayPal did approve: the server asks PayPal which.
    console.warn('[pay] google pay confirm failed', err)
    noteError(info, err)
  }
  return settle(finish, order)
}

/** Made synchronously in the tap: Safari refuses a session started after an await. */
function payWithApple(ap: Wallet, yen: number, label: string, create: Create, finish: Finish, info: PayInfo): Promise<PayResult> {
  info.stage = 'sheet'
  const S = (window as any).ApplePaySession
  const c = ap.config
  const session = new S(4, {
    countryCode: c.countryCode,
    currencyCode: 'JPY',
    merchantCapabilities: c.merchantCapabilities,
    supportedNetworks: c.supportedNetworks,
    // PayPal's confirmOrder refuses a payment without a billing contact, and Apple gives one only when asked.
    requiredBillingContactFields: ['postalAddress'],
    total: { label, amount: String(yen), type: 'final' },
  })
  return new Promise<PayResult>((resolve) => {
    // Set before abort(): Safari fires oncancel for an aborted sheet too, which would read as the buyer's cancel.
    let aborted = false
    session.onvalidatemerchant = (e: any) => {
      ap.sdk
        .validateMerchant({ validationUrl: e.validationURL })
        .then((r: any) => session.completeMerchantValidation(r.merchantSession))
        .catch((err: unknown) => {
          console.warn('[pay] apple pay merchant validation failed', err)
          aborted = true
          info.reason = 'MERCHANT_VALIDATION'
          try { session.abort() } catch { /* already gone */ }
          resolve('failed')
        })
    }
    // Past authorization the outcome is the server's: Safari cancels a sheet that waits ~30 s, but the capture may
    // still go through, so a cancel then must not read as "nothing happened".
    let authorized = false
    session.onpaymentauthorized = async (e: any) => {
      authorized = true
      info.stage = 'order'
      info.network = String(e.payment.token?.paymentMethod?.network ?? '').slice(0, 20)
      let result: PayResult = 'failed'
      const order = await create().catch(() => null)
      if (order === 'pass') result = 'paid'
      else if (order) {
        info.stage = 'confirm'
        try {
          await ap.sdk.confirmOrder({ orderId: order, token: e.payment.token, billingContact: e.payment.billingContact })
          info.stage = 'capture'
        } catch (err) {
          // A decline, or a lost response on an order PayPal did approve: the server asks PayPal which.
          console.warn('[pay] apple pay confirm failed', err)
          noteError(info, err)
        }
        result = await settle(finish, order)
      }
      try { session.completePayment(result === 'paid' ? S.STATUS_SUCCESS : S.STATUS_FAILURE) } catch { /* the sheet timed out */ }
      resolve(result)
    }
    session.oncancel = () => { if (!authorized && !aborted) resolve('cancelled') }
    session.begin()
  })
}

/** What the pay sheet needs before it can draw its buttons. */
export type PayReady = { sdk: PaySdk; wallet: Wallet | null; card: boolean }
let preparing: Promise<PayReady> | undefined

/**
 * Loads the SDK and finds the ways to pay, once per page. An offer calls it as it comes into view, so the buttons are
 * there when the sheet opens. A failed load, or a wallet that couldn't be asked about, is not kept: the sheet asks again.
 */
export function preparePay(clientId: string, live: boolean): Promise<PayReady> {
  if (preparing) return preparing
  const drop = () => { if (preparing === p) preparing = undefined }
  const p: Promise<PayReady> = (async () => {
    const sdk = await loadPay(clientId)
    const wallet = await walletFor(sdk, live)
    if (wallet === undefined) drop()
    return { sdk, wallet: wallet ?? null, card: cardEligible(sdk) }
  })()
  preparing = p
  p.catch(drop)
  return p
}

export type CardForm = { pay: (info: PayInfo) => Promise<PayResult>; close: () => void }

/** Inside PayPal's iframes: only these properties reach the input. 16px so iOS doesn't zoom on focus. */
const CARD_STYLE = {
  input: { 'font-size': '16px', 'font-family': 'system-ui, sans-serif', color: '#1f2433', padding: '0 12px', height: '46px', border: 'none', outline: 'none', 'box-shadow': 'none', background: '#fff' },
  '.invalid': { color: '#c0263a', border: 'none', 'box-shadow': 'none' },
  ':focus': { color: '#1f2433', border: 'none', outline: 'none', 'box-shadow': 'none' },
  body: { padding: '0', margin: '0' },
}

/** Whether the PayPal account may take cards typed on our page. */
export function cardEligible(sdk: PaySdk) {
  try {
    return !!sdk.CardFields?.({ createOrder: async () => '', onApprove: async () => {}, onError: () => {} }).isEligible()
  } catch {
    return false
  }
}

/** Draws the three card fields into `boxes`; `onValid` follows whether every field looks complete. */
export function mountCard(
  sdk: PaySdk,
  boxes: { number: HTMLElement; expiry: HTMLElement; cvv: HTMLElement },
  create: Create,
  finish: Finish,
  onValid: (valid: boolean) => void,
): CardForm {
  let order: string | null = null
  let had = false
  let failure: unknown
  let limit = false
  const all = [boxes.number, boxes.expiry, boxes.cvv]
  // The ring is drawn on our box: the input sits in PayPal's iframe, where :focus-within can't see it.
  const focus = (by?: string) => {
    const which = /number/i.test(by ?? '') ? boxes.number : /expir/i.test(by ?? '') ? boxes.expiry : /cvv/i.test(by ?? '') ? boxes.cvv : null
    for (const b of all) b.toggleAttribute('data-focus', b === which)
  }
  const fields = sdk.CardFields({
    style: CARD_STYLE,
    createOrder: async () => {
      const id = await create().catch((err: any) => {
        limit = err?.code === 'pay_limit'
        return null
      })
      if (!id) throw new Error('ORDER_NOT_CREATED')
      // Already has the set: nothing to charge. The SDK is stopped here and pay() reports it as paid.
      if (id === 'pass') { had = true; throw new Error('HAS_PASS') }
      order = id
      return id
    },
    // The capture is ours to do after submit() returns.
    onApprove: async () => {},
    onError: (err: unknown) => { failure = err },
    inputEvents: {
      onChange: (state: any) => onValid(Boolean(state?.isFormValid)),
      onFocus: (state: any) => focus(state?.emittedBy),
      onBlur: () => focus(),
    },
  })
  const parts = [fields.NumberField({ placeholder: 'カード番号' }), fields.ExpiryField({ placeholder: '有効期限（月/年）' }), fields.CVVField({ placeholder: 'セキュリティコード' })]
  parts.forEach((f: any, i: number) => void Promise.resolve(f.render(all[i])).catch((err: unknown) => console.warn('[pay] card field failed', err)))

  return {
    async pay(info) {
      order = null
      had = false
      failure = undefined
      limit = false
      info.stage = 'fields'
      const state = await Promise.resolve(fields.getState?.()).catch(() => null)
      if (state && state.isFormValid === false) return 'invalid'
      try {
        await fields.submit()
      } catch (err) {
        failure ??= err
      }
      if (had) return 'paid'
      if (!order) {
        // Nothing reached PayPal: the SDK refused the fields, or our order couldn't be made.
        info.reason = limit ? 'pay_limit' : issueOf(failure)
        if (/INVALID|INCOMPLETE|EMPTY|NOT_VALID/i.test(`${info.reason} ${(failure as any)?.message ?? ''}`)) return 'invalid'
        info.stage = 'order'
        return 'failed'
      }
      info.stage = failure ? 'confirm' : 'capture'
      if (failure) info.reason = issueOf(failure)
      // The order exists, so the server decides: a lost response must not read as "declined".
      return settle(finish, order)
    },
    close() {
      for (const f of parts) void Promise.resolve(f.close?.()).catch(() => {})
    },
  }
}

/**
 * PayPal's own button, drawn into `box`: it opens PayPal's window for buyers who have an account. `quiet`: white, where
 * a wallet's button leads. `done` is told how each try ended.
 */
export function mountPayPal(sdk: PaySdk, box: HTMLElement, quiet: boolean, create: Create, finish: Finish, on: { start: () => void; done: (r: PayResult, info: PayInfo) => void }) {
  const info: PayInfo = {}
  let had = false
  let limit = false
  const buttons = sdk.Buttons({
    fundingSource: sdk.FUNDING.PAYPAL,
    style: { layout: 'horizontal', color: quiet ? 'white' : 'gold', shape: 'pill', label: 'paypal', height: 48, tagline: false },
    onClick: () => { had = false; limit = false; info.stage = 'order'; info.reason = undefined; on.start() },
    createOrder: async () => {
      // Kept here, not read back from the SDK's error: it may wrap what we throw.
      const id = await create().catch((err: any) => {
        limit = err?.code === 'pay_limit'
        throw err
      })
      if (id === 'pass') { had = true; throw new Error('HAS_PASS') }
      return id
    },
    onApprove: async (data: any) => {
      info.stage = 'capture'
      on.done(await settle(finish, data.orderID), info)
    },
    onCancel: () => on.done('cancelled', info),
    onError: (err: any) => {
      if (had) return on.done('paid', info)
      info.reason = limit ? 'pay_limit' : issueOf(err)
      on.done('failed', info)
    },
  })
  if (!buttons.isEligible()) return null
  void Promise.resolve(buttons.render(box)).catch((err: unknown) => console.warn('[pay] paypal button failed', err))
  return () => void Promise.resolve(buttons.close?.()).catch(() => {})
}
