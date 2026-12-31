// 年賀状アルバム, paid through Waffo Pancake (a merchant of record: Waffo is the seller, and its page takes PayPay,
// cards, Apple Pay and Google Pay). The buyer leaves for Waffo's page and comes back; nothing is given on the browser's
// word: the order is read back from Waffo (GraphQL) on the return and on Waffo's webhook.
// The key in WAFFO_API decides test or live mode. Our order id is the order's orderMerchantExternalId: Waffo's own
// order exists only once the buyer continues on its page.
import { TaxCategory, verifyWebhook, WaffoPancake, type WebhookEvent, type WebhookEventData } from '@waffo/pancake-ts'
import { WAFFO_ALBUM_PRODUCT, WAFFO_MERCHANT_ID, WAFFO_STORE_ID } from './waffo-ids'

export type WaffoEnv = { WAFFO_API?: string; WAFFO_MODE?: string; ALBUM_CENTS?: string; ALBUM_YEN?: string; YEN_PER_USD?: string }

/**
 * The owner's songs are priced in yen on our pages and asked at Waffo in US dollars (PayPay is offered only on orders
 * priced in dollars; the buyer sees and pays yen there, at Waffo's rate of the moment). YEN_PER_USD: the rate the
 * dollars are worked out at, Waffo's own so that its page shows our yen price. Null where Waffo or the rate is not set: the songs are then not sold.
 */
export function yenToCents(env: WaffoEnv, yen: number) {
  const rate = Number(env.YEN_PER_USD)
  if (!env.WAFFO_API || !(rate >= 50 && rate <= 500)) return null
  // Rounded down: Waffo rounds its yen up, and the buyer should not be shown more than our page said.
  return Math.max(50, Math.floor((yen * 100) / rate))
}

/**
 * The album's price where it is sold, else null (the album is then free, as before 2026-12-31).
 * ALBUM_CENTS: the price in US cents. PayPay is offered only on orders priced in US dollars; the buyer sees and pays
 * yen at Waffo's rate of the moment. ALBUM_YEN: about how many yen that is, shown on our page next to the dollars.
 */
export function albumSale(env: WaffoEnv) {
  const cents = Number(env.ALBUM_CENTS)
  if (!env.WAFFO_API || !WAFFO_STORE_ID || !WAFFO_ALBUM_PRODUCT || !Number.isInteger(cents) || cents < 50) return null
  const yen = Number(env.ALBUM_YEN)
  return { cents, yen: Number.isInteger(yen) && yen > 0 ? yen : null }
}

let pancake: { key: string; client: WaffoPancake } | undefined
function client(env: WaffoEnv) {
  if (!env.WAFFO_API) throw new Error('Waffo is not configured')
  if (pancake?.key !== env.WAFFO_API) pancake = { key: env.WAFFO_API, client: new WaffoPancake({ merchantId: WAFFO_MERCHANT_ID, privateKey: env.WAFFO_API }) }
  return pancake.client
}

/**
 * Opens Waffo's pay page for one album and returns its address. `country`: the buyer's, from Cloudflare. Japan is
 * filled in, so the page opens on Japan's ways to pay (PayPay among them) without asking for the country first.
 */
export async function albumCheckout(env: WaffoEnv, o: { order: string; post: string; cents: number; returnUrl: string; country: string; product?: string }) {
  const open = (billingDetail?: { country: string; isBusiness: boolean }) =>
    client(env).checkout.authenticated.create({
      productId: o.product ?? WAFFO_ALBUM_PRODUCT,
      currency: 'USD',
      priceSnapshot: { amount: (o.cents / 100).toFixed(2), taxCategory: TaxCategory.DigitalGoods },
      // No account and no email here: the post stands for the buyer.
      buyerIdentity: `post:${o.post}`,
      ...(billingDetail ? { billingDetail } : {}),
      successUrl: o.returnUrl,
      expiresInSeconds: 3600,
      orderMerchantExternalId: o.order,
      metadata: { order: o.order, post: o.post },
      language: 'ja-JP',
    })
  // A country Waffo refuses must not cost the sale: its page then asks for it.
  const { checkoutUrl } = await (o.country === 'JP'
    ? open({ country: 'JP', isBusiness: false }).catch((err) => {
        console.error('[waffo] session with billing country failed, retrying without', err)
        return open()
      })
    : open())
  return checkoutUrl
}

type Payment = { id: string; status: string; createdAt: string; refunds: { status: string }[] }

/**
 * Where our order stands at Waffo. `paid`: a payment went through (its id). `refunded`: it was paid back.
 * null: nothing paid, or the buyer never got past Waffo's first step.
 */
export async function albumPayment(env: WaffoEnv, order: string): Promise<{ status: 'paid' | 'refunded'; payment: string } | null> {
  const { data, errors } = await client(env).graphql.query<{ onetimeOrders: { payments: Payment[] }[] }>({
    query: `query ($storeId: String!, $ref: String!) {
      onetimeOrders(storeId: $storeId, filter: { orderMerchantExternalId: { eq: $ref } }) { payments { id status createdAt refunds { status } } }
    }`,
    variables: { storeId: WAFFO_STORE_ID, ref: order },
  })
  if (!data) throw new Error(`Waffo GraphQL failed: ${JSON.stringify(errors)}`)
  const paid = (data.onetimeOrders[0]?.payments ?? []).filter((p) => p.status === 'succeeded').sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1)
  if (!paid) return null
  return { status: paid.refunds.some((r) => r.status === 'succeeded') ? 'refunded' : 'paid', payment: paid.id }
}

/**
 * Waffo's webhook: our order id if the event is about one of this store's orders, '' if it is not, null if the
 * signature is wrong. The merchant's other stores share the key and may share the endpoint.
 */
export function webhookOrder(body: string, signature: string | null): string | null {
  let event: WebhookEvent<WebhookEventData>
  try {
    event = verifyWebhook<WebhookEventData>(body, signature)
  } catch {
    return null
  }
  if (event.storeId !== WAFFO_STORE_ID) return ''
  return event.data.orderMerchantExternalId ?? event.data.orderMetadata?.order ?? ''
}

/**
 * Waffo's content-safety scan (Prompt Sift) of text an AI is about to work from, or has written: Waffo asks for it
 * before and after every generation, and for its request id to be kept with what was made. `ok` false: do not go on
 * (blocked, or held for review). Without WAFFO_API nothing is scanned (id "off"); when the scan does not answer the
 * song goes on (id "error"): the writer of the words has its own refusal, and a sale must not hang on this call.
 */
export async function scanText(env: WaffoEnv, text: string): Promise<{ ok: boolean; id: string }> {
  if (!env.WAFFO_API) return { ok: true, id: 'off' }
  try {
    const r = await Promise.race([
      client(env).contentSafety.scanPrompt({ prompt: text.slice(0, 10_000) || '-', locale: 'ja' }),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('scan timeout')), 8000)),
    ])
    if (r.action !== 'allow') console.error('[waffo] scan', r.action, r.reasonCode, r.matchedCategories.join(','), r.requestId)
    return { ok: r.action === 'allow', id: r.requestId }
  } catch (err) {
    console.error('[waffo] scan failed', err)
    return { ok: true, id: 'error' }
  }
}
