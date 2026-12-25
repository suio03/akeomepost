// 記念切手セット, paid through PayPal's Orders v2. The page's PayPal JS SDK puts the buyer's card, Apple Pay or PayPal
// account on an order made here, and the capture happens here too, so nothing is granted on the browser's word.
// The buyer travels on the order as custom_id (`<season>:<writer hash>`): an order id sent by someone else captures nothing.

export type PayEnv = { PAYPAL_ENV?: string; PAYPAL_CLIENT_ID?: string; PAYPAL_CLIENT_SECRET?: string }
/** card: the card form on our page. applepay, googlepay: the wallet's sheet. paypal: PayPal's own button and window. */
export type PayKind = 'card' | 'applepay' | 'googlepay' | 'paypal'

const BRAND = 'あけおめポスト'
/** On the buyer's card statement, after PayPal's prefix. */
const DESCRIPTOR = 'AKEOMEPOST'

type ErrorBody = { name?: string; details?: { issue?: string }[] }
export class PayPalError extends Error {
  readonly status: number
  readonly body: ErrorBody | undefined
  constructor(status: number, body: ErrorBody | undefined, path: string) {
    super(`PayPal ${status} on ${path}: ${body?.name ?? 'error'} ${body?.details?.[0]?.issue ?? ''}`.trim())
    this.status = status
    this.body = body
  }
  /** PayPal's issue code, e.g. ORDER_ALREADY_CAPTURED. */
  get issue() {
    return this.body?.details?.[0]?.issue
  }
}

type Capture = { id: string; status: string; amount?: { currency_code: string; value: string } }
type Order = {
  id: string
  status: string
  payment_source?: { card?: { authentication_result?: { liability_shift?: string; three_d_secure?: { enrollment_status?: string } } } }
  purchase_units: { custom_id?: string; amount?: { currency_code: string; value: string }; payments?: { captures?: Capture[] } }[]
}

const live = (env: PayEnv) => env.PAYPAL_ENV === 'live'
const base = (env: PayEnv) => (live(env) ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com')

/** What the page's PayPal JS SDK needs (the client id is public); null where PayPal is not set up. */
export const paySetup = (env: PayEnv) =>
  env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET ? { clientId: env.PAYPAL_CLIENT_ID, live: live(env) } : null

let token: { value: string; expires: number; for: string } | undefined
async function accessToken(env: PayEnv) {
  const who = `${base(env)}:${env.PAYPAL_CLIENT_ID}`
  if (token && token.for === who && token.expires > Date.now()) return token.value
  const res = await fetch(`${base(env)}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      authorization: `Basic ${btoa(`${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_CLIENT_SECRET}`)}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  })
  if (!res.ok) throw new PayPalError(res.status, undefined, '/v1/oauth2/token')
  const data = (await res.json()) as { access_token: string; expires_in: number }
  // Renewed a minute early.
  token = { value: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000, for: who }
  return token.value
}

async function call<T>(env: PayEnv, method: 'GET' | 'POST', path: string, body?: unknown, headers?: Record<string, string>): Promise<T> {
  const res = await fetch(`${base(env)}${path}`, {
    method,
    headers: { authorization: `Bearer ${await accessToken(env)}`, 'content-type': 'application/json', prefer: 'return=representation', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : undefined
  if (!res.ok) throw new PayPalError(res.status, data, path)
  return data
}

/**
 * Makes PayPal's order for one set. `ref` is ours: it goes on the invoice and makes a retried call return the same
 * order. Yen has no decimals: the amount is a whole number.
 */
export async function createPassOrder(
  env: PayEnv,
  o: { ref: string; customId: string; yen: number; kind: PayKind; description: string; returnUrl: string },
) {
  const unit = {
    custom_id: o.customId,
    invoice_id: `akeomepost-${o.ref}`,
    description: o.description,
    soft_descriptor: DESCRIPTOR,
    amount: { currency_code: 'JPY', value: String(o.yen) },
  }
  const context = { shipping_preference: 'NO_SHIPPING', return_url: o.returnUrl, cancel_url: o.returnUrl }
  // The card form: the bank's 3-D Secure check where the card's region requires one (the SDK shows the bank's window).
  // PayPal's button: its window, with our name on it and "pay now" instead of a review step.
  // Apple Pay, Google Pay: no payment source yet; the SDK confirms the wallet's card on the order.
  const source =
    o.kind === 'card'
      ? { payment_source: { card: { attributes: { verification: { method: 'SCA_WHEN_REQUIRED' } }, experience_context: context } } }
      : o.kind === 'paypal'
        ? { payment_source: { paypal: { experience_context: { ...context, brand_name: BRAND, user_action: 'PAY_NOW', locale: 'ja-JP' } } } }
        : {}
  const order = await call<Order>(env, 'POST', '/v2/checkout/orders', { intent: 'CAPTURE', purchase_units: [unit], ...source }, { 'paypal-request-id': o.ref })
  return order.id
}

/**
 * The card form's 3-D Secure check ran and did not pass. PayPal's rule for going on: liability POSSIBLE or YES, or NO
 * on a card that isn't enrolled (N), whose bank couldn't be asked (U) or that skipped it (B). No result at all means
 * the bank wasn't asked, which is fine.
 */
function unverified(order: Order) {
  const auth = order.payment_source?.card?.authentication_result
  if (!auth) return false
  const shift = auth.liability_shift
  return !(shift === 'POSSIBLE' || shift === 'YES' || (shift === 'NO' && ['N', 'U', 'B'].includes(auth.three_d_secure?.enrollment_status ?? '')))
}

export type PassResult =
  /** `held`: PayPal took the payment but holds it for now (e.g. a currency the account must accept by hand). */
  | { status: 'paid'; capture: string; held: boolean }
  /** `reason`: PayPal's issue code, or where it stopped. */
  | { status: 'failed'; reason: string }

/**
 * Captures the order if the buyer has approved it, and says whether the set is paid for. Safe to call again: a
 * captured order answers the same. Nothing is captured unless the order is `customId`'s and for `yen`.
 */
export async function finishPassOrder(env: PayEnv, orderId: string, customId: string, yen: number): Promise<PassResult> {
  let order: Order
  try {
    order = await call<Order>(env, 'GET', `/v2/checkout/orders/${orderId}`)
  } catch (err) {
    if (err instanceof PayPalError && err.status === 404) return { status: 'failed', reason: 'no_order' }
    throw err
  }
  const unit = order.purchase_units[0]
  if (unit?.custom_id !== customId) return { status: 'failed', reason: 'not_yours' }
  if (unit.amount?.currency_code !== 'JPY' || Number(unit.amount.value) !== yen) return { status: 'failed', reason: 'amount' }
  // A card that didn't pass its bank's check is never captured: we would carry the fraud liability.
  if (unverified(order)) return { status: 'failed', reason: '3ds' }
  // After a 3-D Secure window PayPal leaves a card order CREATED with the bank's answer on it: a passed check is the
  // buyer's go-ahead, so it is captured like an approved one.
  const checked = order.status === 'CREATED' && Boolean(order.payment_source?.card?.authentication_result)
  if (order.status === 'APPROVED' || checked) {
    try {
      order = await call<Order>(env, 'POST', `/v2/checkout/orders/${orderId}/capture`, {}, { 'paypal-request-id': `capture-${orderId}` })
    } catch (err) {
      if (!(err instanceof PayPalError)) throw err
      // Two calls can race to capture.
      if (err.issue === 'ORDER_ALREADY_CAPTURED') order = await call<Order>(env, 'GET', `/v2/checkout/orders/${orderId}`)
      // 422: the card or PayPal itself said no (INSTRUMENT_DECLINED, TRANSACTION_REFUSED…).
      else if (err.status === 422) return { status: 'failed', reason: err.issue ?? 'declined' }
      else throw err
    }
  }
  const captures = order.purchase_units[0]?.payments?.captures ?? []
  const done = captures.find((c) => c.status === 'COMPLETED') ?? captures.find((c) => c.status === 'PENDING')
  if (done) return { status: 'paid', capture: done.id, held: done.status === 'PENDING' }
  return { status: 'failed', reason: captures.length ? captures[captures.length - 1].status.toLowerCase() : order.status.toLowerCase() }
}
