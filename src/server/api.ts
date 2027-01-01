import { isMadeIn, madeInOf } from '../lib/madeIn'
import { waitUntil } from 'cloudflare:workers'
import { earlyQuote,
  IDLE_DAYS, LIMITS, OMAMORI, OSONG, PASS, SONG, SPECIAL, osongQuote, clean, GACHA, cardLines, cleanBody, hasContactOrLink, isFiller, isStaffName, isKanji, isDesign, isGreet, isReportReason, isSticker, isTheme, isTone, isUnlocked, omamoriKind, omamoriCode, omamoriGradeById, songStyle, themeNeeds, seasonEnd, seasonFor, unlockAt,
} from '../lib/shared'
import { sniff, stripMetadata } from './image'
import { createPassOrder, finishPassOrder, paySetup, type PayEnv } from './paypal'
import { albumCheckout, albumPayment, albumSale, scanText, webhookOrder, yenToCents, type WaffoEnv } from './waffo'
import { WAFFO_SONG_PRODUCTS } from './waffo-ids'
import { advanceSong, dropSongs, ownerSong, songAudio, songOn, writerSong, type SongRow } from './song'
import { gachaOf, ownerGacha, pull, shelfOf, type GachaRow } from './gacha'
import { advanceOsong, creditsOf, dropOsongs, osongAudio, osongOf, osongPicks, osongTimes, ownerOsong, type OsongRow } from './osong'
import { filmFailed, filmFile, filmJob, filmOn, filmOutput, type FilmEnv } from './film'
import { advanceSpecial, keepLines, ownerSpecial, pickedLetters, picksOf, specialOf, type SpecialRow } from './special'

/**
 * PAY: how 記念切手 are paid for. Unset: not on sale. 'paypal': through PayPal (src/server/paypal.ts; PAYPAL_ENV says
 * sandbox or live). 'test': a button that pays nothing, for trying the flow on a developer's machine.
 */
type Env = { DB: D1Database; IP_SALT: string; IMAGES: R2Bucket; PAY?: string; KIE_API_KEY?: string; ANTHROPIC_API_KEY?: string; OSONG?: string; SONG_RUNS?: string } & PayEnv & WaffoEnv & FilmEnv
type Post = {
  id: string; owner_hash: string; name: string; theme: string; season: number
  closed: number; hidden: number; created_at: number; wish: string | null
  gift_writer: string | null; gift_hash: string | null; seen_at: number | null; made_in: string | null
}
type Letter = {
  id: number; from_name: string; sticker: string; greet: string | null; tone: string | null; design: string | null; body: string; writer_hash: string; opened_at: number | null
  reply_post: string | null; image: string | null
}

type QaRow = { id: number; parent_id: number | null; name: string | null; body: string; owner: number; created_at: number }
const qaItem = (r: QaRow) => ({ id: r.id, parent: r.parent_id, name: r.name, body: r.body, owner: r.owner === 1, at: r.created_at })

/** The part of a picture's R2 key that changes with each upload, so its URL can be cached for good. */
const imageVersion = (key: string | null) => (key ? key.slice(key.lastIndexOf('-') + 1) : null)

/** Remove pictures from R2; at most 1000 keys per call. */
async function dropImages(env: Env, keys: (string | null | undefined)[]) {
  const list = keys.filter((x): x is string => !!x)
  for (let i = 0; i < list.length; i += 1000) await env.IMAGES.delete(list.slice(i, i + 1000))
}

const imageResponse = (obj: R2ObjectBody) =>
  new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType || 'application/octet-stream',
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'x-robots-tag': 'noindex',
    },
  })

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  })
const fail = (code: string, status = 400) => json({ error: code }, status)

async function sha(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789'
function randomId(n: number) {
  const bytes = crypto.getRandomValues(new Uint8Array(n))
  return [...bytes].map((b) => ALPHA[b % ALPHA.length]).join('')
}
/**
 * 復元コード of a bought 記念切手セット: 12 characters made from the buyer's row and a secret, so it can be shown again
 * at any time without being stored. Letters and digits that are not mistaken for each other.
 */
const CODE_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
async function passCode(env: { IP_SALT: string }, buyerHash: string, season: number) {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(`pass-code:${env.IP_SALT}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${season}:${buyerHash}`)))
  return [...mac.slice(0, 12)].map((b) => CODE_ALPHA[b % 32]).join('')
}
const codeHash = (code: string) => sha(`pass-code:${code}`)
/** What was typed, as the code is stored: dashes and spaces dropped, capitals. */
const codeTyped = (v: unknown) => (typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '') : '')
const codeShown = (code: string) => code.replace(/(.{4})(?=.)/g, '$1-')
const keyOk = (k: unknown): k is string => typeof k === 'string' && /^[a-z0-9]{16,48}$/.test(k)
const dayAgo = () => Date.now() - 86400_000

/**
 * What a charm costs: its grade's price (experiment charm_ladder). The plain grade is sold at the lower price in
 * experiment charm_sheet's arm preview_100; the page says which price it showed.
 */
function charmYen(grade: string, price: unknown) {
  if (grade === OMAMORI.grades[0].id) return price === 'trial' ? OMAMORI.trialYen : OMAMORI.yen
  return omamoriGradeById(grade).yen
}

/**
 * A payment, sent to Recount (the analytics, recount.tools) as a `purchase` with its amount: recount/docs/revenue.md.
 * The tracker's visitor id joins it to the buyer's visit, so the money is counted under that visit's source: the page
 * sends it with the finish call (`v`), and the `rc_vid` cookie is read when it does not (the first real payment,
 * 2026-12-27, arrived with neither and was counted as a visitor of its own).
 * Never throws or delays the answer. The page sends `pass_paid` with no amount; it must not send `purchase` too.
 */
function sendRevenue(req: Request, yen: number | string, props: Record<string, string>, vid?: unknown, currency = 'JPY') {
  const raw = (req.headers.get('cookie') ?? '').match(/(?:^|;\s*)rc_vid=([^;]*)/)?.[1]
  let v = typeof vid === 'string' ? vid : ''
  if (!v) {
    try {
      v = decodeURIComponent(raw ?? '')
    } catch {}
  }
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(v)) console.error('recount revenue: no visitor id', typeof vid === 'string' ? 'body' : 'no body', raw === undefined ? 'no cookie' : 'cookie')
  const country = req.headers.get('cf-ipcountry') ?? ''
  const send = fetch('https://recount.tools/api/event', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': 'Billing',
      ...(/^[A-Z]{2}$/.test(country) ? { 'x-recount-country': country } : {}),
    },
    body: JSON.stringify({
      name: 'purchase',
      domain: 'akeomepost.com',
      url: 'https://akeomepost.com/checkout/success',
      ...(/^[A-Za-z0-9_-]{8,64}$/.test(v) ? { v } : {}),
      revenue: { amount: String(yen), currency },
      props,
    }),
  })
    .then((res) => {
      if (!res.ok) console.error('recount revenue', res.status)
    })
    .catch((err) => console.error('recount revenue', err))
  try {
    waitUntil(send)
  } catch {}
}

/**
 * 年賀状アルバム: asks Waffo where our order stands and writes it down. Safe to call again, from the buyer's return and
 * from Waffo's webhook alike: the money is reported once, by whichever comes first. True when the order is paid.
 */
async function settleAlbum(req: Request, env: Env, order: string) {
  const row = await env.DB.prepare('SELECT post_id, cents, status, vid FROM album_orders WHERE id = ?').bind(order).first<{ post_id: string; cents: number; status: string; vid: string | null }>()
  if (!row) return false
  const at = await albumPayment(env, order)
  if (!at) return row.status === 'paid'
  const done = await env.DB.prepare('UPDATE album_orders SET status = ?, payment = ?, updated_at = ? WHERE id = ? AND status != ?')
    .bind(at.status, at.payment, Date.now(), order, at.status).run()
  if (done.meta.changes && at.status === 'paid' && row.status === 'created' && env.WAFFO_MODE === 'live') {
    sendRevenue(req, (row.cents / 100).toFixed(2), { item: 'album', provider: 'waffo' }, row.vid ?? '', 'USD')
  }
  return at.status === 'paid'
}

/**
 * The owner's songs: asks Waffo where our order stands and, the first time it is paid, gives what was bought (the
 * song is then made at the page's next look, or here by the caller). Safe to call again, from the buyer's return and
 * from Waffo's webhook alike. Answers the order's post and letter when it is paid, else null.
 */
async function settleOsong(req: Request, env: Env, order: string) {
  type Row = { post_id: string; letter_id: number; item: 'osong' | 'osong+film' | 'film'; yen: number; film_yen: number | null; cents: number; arm: string | null; status: string; vid: string | null }
  const row = await env.DB.prepare('SELECT post_id, letter_id, item, yen, film_yen, cents, arm, status, vid FROM osong_orders WHERE id = ?').bind(order).first<Row>()
  if (!row) return null
  const at = row.status === 'paid' ? null : await albumPayment(env, order)
  const paid = { post: row.post_id, letter: row.letter_id }
  if (!at) return row.status === 'paid' ? paid : null
  const now = Date.now()
  const done = await env.DB.prepare('UPDATE osong_orders SET status = ?, payment = ?, updated_at = ? WHERE id = ? AND status != ?')
    .bind(at.status, at.payment, now, order, at.status).run()
  if (at.status !== 'paid') return null
  if (!done.meta.changes || row.status !== 'created') return paid
  const film = row.item === 'osong+film'
  await env.DB.batch(row.item === 'film'
    ? [env.DB.prepare("UPDATE osongs SET film = 1, film_yen = ?, fstate = 'queued', updated_at = ? WHERE post_id = ? AND letter_id = 0 AND paid = 1 AND film = 0").bind(row.yen, now, row.post_id)]
    : [
      // この手紙を歌に has no row until it is paid for.
      env.DB.prepare("INSERT OR IGNORE INTO osongs (post_id, letter_id, make, created_at, updated_at) VALUES (?,?,'queued',?,?)").bind(row.post_id, row.letter_id, now, now),
      env.DB.prepare(
        `UPDATE osongs SET paid = 1, paid_at = ?, yen = ?, share = ?, film = ?, film_yen = ?, fstate = ?, make = CASE WHEN make IN ('words', 'failed') THEN 'queued' ELSE make END, updated_at = ?
         WHERE post_id = ? AND letter_id = ? AND paid = 0`,
      ).bind(now, row.yen - (film ? row.film_yen ?? 0 : 0), randomId(16), film ? 1 : 0, film ? row.film_yen : null, film ? 'queued' : '', now, row.post_id, row.letter_id),
    ])
  if (env.WAFFO_MODE === 'live') {
    sendRevenue(req, (row.cents / 100).toFixed(2), { item: row.item, scope: row.letter_id ? 'one' : 'all', arm: row.arm ?? '', yen: String(row.yen), provider: 'waffo' }, row.vid ?? '', 'USD')
  }
  return paid
}

const LETTERS_SQL = `SELECT l.id, l.from_name, l.sticker, l.greet, l.tone, l.design, l.body, l.writer_hash, l.opened_at, l.image,
        CASE WHEN p.hidden = 0 THEN l.reply_post END AS reply_post
       FROM letters l LEFT JOIN posts p ON p.id = l.reply_post WHERE l.post_id = ? ORDER BY l.id`
/** 早めに読む rows of a post: 0 stands for every letter. */
const earlyRows = (rows: { letter_id: number }[]) => {
  const ids = rows.map((x) => x.letter_id)
  return { all: ids.includes(0), ids: ids.filter((x) => x > 0) }
}

/**
 * Everything GET /api/p/:id shows, read in one request to the database. D1 answers one request at a time and each costs
 * far more than these small queries do: read one by one, a test copy was overloaded at about 40 page loads a second
 * (2026-12-30), and at midnight on New Year's Day every open page loads at once.
 * `owner`: an owner key was sent. The caller checks it before using the owner's rows.
 */
async function readView(env: Env, id: string, writerHash: string | null, owner: boolean) {
  const q = (sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v)
  const none = env.DB.prepare('SELECT 1 WHERE 0')
  const r = await env.DB.batch([
    q('SELECT * FROM posts WHERE id = ?', id),
    q(LETTERS_SQL, id),
    q('SELECT item FROM gacha_pulls WHERE post_id = ? AND dup = 0 ORDER BY id', id),
    q("SELECT letter_id, kind, grade FROM omamori WHERE post_id = ? AND status = 'paid'", id),
    q('SELECT kind, value, COUNT(*) n, SUM(writer_hash = ?) mine FROM taps WHERE post_id = ? GROUP BY kind, value', writerHash ?? '', id),
    q('SELECT * FROM songs WHERE post_id = ?', id),
    writerHash ? q('SELECT origin, code_hash FROM passes WHERE writer_hash = ? AND season = (SELECT season FROM posts WHERE id = ?)', writerHash, id) : none,
    owner ? q('SELECT * FROM specials WHERE post_id = ?', id) : none,
    owner ? q('SELECT free_used, bought, paid_used FROM gacha WHERE post_id = ?', id) : none,
    owner ? q('SELECT letter_id FROM early WHERE post_id = ?', id) : none,
    owner && writerHash
      ? q('SELECT post_id FROM letters WHERE writer_hash = ? AND post_id IN (SELECT reply_post FROM letters WHERE post_id = ? AND reply_post IS NOT NULL)', writerHash, id)
      : none,
    owner ? q("SELECT 1 FROM album_orders WHERE post_id = ? AND status = 'paid' LIMIT 1", id) : none,
    owner ? q('SELECT * FROM osongs WHERE post_id = ?', id) : none,
  ])
  const rows = <T>(i: number) => r[i].results as T[]
  return {
    post: rows<Post>(0)[0] ?? null,
    letters: rows<Letter>(1),
    shelf: [...new Set(rows<{ item: string }>(2).map((x) => x.item))],
    charms: rows<{ letter_id: number; kind: string; grade: string }>(3),
    taps: rows<{ kind: string; value: string; n: number; mine: number }>(4),
    songs: rows<SongRow>(5),
    pass: rows<{ origin: string | null; code_hash: string | null }>(6)[0] ?? null,
    special: rows<SpecialRow>(7)[0] ?? null,
    gacha: rows<GachaRow>(8)[0] ?? null,
    early: rows<{ letter_id: number }>(9),
    replied: rows<{ post_id: string }>(10),
    album: rows(11).length > 0,
    osongs: rows<OsongRow>(12),
  }
}

export async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/^\/api/, '')
  const ip = req.headers.get('cf-connecting-ip') || '0'
  const ipHash = (await sha(`${env.IP_SALT}:${ip}`)).slice(0, 24)
  // POST /api/waffo/webhook — Waffo says an order changed (paid, refunded): the order is read back from Waffo, so the
  // event's own word is not taken. Answers 200 to events of the merchant's other stores, so Waffo does not resend them.
  if (path === '/waffo/webhook' && req.method === 'POST') {
    const order = webhookOrder(await req.text(), req.headers.get('x-waffo-signature'))
    if (order === null) return fail('signature', 401)
    if (order.startsWith('song-')) await settleOsong(req, env, order)
    else if (order) await settleAlbum(req, env, order)
    return json({ ok: true })
  }
  let body: Record<string, unknown> = {}
  // Picture uploads send the file itself as the body, with keys in the query string.
  const raw = req.method === 'PUT'
  if (req.method !== 'GET') {
    // Writes only from our own pages.
    const origin = req.headers.get('origin')
    if (origin && new URL(origin).host !== url.host) return fail('origin', 403)
    if (!raw) try { body = (await req.json()) as Record<string, unknown> } catch { body = {} }
  }


  // GET /api/qa — 質問・アイデア: the newest questions, each with its replies, oldest reply first.
  if (path === '/qa' && req.method === 'GET') {
    const { results } = await env.DB.prepare(
      `WITH q AS (SELECT id FROM questions WHERE hidden = 0 AND parent_id IS NULL ORDER BY created_at DESC LIMIT ?)
       SELECT id, parent_id, name, body, owner, created_at FROM questions
       WHERE hidden = 0 AND (id IN (SELECT id FROM q) OR parent_id IN (SELECT id FROM q))`,
    ).bind(LIMITS.qaThreads).all<QaRow>()
    const total = await env.DB.prepare('SELECT COUNT(*) n FROM questions WHERE hidden = 0').first<{ n: number }>()
    return json({ items: results.map(qaItem), total: total?.n ?? 0 })
  }

  // POST /api/qa — ask a question, or reply under one. Everyone can read them, so no links or contact details.
  if (path === '/qa' && req.method === 'POST') {
    // A field people never see: bots fill it in, and are told it went through.
    if (typeof body.website === 'string' && body.website) return json({ item: null })
    const name = clean(body.name, LIMITS.qaName) || null
    const text = cleanBody(body.body, LIMITS.qaBody)
    if (!text) return fail('body_required')
    if (hasContactOrLink(text) || (name && hasContactOrLink(name))) return fail('no_links')
    if (name && isStaffName(name)) return fail('staff_name')
    if (isFiller(text)) return fail('filler')
    if (await env.DB.prepare('SELECT 1 FROM blocked WHERE ip_hash = ?').bind(ipHash).first()) return fail('qa_blocked', 403)
    let parent: number | null = null
    if (body.parent != null) {
      const row = await env.DB.prepare('SELECT id, parent_id FROM questions WHERE id = ? AND hidden = 0').bind(Number(body.parent)).first<{ id: number; parent_id: number | null }>()
      if (!row) return fail('not_found', 404)
      // Replies stay one level deep: answering a reply joins the same question.
      parent = row.parent_id ?? row.id
    }
    const recent = await env.DB.prepare('SELECT COUNT(*) n FROM questions WHERE ip_hash = ? AND created_at > ?').bind(ipHash, dayAgo()).first<{ n: number }>()
    if ((recent?.n ?? 0) >= LIMITS.qaPerIpPerDay) return fail('limit', 429)
    const at = Date.now()
    const row = await env.DB.prepare('INSERT INTO questions (parent_id, name, body, ip_hash, created_at) VALUES (?,?,?,?,?) RETURNING id')
      .bind(parent, name, text, ipHash, at).first<{ id: number }>()
    return json({ item: qaItem({ id: row!.id, parent_id: parent, name, body: text, owner: 0, created_at: at }) })
  }

  // POST /api/qa/:id/report — a visitor reports an entry. Enough networks hide it until we review it; the site's own
  // answers can't be reported, and an entry reviewed as fine (kept) stays.
  const reported = /^\/qa\/(\d{1,12})\/report$/.exec(path)
  if (reported && req.method === 'POST') {
    const id = Number(reported[1])
    const row = await env.DB.prepare('SELECT id FROM questions WHERE id = ? AND hidden = 0 AND owner = 0').bind(id).first()
    if (!row) return fail('not_found', 404)
    const sent = await env.DB.prepare('SELECT COUNT(*) n FROM qa_reports WHERE ip_hash = ? AND created_at > ?').bind(ipHash, dayAgo()).first<{ n: number }>()
    if ((sent?.n ?? 0) >= LIMITS.qaReportsPerIpPerDay) return fail('report_limit', 429)
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO qa_reports (question_id, ip_hash, created_at) VALUES (?,?,?)').bind(id, ipHash, Date.now()),
      env.DB.prepare(
        'UPDATE questions SET hidden = 2 WHERE id = ?1 AND hidden = 0 AND owner = 0 AND kept = 0 AND (SELECT COUNT(*) FROM qa_reports WHERE question_id = ?1) >= ?2',
      ).bind(id, LIMITS.qaReportsToHide),
    ])
    return json({ ok: true })
  }

  // POST /api/p — open a new post.
  if (path === '/p' && req.method === 'POST') {
    const name = clean(body.name, LIMITS.name)
    if (!name) return fail('name_required')
    if (hasContactOrLink(name)) return fail('no_links')
    if (!isTheme(body.theme)) return fail('bad_theme')
    const recent = await env.DB.prepare('SELECT COUNT(*) n FROM posts WHERE ip_hash = ? AND created_at > ? AND gift_writer IS NULL')
      .bind(ipHash, dayAgo()).first<{ n: number }>()
    if ((recent?.n ?? 0) >= LIMITS.postsPerIpPerDay) return fail('limit', 429)
    const id = randomId(8)
    const ownerKey = randomId(24)
    await env.DB.prepare('INSERT INTO posts (id, owner_hash, name, theme, season, ip_hash, created_at, made_in) VALUES (?,?,?,?,?,?,?,?)')
      .bind(id, await sha(ownerKey), name, body.theme, seasonFor(), ipHash, Date.now(), madeInOf(req.headers.get('user-agent') ?? '')).run()
    return json({ id, ownerKey })
  }

  // POST /api/gift — 先に出す年賀状: open a post for a friend who has none. The sender then writes their letter into it
  // like any visitor, and sends the friend a link carrying `giftKey`; the friend receives the post with it (see /claim).
  // Until then the post has no owner: its owner key is thrown away here.
  if (path === '/gift' && req.method === 'POST') {
    const to = clean(body.to, LIMITS.giftTo)
    if (!to) return fail('to_required')
    if (hasContactOrLink(to)) return fail('no_links')
    if (!keyOk(body.w)) return fail('bad_writer')
    const recent = await env.DB.prepare('SELECT COUNT(*) n FROM posts WHERE ip_hash = ? AND created_at > ? AND gift_writer IS NOT NULL')
      .bind(ipHash, dayAgo()).first<{ n: number }>()
    if ((recent?.n ?? 0) >= LIMITS.giftsPerIpPerDay) return fail('limit', 429)
    const id = randomId(8)
    const giftKey = randomId(24)
    await env.DB.prepare(
      'INSERT INTO posts (id, owner_hash, name, theme, season, ip_hash, created_at, gift_writer, gift_hash) VALUES (?,?,?,?,?,?,?,?,?)',
    ).bind(
      id, await sha(randomId(24)), `${to}のあけおめポスト`, 'frost', seasonFor(), ipHash, Date.now(),
      await sha(`w:${body.w}`), await sha(`g:${giftKey}`),
    ).run()
    return json({ id, giftKey })
  }

  const m = path.match(/^\/p\/([a-z0-9]{8})(\/.*)?$/)
  if (!m) return fail('not_found', 404)
  const [, id, rest = ''] = m
  const k = req.method === 'GET' || raw ? url.searchParams.get('k') : body.k
  const w = req.method === 'GET' || raw ? url.searchParams.get('w') : body.w
  const writerHash = keyOk(w) ? await sha(`w:${w}`) : null
  const view = rest === '' && req.method === 'GET' ? await readView(env, id, writerHash, keyOk(k)) : null
  const post = view ? view.post : await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first<Post>()
  if (!post || post.hidden) return fail('not_found', 404)
  const isOwner = keyOk(k) && (await sha(k)) === post.owner_hash
  const letters = async () =>
    (await env.DB.prepare(LETTERS_SQL).bind(id).all<Letter>()).results
  const unlocked = isUnlocked(post.season)
  const setup = paySetup(env)
  const payMode = env.PAY === 'test' ? 'test' : env.PAY === 'paypal' && setup ? 'paypal' : null
  /** 記念切手セット: whether this writer has bought the season's set. */
  const passRow = async () =>
    writerHash
      ? await env.DB.prepare('SELECT origin, code_hash FROM passes WHERE writer_hash = ? AND season = ?')
        .bind(writerHash, post.season).first<{ origin: string | null; code_hash: string | null }>()
      : null
  const hasPass = async () => !!(await passRow())
  /** 歌の贈りもの is sold here: payments are on and the song makers' keys are set. */
  // 歌の贈りもの is no longer sold to writers (2026-12-27).
  const songSale = false as boolean
  // Nothing is sold since 2026-12-30 (2 sales, ¥400, from 25,420 writers shown the お守り; none for 早めに読む).
  // New sales only: an order already made can still finish (`canFinish`), and what was bought stays.
  const canFinish = payMode === 'paypal'
  const charmSale = false as boolean
  const earlySale = false as boolean
  const gachaSale = false
  const specialSale = false
  // The owner's songs after New Year (みんなからの歌, この手紙を歌に): on where OSONG is 'on', Waffo's key and YEN_PER_USD are set, and the song makers' keys are.
  const osongSale = env.OSONG === 'on' && yenToCents(env, OSONG.one) !== null && songOn(env) && unlocked
  const quote = osongQuote(post.owner_hash)
  /** 早めに読む: what the owner bought. `all`: every letter of the post; `ids`: letters bought one by one. */
  const earlyOf = async () => {
    const r = await env.DB.prepare('SELECT letter_id FROM early WHERE post_id = ?').bind(id).all<{ letter_id: number }>()
    return earlyRows(r.results)
  }
  /** 特別版カード: what this post's owner has bought, or started to. */
  const specialRow = () => specialOf(env, id)
  /** The owner's name, as a song sings it. */
  const ownerCall = post.name.trim().replace(/のあけおめポスト$/, '') || post.name
  /** This writer's letter in this post. */
  const myLetterId = async () =>
    writerHash
      ? (await env.DB.prepare('SELECT id FROM letters WHERE post_id = ? AND writer_hash = ?').bind(id, writerHash).first<{ id: number }>())?.id ?? null
      : null
  /** The writer's 復元コード: the buyer's own, also in a browser that got the set from that code. */
  const myCode = async (row?: { origin: string | null; code_hash: string | null } | null) => {
    row ??= await passRow()
    if (!writerHash || !row) return undefined
    const code = await passCode(env, row.origin ?? writerHash, post.season)
    // A set given before codes existed: make it findable.
    if (!row.origin && !row.code_hash) {
      await env.DB.prepare('UPDATE passes SET code_hash = ? WHERE writer_hash = ? AND season = ? AND code_hash IS NULL')
        .bind(await codeHash(code), writerHash, post.season).run()
    }
    return codeShown(code)
  }

  // GET /api/p/:id — the post as this visitor may see it. Bodies only reach the owner, and only once opened.
  if (rest === '' && req.method === 'GET') {
    const v = view!
    const pass = v.pass
    // The owner's visits keep the post: see cleanup(). Written at most once a day, and not in the first hour of New Year's
    // Day, when nearly every owner comes at once: a later visit writes it.
    const sinceUnlock = Date.now() - unlockAt(post.season)
    if (isOwner && (post.seen_at ?? 0) < dayAgo() && !(sinceUnlock >= 0 && sinceUnlock < 3600_000)) {
      await env.DB.prepare('UPDATE posts SET seen_at = ? WHERE id = ?').bind(Date.now(), id).run()
    }
    const list = v.letters
    const mine = writerHash ? list.find((l) => l.writer_hash === writerHash) : undefined
    const special = isOwner ? v.special : null
    const shelf = v.shelf
    const turns = isOwner ? v.gacha : null
    const early = isOwner ? earlyRows(v.early) : null
    // 歌の贈りもの: the songs of this post's letters, by letter.
    const songs = new Map((isOwner || mine ? v.songs : []).map((r) => [r.letter_id, r]))
    // お守り: the charms hung on this post's letters, by letter. Everyone sees them.
    const charms = new Map(v.charms.map((r) => [r.letter_id, omamoriCode(r.kind, r.grade)]))
    // Owner: which friends' posts this browser has already written back to.
    const replied = new Set(isOwner ? v.replied.map((x) => x.post_id) : [])
    // Friends: how many others who wrote here have a post of their own. Only a number, and none below 3, so it points at no one.
    const others = new Set(list.filter((l) => l !== mine && l.reply_post).map((l) => l.reply_post)).size
    // One-tap answers: the characters chosen for the owner's year, and cheers for the wish.
    const taps = v.taps
    const kanji = taps.filter((t) => t.kind === 'kanji').sort((a, b) => b.n - a.n)
    const cheer = taps.find((t) => t.kind === 'cheer')
    return json({
      id: post.id, name: post.name, theme: post.theme, season: post.season, closed: !!post.closed, isOwner,
      // For the owner only: when the post was made (the 投函-button notice goes to posts made before the fix).
      createdAt: isOwner ? post.created_at : null,
      // After New Year, for who is not the owner here: the app that knows the owner (WrongAppNotice).
      madeIn: !isOwner && unlocked && isMadeIn(post.made_in) ? post.made_in : null,
      peers: !isOwner && others >= 3 ? others : 0,
      wish: post.wish, cheers: post.wish ? (cheer?.n ?? 0) : 0, cheered: !!post.wish && !!cheer?.mine,
      kanji: kanji.map((t) => ({ k: t.value, n: t.n })), myKanji: kanji.find((t) => t.mine)?.value ?? null,
      unlockAt: unlockAt(post.season), seasonEnd: seasonEnd(post.season), now: Date.now(),
      // 記念切手: how they are sold here (null: not on sale) and whether this visitor already has the set.
      pay: payMode, payClient: payMode === 'paypal' ? setup?.clientId : undefined, payLive: payMode === 'paypal' ? setup?.live : undefined, pass: !!pass, passCode: pass ? await myCode(pass) : undefined,
      // 先に出す年賀状: whether the post still waits for the friend it was made for, and whether this visitor is its sender.
      // 歌の贈りもの: on sale here (its price), or null.
      song: songSale ? { yen: SONG.yen } : null,
      // 特別版カード, for the owner: on sale here or bought (its price, whether it is paid, who was chosen to stand), or null.
      special: isOwner && (specialSale || special?.status === 'paid') ? { yen: SPECIAL.yen, paid: special?.status === 'paid', stand: standOf(special?.stand), made: special?.status === 'paid' ? ownerSpecial(special) : null } : null,
      // 新春ガチャ: the ornaments on the post's shelf (everyone sees them); for the owner, the turns left and whether turns are sold here.
      gacha: { shelf, mine: isOwner ? { ...ownerGacha(turns, list.length, shelf), sale: gachaSale } : null },
      // お守り: on sale here (its price), or null.
      omamori: charmSale ? { yen: OMAMORI.yen } : null,
      // 早めに読む, for the owner before New Year: the prices where it is sold, and what was bought.
      early: early && !unlocked && ((earlySale && !post.gift_hash) || early.all || early.ids.length)
        ? { sale: earlySale && !post.gift_hash && !early.all, ...earlyQuote(post.owner_hash, early.ids.length), hasAll: early.all, singles: early.ids.length }
        : null,
      gift: post.gift_writer ? { waiting: !!post.gift_hash, mine: writerHash === post.gift_writer } : null,
      // 年賀状アルバム, for the owner: whether saving and printing is paid for, and its price where it is sold (null: free).
      album: isOwner ? { paid: v.album, sale: albumSale(env) } : undefined,
      // The owner's songs: on sale here (the prices and the experiment's arm) and the songs made so far, or null. Once
      // they are off sale only a paid song still shows; words nobody paid for do not.
      osong: isOwner && (osongSale || v.osongs.some((r) => r.paid))
        ? { sale: osongSale, arm: quote.arm, all: quote.all, one: quote.one, film: filmOn(env) ? quote.film : 0, songs: v.osongs.filter((r) => osongSale || r.paid).map((r) => ownerOsong(r, new Map(list.map((l) => [l.id, l.from_name])))) }
        : undefined,
      letters: list.map((l) => ({
        id: l.id,
        from: l.from_name,
        sticker: l.sticker,
        mine: l === mine,
        opened: !!l.opened_at,
        // For the owner of a sealed letter: how long it is, and whether it may be opened now (早めに読む).
        len: isOwner && !l.opened_at ? [...l.body].length : undefined,
        early: !!early && !l.opened_at && !unlocked && (early.all || early.ids.includes(l.id)),
        body: isOwner && l.opened_at ? l.body : null,
        // The picture side stays a surprise like the words: the owner gets it once the letter is opened.
        greet: (isOwner && l.opened_at) || l === mine ? l.greet : null,
        tone: (isOwner && l.opened_at) || l === mine ? l.tone : null,
        design: (isOwner && l.opened_at) || l === mine ? l.design : null,
        // Before New Year the owner only learns that a picture is inside; its address comes once the letter is opened.
        hasImage: (isOwner || l === mine) && !!l.image,
        image: (isOwner && l.opened_at) || l === mine ? imageVersion(l.image) : null,
        // A song is a surprise too: before the letter is opened the owner only learns that one is inside.
        hasSong: isOwner && songs.get(l.id)?.status === 'done',
        song: isOwner && l.opened_at ? ownerSong(songs.get(l.id)) : null,
        omamori: charms.get(l.id) ?? null,
        replyPost: isOwner ? l.reply_post : null,
        replied: isOwner && !!l.reply_post && replied.has(l.reply_post),
      })),
      myLetter: mine
        ? {
            id: mine.id, from: mine.from_name, sticker: mine.sticker, greet: mine.greet, tone: mine.tone, design: mine.design, body: mine.body, opened: !!mine.opened_at,
            replyPost: mine.reply_post, image: imageVersion(mine.image), song: writerSong(songs.get(mine.id)), omamori: charms.get(mine.id) ?? null,
          }
        : null,
    })
  }

  // POST /api/p/:id/letter — a friend drops their letter in, or rewrites it while it is still sealed. One per friend.
  if (rest === '/letter' && req.method === 'POST') {
    if (!writerHash) return fail('bad_writer')
    if (isOwner) return fail('own_post', 403)
    const from = clean(body.from, LIMITS.from)
    const text = cleanBody(body.body, LIMITS.body)
    if (!from) return fail('from_required')
    if (!text) return fail('body_required')
    if (!isSticker(body.sticker)) return fail('bad_sticker')
    if (hasContactOrLink(from) || hasContactOrLink(text)) return fail('no_links')
    // A network blocked after a report writes no letters and rewrites none.
    if (await env.DB.prepare('SELECT 1 FROM blocked WHERE ip_hash = ?').bind(ipHash).first()) return fail('letter_blocked', 403)
    // A page loaded before the picture side existed sends neither: the letter then gets the defaults (faceOf).
    const greet = isGreet(body.greet) ? body.greet : null
    const tone = isTone(body.tone) ? body.tone : null
    const design = isDesign(body.design) ? body.design : null
    const existing = await env.DB.prepare('SELECT id, opened_at FROM letters WHERE post_id = ? AND writer_hash = ?')
      .bind(id, writerHash).first<{ id: number; opened_at: number | null }>()
    if (existing) {
      if (existing.opened_at) return fail('already_opened', 409)
      await env.DB.prepare('UPDATE letters SET from_name = ?, sticker = ?, greet = ?, tone = ?, design = ?, body = ?, updated_at = ? WHERE id = ? AND opened_at IS NULL')
        .bind(from, body.sticker, greet, tone, design, text, Date.now(), existing.id).run()
      return json({ ok: true, id: existing.id, updated: true })
    }
    if (post.closed) return fail('closed', 403)
    const count = await env.DB.prepare('SELECT COUNT(*) n FROM letters WHERE post_id = ?').bind(id).first<{ n: number }>()
    if ((count?.n ?? 0) >= LIMITS.lettersPerPost) return fail('post_full', 403)
    const recent = await env.DB.prepare('SELECT COUNT(*) n FROM letters WHERE ip_hash = ? AND created_at > ?')
      .bind(ipHash, dayAgo()).first<{ n: number }>()
    if ((recent?.n ?? 0) >= LIMITS.lettersPerIpPerDay) return fail('limit', 429)
    const now = Date.now()
    const r = await env.DB.prepare(
      'INSERT OR IGNORE INTO letters (post_id, from_name, sticker, greet, tone, design, body, writer_hash, ip_hash, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(id, from, body.sticker, greet, tone, design, text, writerHash, ipHash, now, now).run()
    if (!r.meta.changes) return fail('already_written', 409)
    return json({ ok: true, id: r.meta.last_row_id })
  }

  // POST /api/p/:id/pass — only where PAY is 'test': gives the writer the season's 記念切手セット without a payment.
  // Real payments will arrive from the payment provider's webhook, never from the browser.
  if (rest === '/pass' && req.method === 'POST') {
    if (env.PAY !== 'test') return fail('not_found', 404)
    if (!writerHash) return fail('bad_writer')
    await env.DB.prepare('INSERT OR IGNORE INTO passes (writer_hash, season, source, created_at) VALUES (?,?,?,?)')
      .bind(writerHash, post.season, 'test', Date.now()).run()
    return json({ ok: true, code: await myCode() })
  }

  // POST /api/p/:id/pass/restore — a buyer in another browser types their 復元コード and gets the season's set there
  // too. One code works in a few browsers (LIMITS.passRestores), so it is no use passed around a class. Open even when
  // the set is off sale: what was bought stays bought.
  if (rest === '/pass/restore' && req.method === 'POST') {
    if (!writerHash) return fail('bad_writer')
    const typed = codeTyped(body.code)
    if (typed.length !== 12) return fail('bad_code')
    const buyer = await env.DB.prepare('SELECT writer_hash FROM passes WHERE code_hash = ? AND season = ?')
      .bind(await codeHash(typed), post.season).first<{ writer_hash: string }>()
    if (!buyer) return fail('bad_code', 404)
    if (buyer.writer_hash !== writerHash && !(await hasPass())) {
      const used = await env.DB.prepare('SELECT COUNT(*) n FROM passes WHERE origin = ? AND season = ?')
        .bind(buyer.writer_hash, post.season).first<{ n: number }>()
      if ((used?.n ?? 0) >= LIMITS.passRestores) return fail('code_used_up', 409)
      await env.DB.prepare('INSERT OR IGNORE INTO passes (writer_hash, season, source, origin, created_at) VALUES (?,?,?,?,?)')
        .bind(writerHash, post.season, 'restore', buyer.writer_hash, Date.now()).run()
    }
    return json({ pass: true, code: await myCode() })
  }

  // POST /api/p/:id/pass/order — start paying for the season's 記念切手セット: makes PayPal's order for the page's SDK
  // to put a card or wallet on. A writer who already has the set is told so instead.
  if (rest === '/pass/order' && req.method === 'POST') {
    if (payMode !== 'paypal') return fail('not_found', 404)
    if (!writerHash) return fail('bad_writer')
    if (await hasPass()) return json({ pass: true })
    const kind = body.kind === 'card' || body.kind === 'applepay' || body.kind === 'googlepay' ? body.kind : 'paypal'
    // Card forms draw people who try stolen numbers: a ceiling per browser and per network, a day.
    const tries = await env.DB.prepare(
      'SELECT SUM(writer_hash = ?1) w, COUNT(*) ip FROM pass_orders WHERE created_at > ?3 AND (writer_hash = ?1 OR ip_hash = ?2)',
    ).bind(writerHash, ipHash, dayAgo()).first<{ w: number | null; ip: number }>()
    if ((tries?.w ?? 0) >= LIMITS.payTriesPerWriterPerDay || (tries?.ip ?? 0) >= LIMITS.payTriesPerIpPerDay) return fail('pay_limit', 429)
    const ref = randomId(14)
    const order = await createPassOrder(env, {
      ref, customId: `${post.season}:${writerHash}`, yen: PASS.yen, kind,
      description: `記念切手セット ${post.season}`, returnUrl: `${url.origin}/p/${id}`,
    })
    const now = Date.now()
    await env.DB.prepare(
      'INSERT OR IGNORE INTO pass_orders (order_id, ref, writer_hash, season, kind, yen, status, ip_hash, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    ).bind(order, ref, writerHash, post.season, kind, PASS.yen, 'created', ipHash, now, now).run()
    return json({ order })
  }

  // POST /api/p/:id/pass/finish — after the buyer approved: capture PayPal's order and give the set. The order must be
  // this writer's own (PayPal holds who it was made for), so another browser's order id gives nothing. A payment PayPal
  // took but holds counts as paid: the buyer has done their part.
  if (rest === '/pass/finish' && req.method === 'POST') {
    if (payMode !== 'paypal') return fail('not_found', 404)
    if (!writerHash) return fail('bad_writer')
    if (typeof body.order !== 'string' || !/^[A-Z0-9]{8,32}$/.test(body.order)) return fail('bad_order')
    const done = await finishPassOrder(env, body.order, `${post.season}:${writerHash}`, PASS.yen)
    const now = Date.now()
    if (done.status === 'paid') {
      const [given] = await env.DB.batch([
        env.DB.prepare('INSERT OR IGNORE INTO passes (writer_hash, season, source, txn, code_hash, created_at) VALUES (?,?,?,?,?,?)')
          .bind(writerHash, post.season, 'paypal', done.capture, await codeHash(await passCode(env, writerHash, post.season)), now),
        env.DB.prepare('UPDATE pass_orders SET status = ?, capture = ?, reason = NULL, updated_at = ? WHERE order_id = ?')
          .bind(done.held ? 'held' : 'paid', done.capture, now, body.order),
      ])
      // Counted once: a second finish of the same order finds the set already given.
      if (given.meta.changes && env.PAYPAL_ENV === 'live') {
        const kind = await env.DB.prepare('SELECT kind FROM pass_orders WHERE order_id = ?').bind(body.order).first<{ kind: string }>()
        sendRevenue(req, PASS.yen, { item: 'kinen', provider: 'paypal', method: kind?.kind ?? '' }, body.v)
      }
      return json({ status: 'paid', code: await myCode() })
    }
    await env.DB.prepare("UPDATE pass_orders SET status = 'failed', reason = ?, updated_at = ? WHERE order_id = ? AND status = 'created'")
      .bind(done.reason.slice(0, 60), now, body.order).run()
    return json({ status: 'failed', reason: done.reason })
  }

  // POST /api/p/:id/song/order — a writer starts paying for a song of their letter: the style and how the owner's name
  // is sung are kept with the letter, and PayPal's order is made. One song per letter.
  if (rest === '/song/order' && req.method === 'POST') {
    if (!songSale) return fail('not_found', 404)
    const lid = await myLetterId()
    if (!lid) return fail('bad_writer')
    const style = songStyle(body.style)
    if (!style) return fail('bad_style')
    const callName = clean(body.callName, SONG.callName)
    if (hasContactOrLink(callName)) return fail('no_links')
    const have = await env.DB.prepare('SELECT status FROM songs WHERE letter_id = ?').bind(lid).first<{ status: string }>()
    if (have && have.status !== 'unpaid') return json({ pass: true })
    const kind = body.kind === 'card' || body.kind === 'applepay' || body.kind === 'googlepay' ? body.kind : 'paypal'
    const tries = await env.DB.prepare(
      'SELECT SUM(writer_hash = ?1) w, COUNT(*) ip FROM pass_orders WHERE created_at > ?3 AND (writer_hash = ?1 OR ip_hash = ?2)',
    ).bind(writerHash, ipHash, dayAgo()).first<{ w: number | null; ip: number }>()
    if ((tries?.w ?? 0) >= LIMITS.payTriesPerWriterPerDay || (tries?.ip ?? 0) >= LIMITS.payTriesPerIpPerDay) return fail('pay_limit', 429)
    const now = Date.now()
    await env.DB.prepare(
      `INSERT INTO songs (letter_id, post_id, writer_hash, style, call_name, status, created_at, updated_at) VALUES (?,?,?,?,?,'unpaid',?,?)
       ON CONFLICT (letter_id) DO UPDATE SET style = excluded.style, call_name = excluded.call_name, updated_at = excluded.updated_at WHERE status = 'unpaid'`,
    ).bind(lid, id, writerHash, style.id, callName || null, now, now).run()
    const ref = randomId(14)
    const order = await createPassOrder(env, {
      ref, customId: `song:${lid}:${writerHash}`, yen: SONG.yen, kind,
      description: `歌の贈りもの ${post.season}`, returnUrl: `${url.origin}/p/${id}`,
    })
    await env.DB.prepare(
      'INSERT OR IGNORE INTO pass_orders (order_id, ref, writer_hash, season, kind, yen, status, ip_hash, created_at, updated_at, item, letter_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(order, ref, writerHash, post.season, kind, SONG.yen, 'created', ipHash, now, now, 'song', lid).run()
    return json({ order })
  }

  // POST /api/p/:id/song/finish — after the buyer approved: capture PayPal's order; the song is then paid and gets made
  // as the page asks about it (GET song). The order must be for this writer's letter.
  if (rest === '/song/finish' && req.method === 'POST') {
    if (!songSale) return fail('not_found', 404)
    const lid = await myLetterId()
    if (!lid) return fail('bad_writer')
    if (typeof body.order !== 'string' || !/^[A-Z0-9]{8,32}$/.test(body.order)) return fail('bad_order')
    const done = await finishPassOrder(env, body.order, `song:${lid}:${writerHash}`, SONG.yen)
    const now = Date.now()
    if (done.status === 'paid') {
      const [given] = await env.DB.batch([
        env.DB.prepare("UPDATE songs SET status = 'paid', updated_at = ? WHERE letter_id = ? AND status = 'unpaid'").bind(now, lid),
        env.DB.prepare('UPDATE pass_orders SET status = ?, capture = ?, reason = NULL, updated_at = ? WHERE order_id = ?')
          .bind(done.held ? 'held' : 'paid', done.capture, now, body.order),
      ])
      if (given.meta.changes && env.PAYPAL_ENV === 'live') {
        const o = await env.DB.prepare('SELECT kind FROM pass_orders WHERE order_id = ?').bind(body.order).first<{ kind: string }>()
        sendRevenue(req, SONG.yen, { item: 'song', provider: 'paypal', method: o?.kind ?? '' }, body.v)
      }
      return json({ status: 'paid' })
    }
    await env.DB.prepare("UPDATE pass_orders SET status = 'failed', reason = ?, updated_at = ? WHERE order_id = ? AND status = 'created'")
      .bind(done.reason.slice(0, 60), now, body.order).run()
    return json({ status: 'failed', reason: done.reason })
  }

  // POST /api/p/:id/special/order — the owner starts paying for 特別版カード: PayPal's order is made. One per post.
  if (rest === '/special/order' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if (!specialSale) return fail('not_found', 404)
    if ((await specialRow())?.status === 'paid') return json({ pass: true })
    // Counted like a writer's tries: by this browser's key, or by the post when it has none.
    const buyer = writerHash ?? post.owner_hash
    const kind = body.kind === 'card' || body.kind === 'applepay' || body.kind === 'googlepay' ? body.kind : 'paypal'
    const tries = await env.DB.prepare(
      'SELECT SUM(writer_hash = ?1) w, COUNT(*) ip FROM pass_orders WHERE created_at > ?3 AND (writer_hash = ?1 OR ip_hash = ?2)',
    ).bind(buyer, ipHash, dayAgo()).first<{ w: number | null; ip: number }>()
    if ((tries?.w ?? 0) >= LIMITS.payTriesPerWriterPerDay || (tries?.ip ?? 0) >= LIMITS.payTriesPerIpPerDay) return fail('pay_limit', 429)
    const now = Date.now()
    await env.DB.prepare("INSERT OR IGNORE INTO specials (post_id, status, created_at, updated_at) VALUES (?,'unpaid',?,?)").bind(id, now, now).run()
    const ref = randomId(14)
    const order = await createPassOrder(env, {
      ref, customId: `special:${id}`, yen: SPECIAL.yen, kind,
      description: `特別版カード ${post.season}`, returnUrl: `${url.origin}/p/${id}`,
    })
    await env.DB.prepare(
      'INSERT OR IGNORE INTO pass_orders (order_id, ref, writer_hash, season, kind, yen, status, ip_hash, created_at, updated_at, item) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(order, ref, buyer, post.season, kind, SPECIAL.yen, 'created', ipHash, now, now, 'special').run()
    return json({ order })
  }

  // POST /api/p/:id/special/finish — after the owner approved: capture PayPal's order; the post's card is then special.
  if (rest === '/special/finish' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if (!canFinish) return fail('not_found', 404)
    if (typeof body.order !== 'string' || !/^[A-Z0-9]{8,32}$/.test(body.order)) return fail('bad_order')
    const done = await finishPassOrder(env, body.order, `special:${id}`, SPECIAL.yen)
    const now = Date.now()
    if (done.status === 'paid') {
      const [given] = await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO specials (post_id, status, paid_at, created_at, updated_at) VALUES (?,'paid',?,?,?)
           ON CONFLICT (post_id) DO UPDATE SET status = 'paid', paid_at = excluded.paid_at, updated_at = excluded.updated_at WHERE status = 'unpaid'`,
        ).bind(id, now, now, now),
        env.DB.prepare('UPDATE pass_orders SET status = ?, capture = ?, reason = NULL, updated_at = ? WHERE order_id = ?')
          .bind(done.held ? 'held' : 'paid', done.capture, now, body.order),
      ])
      if (given.meta.changes && env.PAYPAL_ENV === 'live') {
        const o = await env.DB.prepare('SELECT kind FROM pass_orders WHERE order_id = ?').bind(body.order).first<{ kind: string }>()
        sendRevenue(req, SPECIAL.yen, { item: 'special', provider: 'paypal', method: o?.kind ?? '' }, body.v)
      }
      return json({ status: 'paid' })
    }
    await env.DB.prepare("UPDATE pass_orders SET status = 'failed', reason = ?, updated_at = ? WHERE order_id = ? AND status = 'created'")
      .bind(done.reason.slice(0, 60), now, body.order).run()
    return json({ status: 'failed', reason: done.reason })
  }

  // POST /api/p/:id/special/stand — the owner of a special card chooses whose stamps stand on it: letters of this post,
  // in order, at most SPECIAL.stand. An empty list goes back to the first ten who wrote.
  if (rest === '/special/stand' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if ((await specialRow())?.status !== 'paid') return fail('not_found', 404)
    const want = Array.isArray(body.stand) ? [...new Set(body.stand.filter((x: unknown): x is number => Number.isInteger(x)))] : null
    if (!want || want.length > SPECIAL.stand) return fail('bad_stand')
    const have = new Set((await letters()).map((l) => l.id))
    if (want.some((x) => !have.has(x))) return fail('bad_stand')
    await env.DB.prepare('UPDATE specials SET stand = ?, updated_at = ? WHERE post_id = ?').bind(want.length ? JSON.stringify(want) : null, Date.now(), id).run()
    return json({ ok: true, stand: want.length ? want : null })
  }

  // POST /api/p/:id/gacha/pull — the owner turns the capsule machine once: a free turn when one is left, else a bought one.
  if (rest === '/gacha/pull' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    const n = (await letters()).length
    const got = await pull(env, id, n)
    if (!got) return fail('no_turns')
    const shelf = await shelfOf(env, id)
    return json({ got, shelf, mine: { ...ownerGacha(await gachaOf(env, id), n, shelf), sale: gachaSale } })
  }

  // POST /api/p/:id/album/order — the owner starts paying for the album (saving and printing): opens Waffo's pay page
  // and answers with its address. `back`: the album page's path the buyer returns to.
  if (rest === '/album/order' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    const sale = albumSale(env)
    if (!sale) return fail('not_found', 404)
    const paid = await env.DB.prepare("SELECT 1 FROM album_orders WHERE post_id = ? AND status = 'paid' LIMIT 1").bind(id).first()
    if (paid) return json({ paid: true })
    const tries = await env.DB.prepare('SELECT SUM(post_id = ?1) p, COUNT(*) ip FROM album_orders WHERE created_at > ?3 AND (post_id = ?1 OR ip_hash = ?2)')
      .bind(id, ipHash, dayAgo()).first<{ p: number | null; ip: number }>()
    if ((tries?.p ?? 0) >= LIMITS.payTriesPerWriterPerDay || (tries?.ip ?? 0) >= LIMITS.payTriesPerIpPerDay) return fail('pay_limit', 429)
    const order = `album-${randomId(20)}`
    const now = Date.now()
    const vid = typeof body.v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(body.v) ? body.v : null
    await env.DB.prepare('INSERT INTO album_orders (id, post_id, cents, status, vid, ip_hash, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(order, id, sale.cents, 'created', vid, ipHash, now, now).run()
    const checkout = await albumCheckout(env, {
      order, post: id, cents: sale.cents, country: req.headers.get('cf-ipcountry') ?? '',
      // The owner's key is not sent to Waffo: the page the buyer returns to finds it in the browser.
      returnUrl: `${url.origin}/p/${id}/album?order=${order}`,
    })
    return json({ url: checkout })
  }

  // POST /api/p/:id/album/finish — the buyer is back from Waffo's page: is the order paid? Needs no owner key (the
  // buyer may return in another browser than the one that holds it), and gives nothing away but that.
  if (rest === '/album/finish' && req.method === 'POST') {
    if (typeof body.order !== 'string' || !/^album-[a-z0-9]{20}$/.test(body.order)) return fail('bad_order')
    const row = await env.DB.prepare('SELECT post_id FROM album_orders WHERE id = ?').bind(body.order).first<{ post_id: string }>()
    if (row?.post_id !== id) return fail('not_found', 404)
    return json({ paid: await settleAlbum(req, env, body.order) })
  }

  // POST /api/p/:id/early/order — the owner starts paying to read before New Year: one letter (`letter`: its id) or all ('all').
  if (rest === '/early/order' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if (!earlySale || unlocked || post.gift_hash) return fail('not_found', 404)
    const have = await earlyOf()
    if (have.all) return fail('early_have', 409)
    const all = body.letter === 'all'
    const lid = all ? 0 : Number(body.letter)
    if (!all) {
      if (!Number.isInteger(lid) || lid <= 0) return fail('bad_letter')
      if (have.ids.includes(lid)) return fail('early_have', 409)
      const l = await env.DB.prepare('SELECT opened_at FROM letters WHERE post_id = ? AND id = ?').bind(id, lid).first<{ opened_at: number | null }>()
      if (!l) return fail('not_found', 404)
      if (l.opened_at) return fail('early_have', 409)
    } else if (!(await letters()).some((l) => !l.opened_at && !have.ids.includes(l.id))) return fail('early_have', 409)
    const quote = earlyQuote(post.owner_hash, have.ids.length)
    const yen = all ? quote.all : quote.one
    if (body.quotedYen !== String(yen)) return fail('price_changed', 409)
    const buyer = writerHash ?? post.owner_hash
    const kind = body.kind === 'card' || body.kind === 'applepay' || body.kind === 'googlepay' ? body.kind : 'paypal'
    const tries = await env.DB.prepare(
      'SELECT SUM(writer_hash = ?1) w, COUNT(*) ip FROM pass_orders WHERE created_at > ?3 AND (writer_hash = ?1 OR ip_hash = ?2)',
    ).bind(buyer, ipHash, dayAgo()).first<{ w: number | null; ip: number }>()
    if ((tries?.w ?? 0) >= LIMITS.payTriesPerWriterPerDay || (tries?.ip ?? 0) >= LIMITS.payTriesPerIpPerDay) return fail('pay_limit', 429)
    const now = Date.now()
    const ref = randomId(14)
    const order = await createPassOrder(env, {
      ref, customId: `early:${id}:${lid}`, yen, kind,
      description: all ? '早めに読む（ぜんぶ）' : '早めに読む（1通）', returnUrl: `${url.origin}/p/${id}`,
    })
    await env.DB.prepare(
      'INSERT OR IGNORE INTO pass_orders (order_id, ref, writer_hash, season, kind, yen, status, ip_hash, created_at, updated_at, item, letter_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(order, ref, buyer, post.season, kind, yen, 'created', ipHash, now, now, 'early', lid).run()
    return json({ order })
  }

  // POST /api/p/:id/early/finish — after the owner approved: capture PayPal's order; the right to open is given, once.
  if (rest === '/early/finish' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if (!canFinish) return fail('not_found', 404)
    if (typeof body.order !== 'string' || !/^[A-Z0-9]{8,32}$/.test(body.order)) return fail('bad_order')
    const row = await env.DB.prepare("SELECT yen, kind, letter_id FROM pass_orders WHERE order_id = ? AND item = 'early'").bind(body.order).first<{ yen: number; kind: string; letter_id: number | null }>()
    if (!row || row.letter_id == null) return fail('bad_order')
    const done = await finishPassOrder(env, body.order, `early:${id}:${row.letter_id}`, row.yen)
    const now = Date.now()
    if (done.status === 'paid') {
      // Given only while the order still waits, in one batch with marking it paid: a second call gives nothing.
      const [given] = await env.DB.batch([
        env.DB.prepare("INSERT OR IGNORE INTO early (post_id, letter_id, order_id, created_at) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM pass_orders WHERE order_id = ?3 AND status = 'created')")
          .bind(id, row.letter_id, body.order, now),
        env.DB.prepare('UPDATE pass_orders SET status = ?, capture = ?, reason = NULL, updated_at = ? WHERE order_id = ?')
          .bind(done.held ? 'held' : 'paid', done.capture, now, body.order),
      ])
      if (given.meta.changes && env.PAYPAL_ENV === 'live') sendRevenue(req, row.yen, { item: 'early', arm: earlyQuote(post.owner_hash, 0).arm, provider: 'paypal', method: row.kind ?? '', scope: row.letter_id ? 'one' : 'all' }, body.v)
      return json({ status: 'paid' })
    }
    await env.DB.prepare("UPDATE pass_orders SET status = 'failed', reason = ?, updated_at = ? WHERE order_id = ? AND status = 'created'")
      .bind(done.reason.slice(0, 60), now, body.order).run()
    return json({ status: 'failed', reason: done.reason })
  }

  // POST /api/p/:id/gacha/order — the owner starts paying for a pack of turns (`pack`: its number of turns).
  if (rest === '/gacha/order' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if (!gachaSale) return fail('not_found', 404)
    const pack = GACHA.packs.find((x) => String(x.n) === String(body.pack))
    if (!pack) return fail('bad_pack')
    // Not sold once the turns already held give every ornament still missing.
    const held = ownerGacha(await gachaOf(env, id), (await letters()).length, await shelfOf(env, id))
    if (held.missing <= held.free + held.paid) return fail('gacha_full')
    const buyer = writerHash ?? post.owner_hash
    const kind = body.kind === 'card' || body.kind === 'applepay' || body.kind === 'googlepay' ? body.kind : 'paypal'
    const tries = await env.DB.prepare(
      'SELECT SUM(writer_hash = ?1) w, COUNT(*) ip FROM pass_orders WHERE created_at > ?3 AND (writer_hash = ?1 OR ip_hash = ?2)',
    ).bind(buyer, ipHash, dayAgo()).first<{ w: number | null; ip: number }>()
    if ((tries?.w ?? 0) >= LIMITS.payTriesPerWriterPerDay || (tries?.ip ?? 0) >= LIMITS.payTriesPerIpPerDay) return fail('pay_limit', 429)
    const now = Date.now()
    const ref = randomId(14)
    const order = await createPassOrder(env, {
      ref, customId: `gacha:${id}:${pack.n}`, yen: pack.yen, kind,
      description: `新春ガチャ ${pack.n}回`, returnUrl: `${url.origin}/p/${id}`,
    })
    await env.DB.prepare(
      'INSERT OR IGNORE INTO pass_orders (order_id, ref, writer_hash, season, kind, yen, status, ip_hash, created_at, updated_at, item) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(order, ref, buyer, post.season, kind, pack.yen, 'created', ipHash, now, now, 'gacha').run()
    return json({ order })
  }

  // POST /api/p/:id/gacha/finish — after the owner approved: capture PayPal's order; the pack's turns are added, once.
  if (rest === '/gacha/finish' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if (!canFinish) return fail('not_found', 404)
    if (typeof body.order !== 'string' || !/^[A-Z0-9]{8,32}$/.test(body.order)) return fail('bad_order')
    const row = await env.DB.prepare("SELECT yen, kind FROM pass_orders WHERE order_id = ? AND item = 'gacha'").bind(body.order).first<{ yen: number; kind: string }>()
    const pack = GACHA.packs.find((x) => x.yen === row?.yen)
    if (!pack) return fail('bad_order')
    const done = await finishPassOrder(env, body.order, `gacha:${id}:${pack.n}`, pack.yen)
    const now = Date.now()
    if (done.status === 'paid') {
      // The turns are added only while the order still waits, in one batch with marking it paid: a second call adds nothing.
      const [, given] = await env.DB.batch([
        env.DB.prepare('INSERT OR IGNORE INTO gacha (post_id, created_at, updated_at) VALUES (?,?,?)').bind(id, now, now),
        env.DB.prepare("UPDATE gacha SET bought = bought + ?, updated_at = ? WHERE post_id = ? AND EXISTS (SELECT 1 FROM pass_orders WHERE order_id = ? AND status = 'created')")
          .bind(pack.n, now, id, body.order),
        env.DB.prepare('UPDATE pass_orders SET status = ?, capture = ?, reason = NULL, updated_at = ? WHERE order_id = ?')
          .bind(done.held ? 'held' : 'paid', done.capture, now, body.order),
      ])
      if (given.meta.changes && env.PAYPAL_ENV === 'live') sendRevenue(req, pack.yen, { item: 'gacha', provider: 'paypal', method: row?.kind ?? '', pack: String(pack.n) }, body.v)
      return json({ status: 'paid' })
    }
    await env.DB.prepare("UPDATE pass_orders SET status = 'failed', reason = ?, updated_at = ? WHERE order_id = ? AND status = 'created'")
      .bind(done.reason.slice(0, 60), now, body.order).run()
    return json({ status: 'failed', reason: done.reason })
  }

  // The video's container and its film page (film.ts). The key in the address is the job's own and is all that opens these.
  const fm = rest.match(/^\/film\/([a-z0-9]{18})\/(song|data|video|failed)$/)
  if (fm) {
    const row = await filmJob(env, id, fm[1])
    if (!row) return fail('not_found', 404)
    if (fm[2] === 'song' && req.method === 'GET') return (row.track && await songAudio(env, req, row.track)) || fail('not_found', 404)
    if (fm[2] === 'video' && req.method === 'PUT') return (await filmOutput(env, row, req)) ? json({ ok: true }) : fail('bad_state', 409)
    if (fm[2] === 'failed' && req.method === 'POST') {
      await filmFailed(env, row, typeof body.reason === 'string' ? body.reason : '')
      return json({ ok: true })
    }
    if (fm[2] === 'data' && req.method === 'GET') {
      // What the film shows: each sung line with its second, and the card of the letter it came from.
      const all = await letters()
      const cards = osongPicks(row).map((x) => all.find((l) => l.id === x)).filter((l): l is Letter => !!l)
      const flat = (x: string) => x.replace(/\s+/g, '')
      const from = new Map(creditsOf(row).map((c) => [flat(c.line), cards.findIndex((l) => l.id === c.letter)]))
      let lines = osongTimes(row)
      if (!lines.length) {
        // No times from the maker: the lines are spread evenly over the song, after a short opening.
        const sung = (row.lyrics ?? '').split('\n').map((x) => x.trim()).filter((x) => x && !/^\[.*\]$/.test(x))
        const secs = row.secs ?? 90
        lines = sung.map((line, i) => ({ t: Math.round((secs * 0.1 + (secs * 0.8 * i) / Math.max(1, sung.length)) * 100) / 100, line }))
      }
      return json({
        name: post.name, to: ownerCall, theme: post.theme, season: post.season, title: row.title, secs: row.secs, anon: !!row.fanon,
        lines: lines.map((l) => ({ t: l.t, line: l.line, card: from.get(flat(l.line)) ?? -1 })),
        cards: cards.map((l) => ({ from: l.from_name, sticker: l.sticker, greet: l.greet, tone: l.tone, design: l.design })),
      })
    }
    return fail('not_found', 404)
  }

  // The owner's songs after New Year. `letter`: 0 for みんなからの歌, otherwise the letter of この手紙を歌に.
  if (rest.startsWith('/osong')) {
    const lid = Number(req.method === 'GET' ? url.searchParams.get('letter') ?? 0 : body.letter ?? 0)
    if (!Number.isInteger(lid) || lid < 0) return fail('bad_letter')
    const names = async () => new Map((await letters()).map((l) => [l.id, l.from_name]))
    const shared = (t: string) =>
      /^[a-z0-9]{16}$/.test(t) ? env.DB.prepare('SELECT * FROM osongs WHERE post_id = ? AND share = ? AND paid = 1').bind(id, t).first<OsongRow>() : null

    // GET /api/p/:id/osong/shared?t= — the song as a friend with its address hears it, without the owner's key.
    if (rest === '/osong/shared' && req.method === 'GET') {
      const row = await shared(url.searchParams.get('t') ?? '')
      if (!row || row.make !== 'done') return fail('not_found', 404)
      const o = ownerOsong(row, await names())
      return json({ name: post.name, to: ownerCall, letter: row.letter_id, title: o.title, words: o.words, credits: o.credits, v: o.v, film: o.film?.v ?? null })
    }
    // GET /api/p/:id/osong/audio, /osong/film — the paid song's file and its video's. With the owner's key (`dl`: as a
    // download), or with a friend's address (`t`).
    if ((rest === '/osong/audio' || rest === '/osong/film') && req.method === 'GET') {
      const t = url.searchParams.get('t') ?? ''
      if (!t && !isOwner) return fail('forbidden', 403)
      const row = t ? await shared(t) : await osongOf(env, id, lid)
      if (!row) return fail('not_found', 404)
      const name = !t && url.searchParams.get('dl') === '1' ? (row.title ?? 'song') : undefined
      return (await (rest === '/osong/film' ? filmFile(env, req, row, name) : osongAudio(env, req, row, name))) ?? fail('not_found', 404)
    }
    // POST /api/p/:id/osong/finish — the buyer is back from Waffo's page: is the order paid? Needs no owner key (the
    // return may open in another browser than the one that holds it): the order's id is the proof. The music starts
    // here rather than at the page's next look.
    if (rest === '/osong/finish' && req.method === 'POST') {
      if (typeof body.order !== 'string' || !/^song-[a-z0-9]{20}$/.test(body.order)) return fail('bad_order')
      const own = await env.DB.prepare('SELECT post_id FROM osong_orders WHERE id = ?').bind(body.order).first<{ post_id: string }>()
      if (own?.post_id !== id) return fail('bad_order')
      const paid = await settleOsong(req, env, body.order)
      if (paid) await advanceOsong(env, id, paid.letter, ownerCall)
      return json({ paid: !!paid, letter: paid?.letter ?? null })
    }
    if (!isOwner) return fail('forbidden', 403)

    // GET /api/p/:id/osong?letter= — the song as it stands. Asking moves it on (the page asks every few seconds while it is made).
    if (rest === '/osong' && req.method === 'GET') {
      const row = await advanceOsong(env, id, lid, ownerCall)
      if (!row) return fail('not_found', 404)
      return json({ song: ownerOsong(row, await names()) })
    }

    // POST /api/p/:id/osong/make — みんなからの歌: the owner has its words written, before any payment, from `picks`
    // (opened letters, OSONG.pickMin to pickMax; chosen here when none are sent). `rewrite`: written again, from these picks or the same, while unpaid
    // (OSONG.rewrites times). `again`: what failed is tried again (a paid song of either kind too).
    if (rest === '/osong/make' && req.method === 'POST') {
      if (!osongSale) return fail('not_found', 404)
      const now = Date.now()
      const row = await osongOf(env, id, lid)
      const out = async () => json({ song: ownerOsong((await advanceOsong(env, id, lid, ownerCall))!, await names()) })
      if (body.again) {
        const r = await env.DB.prepare(
          `UPDATE osongs SET make = 'queued', lyrics = CASE WHEN reason = 'lyrics' THEN NULL ELSE lyrics END, updated_at = ?
           WHERE post_id = ? AND letter_id = ? AND make = 'failed' AND (paid = 0 OR tries < ?)`).bind(now, id, lid, OSONG.tries).run()
        if (!r.meta.changes) return fail('bad_state')
        return out()
      }
      if (lid) return fail('bad_letter')
      const read = (await letters()).filter((l) => l.opened_at)
      const opened = new Set(read.map((l) => l.id))
      // No `picks`: the letters are chosen here, so the owner goes from the last letter to the words in one tap. All
      // that have words when they are OSONG.pickMax or fewer; otherwise one a writer, the longest first.
      const picked = (): number[] | null => {
        if (body.picks === undefined) {
          const said = read.filter((l) => (l.body ?? '').trim().length >= 4)
          const seen = new Set<string>()
          const byLength = [...said].sort((a, b) => (b.body ?? '').length - (a.body ?? '').length)
          const one = byLength.filter((l) => !seen.has(l.from_name) && !!seen.add(l.from_name))
          const chosen = new Set([...one, ...byLength].slice(0, OSONG.pickMax).map((l) => l.id))
          const picks = said.filter((l) => chosen.has(l.id)).map((l) => l.id)
          return picks.length < OSONG.pickMin ? null : picks
        }
        const picks = Array.isArray(body.picks) ? [...new Set(body.picks.filter((x: unknown): x is number => Number.isInteger(x)))] : []
        return picks.length < OSONG.pickMin || picks.length > OSONG.pickMax || picks.some((x) => !opened.has(x)) ? null : picks
      }
      if (body.rewrite) {
        const picks = body.picks === undefined && !body.auto ? (row ? osongPicks(row) : null) : picked()
        if (!picks) return fail('bad_picks')
        const r = await env.DB.prepare(
          `UPDATE osongs SET make = 'queued', picks = ?, title = NULL, lyrics = NULL, credits = NULL, rewrites = rewrites + 1, updated_at = ?
           WHERE post_id = ? AND letter_id = 0 AND paid = 0 AND make = 'words' AND rewrites < ?`).bind(JSON.stringify(picks), now, id, OSONG.rewrites).run()
        if (!r.meta.changes) return fail('bad_state')
        return out()
      }
      if (row) return json({ song: ownerOsong(row, await names()) })
      const picks = picked()
      if (!picks) return fail('bad_picks')
      await env.DB.prepare("INSERT OR IGNORE INTO osongs (post_id, letter_id, picks, make, created_at, updated_at) VALUES (?,0,?,'queued',?,?)")
        .bind(id, JSON.stringify(picks), now, now).run()
      return out()
    }

    // POST /api/p/:id/osong/film — the owner has the video they paid for drawn again: after it failed, or with the
    // friends' names off or on (`anon`).
    if (rest === '/osong/film' && req.method === 'POST') {
      const r = await env.DB.prepare(
        `UPDATE osongs SET fstate = 'queued', fanon = ?, updated_at = ? WHERE post_id = ? AND letter_id = 0 AND paid = 1 AND film = 1 AND fstate IN ('failed', 'done') AND ftries < ?`,
      ).bind(body.anon ? 1 : 0, Date.now(), id, OSONG.filmTries).run()
      if (!r.meta.changes) return fail('bad_state')
      return json({ song: ownerOsong((await advanceOsong(env, id, 0, ownerCall))!, await names()) })
    }

    // POST /api/p/:id/osong/order — the owner starts paying: opens Waffo's pay page and answers with its address. What is bought (osong_orders.item):
    // `osong` the song (みんなからの歌 whose words are written, or この手紙を歌に of an opened letter), `osong+film` the
    // song with its video (`film`), `film` the video of a song already paid for.
    if (rest === '/osong/order' && req.method === 'POST') {
      if (!osongSale) return fail('not_found', 404)
      const row = await osongOf(env, id, lid)
      const wantFilm = !lid && !!body.film && filmOn(env)
      let item: 'osong' | 'osong+film' | 'film'
      if (row?.paid) {
        if (!wantFilm || row.film) return json({ pass: true })
        item = 'film'
      } else if (lid) {
        const one = (await letters()).find((l) => l.id === lid && l.opened_at)
        if (!one) return fail('bad_letter')
        // Scanned before the payment, so that nobody pays for a song that may not be made. Scanned again when it is.
        if (!(await scanText(env, `${ownerCall}\n${one.from_name}\n${one.body ?? ''}`)).ok) return fail('unsafe')
        item = 'osong'
      } else {
        if (!row || (row.make !== 'words' && !(row.make === 'failed' && row.lyrics))) return fail('bad_state')
        item = wantFilm ? 'osong+film' : 'osong'
      }
      const yen = item === 'film' ? quote.film : (lid ? quote.one : quote.all) + (item === 'osong+film' ? quote.film : 0)
      const cents = yenToCents(env, yen)
      if (cents === null) return fail('not_found', 404)
      const tries = await env.DB.prepare('SELECT SUM(post_id = ?1) p, COUNT(*) ip FROM osong_orders WHERE created_at > ?3 AND (post_id = ?1 OR ip_hash = ?2)')
        .bind(id, ipHash, dayAgo()).first<{ p: number | null; ip: number }>()
      if ((tries?.p ?? 0) >= 30 || (tries?.ip ?? 0) >= 30) return fail('pay_limit', 429)
      const now = Date.now()
      const order = `song-${randomId(20)}`
      const vid = typeof body.v === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(body.v) ? body.v : null
      await env.DB.prepare('INSERT INTO osong_orders (id, post_id, letter_id, item, yen, film_yen, cents, arm, status, vid, ip_hash, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(order, id, lid, item, yen, item === 'osong+film' ? quote.film : null, cents, quote.arm, 'created', vid, ipHash, now, now).run()
      const checkout = await albumCheckout(env, {
        order, post: id, cents, country: req.headers.get('cf-ipcountry') ?? '',
        product: item === 'film' ? WAFFO_SONG_PRODUCTS.film : lid ? WAFFO_SONG_PRODUCTS.one : item === 'osong+film' ? WAFFO_SONG_PRODUCTS.both : WAFFO_SONG_PRODUCTS.all,
        returnUrl: `${url.origin}/p/${id}?song=${order}`,
      })
      return json({ url: checkout })
    }

    return fail('not_found', 404)
  }

  // POST /api/p/:id/special/make — after New Year the owner of a special card picks the letters (opened ones,
  // SPECIAL.pickMin to pickMax) that its song and lines are made from. Once: a song that failed is made again from the
  // same letters (`again`).
  if (rest === '/special/make' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    const row = await specialRow()
    if (row?.status !== 'paid') return fail('not_found', 404)
    if (!isUnlocked(post.season)) return fail('locked')
    if (!songOn(env)) return fail('song_off', 503)
    const now = Date.now()
    if (body.again) {
      const r = await env.DB.prepare(
        `UPDATE specials SET make = 'queued', lyrics = CASE WHEN reason = 'lyrics' THEN NULL ELSE lyrics END, updated_at = ?
         WHERE post_id = ? AND make = 'failed' AND tries < ?`).bind(now, id, SPECIAL.tries).run()
      if (!r.meta.changes) return fail('bad_state')
      return json({ made: ownerSpecial(await specialRow()) })
    }
    if (row.make) return fail('bad_state')
    const want = Array.isArray(body.picks) ? [...new Set(body.picks.filter((x: unknown): x is number => Number.isInteger(x)))] : []
    if (want.length < SPECIAL.pickMin || want.length > SPECIAL.pickMax) return fail('bad_picks')
    const opened = new Set((await letters()).filter((l) => l.opened_at).map((l) => l.id))
    if (want.some((x) => !opened.has(x))) return fail('bad_picks')
    const r = await env.DB.prepare("UPDATE specials SET picks = ?, make = 'queued', updated_at = ? WHERE post_id = ? AND make IS NULL").bind(JSON.stringify(want), now, id).run()
    if (!r.meta.changes) return fail('bad_state')
    return json({ made: ownerSpecial(await specialRow()) })
  }

  // GET /api/p/:id/special — the special card's song as it stands, for the owner. Asking moves it on (the page asks
  // every few seconds while it is made). With it, the lines of the picked letters that may stand on the card.
  if (rest === '/special' && req.method === 'GET') {
    if (!isOwner) return fail('forbidden', 403)
    const row = await advanceSpecial(env, id, ownerCall)
    if (row?.status !== 'paid') return fail('not_found', 404)
    const picked = await pickedLetters(env, id, picksOf(row))
    return json({ made: ownerSpecial(row), choices: picked.map((l) => ({ letter: l.id, from: l.from, lines: cardLines(l.body) })) })
  }

  // POST /api/p/:id/special/lines — the owner changes the lines on the card: each from one of the picked letters, word
  // for word (a part of it that fits a slip), at most SPECIAL.lines, one a letter. An empty list takes them all off.
  if (rest === '/special/lines' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    const row = await specialRow()
    if (row?.status !== 'paid' || !row.make) return fail('not_found', 404)
    if (!Array.isArray(body.lines) || body.lines.length > SPECIAL.lines) return fail('bad_lines')
    const kept = keepLines(body.lines, await pickedLetters(env, id, picksOf(row)))
    if (kept.length !== body.lines.length) return fail('bad_lines')
    await env.DB.prepare('UPDATE specials SET lines = ?, updated_at = ? WHERE post_id = ?').bind(JSON.stringify(kept), Date.now(), id).run()
    return json({ ok: true, lines: kept })
  }

  // GET /api/p/:id/special/song — the special card's song, for the owner.
  if (rest === '/special/song' && req.method === 'GET') {
    if (!isOwner) return fail('forbidden', 403)
    const row = await specialRow()
    if (row?.make !== 'done' || !row.track) return fail('not_found', 404)
    return (await songAudio(env, req, row.track)) ?? fail('not_found', 404)
  }

  // POST /api/p/:id/omamori/order — a writer starts paying for a charm on their letter: the kind is kept with the letter
  // and PayPal's order is made. One charm per letter.
  if (rest === '/omamori/order' && req.method === 'POST') {
    if (!charmSale) return fail('not_found', 404)
    const lid = await myLetterId()
    if (!lid) return fail('bad_writer')
    const charm = omamoriKind(body.charm)
    if (!charm) return fail('bad_charm')
    const grade = omamoriGradeById(body.grade)
    const have = await env.DB.prepare('SELECT status FROM omamori WHERE letter_id = ?').bind(lid).first<{ status: string }>()
    if (have && have.status !== 'unpaid') return json({ pass: true })
    const kind = body.kind === 'card' || body.kind === 'applepay' || body.kind === 'googlepay' ? body.kind : 'paypal'
    const tries = await env.DB.prepare(
      'SELECT SUM(writer_hash = ?1) w, COUNT(*) ip FROM pass_orders WHERE created_at > ?3 AND (writer_hash = ?1 OR ip_hash = ?2)',
    ).bind(writerHash, ipHash, dayAgo()).first<{ w: number | null; ip: number }>()
    if ((tries?.w ?? 0) >= LIMITS.payTriesPerWriterPerDay || (tries?.ip ?? 0) >= LIMITS.payTriesPerIpPerDay) return fail('pay_limit', 429)
    const now = Date.now()
    await env.DB.prepare(
      `INSERT INTO omamori (letter_id, post_id, writer_hash, kind, grade, status, created_at, updated_at) VALUES (?,?,?,?,?,'unpaid',?,?)
       ON CONFLICT (letter_id) DO UPDATE SET kind = excluded.kind, grade = excluded.grade, updated_at = excluded.updated_at WHERE status = 'unpaid'`,
    ).bind(lid, id, writerHash, charm.id, grade.id, now, now).run()
    const ref = randomId(14)
    const yen = charmYen(grade.id, body.price)
    // The kind is part of what the order is for, so a payment can only give the charm it was made for.
    const order = await createPassOrder(env, {
      ref, customId: `omamori:${lid}:${charm.id}:${writerHash}`, yen, kind,
      description: `お守り ${post.season}`, returnUrl: `${url.origin}/p/${id}`,
    })
    await env.DB.prepare(
      'INSERT OR IGNORE INTO pass_orders (order_id, ref, writer_hash, season, kind, yen, status, ip_hash, created_at, updated_at, item, letter_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
    ).bind(order, ref, writerHash, post.season, kind, yen, 'created', ipHash, now, now, 'omamori', lid).run()
    return json({ order })
  }

  // POST /api/p/:id/omamori/finish — after the buyer approved: capture PayPal's order; the charm then hangs on the
  // letter. The order must be for this writer's letter and the kind it names.
  if (rest === '/omamori/finish' && req.method === 'POST') {
    if (!canFinish) return fail('not_found', 404)
    const lid = await myLetterId()
    if (!lid) return fail('bad_writer')
    if (typeof body.order !== 'string' || !/^[A-Z0-9]{8,32}$/.test(body.order)) return fail('bad_order')
    const charm = omamoriKind(body.charm)
    if (!charm) return fail('bad_charm')
    // The grade is bound by the amount: PayPal's order must be for exactly this grade's price.
    const grade = omamoriGradeById(body.grade)
    const yen = charmYen(grade.id, body.price)
    const done = await finishPassOrder(env, body.order, `omamori:${lid}:${charm.id}:${writerHash}`, yen)
    const now = Date.now()
    if (done.status === 'paid') {
      const [given] = await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO omamori (letter_id, post_id, writer_hash, kind, grade, status, created_at, updated_at) VALUES (?,?,?,?,?,'paid',?,?)
           ON CONFLICT (letter_id) DO UPDATE SET kind = excluded.kind, grade = excluded.grade, status = 'paid', updated_at = excluded.updated_at WHERE status = 'unpaid'`,
        ).bind(lid, id, writerHash, charm.id, grade.id, now, now),
        env.DB.prepare('UPDATE pass_orders SET status = ?, capture = ?, reason = NULL, updated_at = ? WHERE order_id = ?')
          .bind(done.held ? 'held' : 'paid', done.capture, now, body.order),
      ])
      if (given.meta.changes && env.PAYPAL_ENV === 'live') {
        const o = await env.DB.prepare('SELECT kind FROM pass_orders WHERE order_id = ?').bind(body.order).first<{ kind: string }>()
        sendRevenue(req, yen, { item: 'omamori', charm: charm.id, grade: grade.id, provider: 'paypal', method: o?.kind ?? '' }, body.v)
      }
      return json({ status: 'paid' })
    }
    await env.DB.prepare("UPDATE pass_orders SET status = 'failed', reason = ?, updated_at = ? WHERE order_id = ? AND status = 'created'")
      .bind(done.reason.slice(0, 60), now, body.order).run()
    return json({ status: 'failed', reason: done.reason })
  }

  // GET /api/p/:id/song — the writer's song as it stands. Asking moves a paid song on: the words are written, the music
  // is started, and when it is ready both versions are kept. The page asks every few seconds while it is being made.
  if (rest === '/song' && req.method === 'GET') {
    const lid = await myLetterId()
    if (!lid) return fail('bad_writer')
    return json({ song: writerSong(await advanceSong(env, lid, post.name.trim().replace(/のあけおめポスト$/, '') || post.name)) })
  }

  // POST /api/p/:id/song/retry — a paid song that failed is made again (SONG.tries runs in all). Words the music maker
  // refused are written anew; otherwise the same words are sung.
  if (rest === '/song/retry' && req.method === 'POST') {
    const lid = await myLetterId()
    if (!lid) return fail('bad_writer')
    await env.DB.prepare(
      `UPDATE songs SET status = 'paid', lyrics = CASE WHEN reason = 'lyrics' THEN NULL ELSE lyrics END, updated_at = ?
       WHERE letter_id = ? AND status = 'failed' AND tries < ?`,
    ).bind(Date.now(), lid, SONG.tries).run()
    return json({ song: writerSong(await env.DB.prepare('SELECT * FROM songs WHERE letter_id = ?').bind(lid).first<SongRow>()) })
  }

  // GET /api/p/:id/letters/:lid/song/:n — version 1 or 2 of a letter's song, for the owner once the letter is opened,
  // or for its writer.
  const aud = rest.match(/^\/letters\/(\d{1,10})\/song\/([12])$/)
  if (aud && req.method === 'GET') {
    const l = await env.DB.prepare(
      "SELECT l.writer_hash, l.opened_at, s.track1, s.track2 FROM letters l JOIN songs s ON s.letter_id = l.id AND s.status = 'done' WHERE l.post_id = ? AND l.id = ?",
    ).bind(id, Number(aud[1])).first<{ writer_hash: string; opened_at: number | null; track1: string | null; track2: string | null }>()
    const key = aud[2] === '1' ? l?.track1 : l?.track2
    if (!l || !key) return fail('not_found', 404)
    if (!((isOwner && l.opened_at) || (writerHash && l.writer_hash === writerHash))) return fail('forbidden', 403)
    return (await songAudio(env, req, key)) ?? fail('not_found', 404)
  }

  // POST /api/p/:id/claim — the friend a post was made for receives it: the post gets a new owner key, which only they
  // hold, and the link's key stops working. The sender cannot receive their own gift.
  if (rest === '/claim' && req.method === 'POST') {
    if (!post.gift_hash) return fail('gift_gone', 409)
    if (writerHash && writerHash === post.gift_writer) return fail('own_gift', 403)
    if (!keyOk(body.g) || (await sha(`g:${body.g}`)) !== post.gift_hash) return fail('bad_gift', 403)
    const name = clean(body.name, LIMITS.name) || post.name
    if (hasContactOrLink(name)) return fail('no_links')
    const ownerKey = randomId(24)
    const r = await env.DB.prepare('UPDATE posts SET owner_hash = ?, name = ?, gift_hash = NULL, made_in = ? WHERE id = ? AND gift_hash = ?')
      .bind(await sha(ownerKey), name, madeInOf(req.headers.get('user-agent') ?? ''), id, post.gift_hash).run()
    return r.meta.changes ? json({ ownerKey, name }) : fail('gift_gone', 409)
  }

  // POST /api/p/:id/kanji — a visitor chooses (or changes) the character for the owner's year.
  // POST /api/p/:id/cheer — a visitor cheers the owner's wish. One of each per visitor.
  if ((rest === '/kanji' || rest === '/cheer') && req.method === 'POST') {
    if (!writerHash) return fail('bad_writer')
    if (isOwner) return fail('own_post', 403)
    const kind = rest.slice(1)
    if (kind === 'kanji' && !isKanji(body.kanji)) return fail('bad_kanji')
    if (kind === 'cheer' && !post.wish) return fail('bad_tap')
    const recent = await env.DB.prepare('SELECT COUNT(*) n FROM taps WHERE ip_hash = ? AND created_at > ?')
      .bind(ipHash, dayAgo()).first<{ n: number }>()
    if ((recent?.n ?? 0) >= LIMITS.tapsPerIpPerDay) return fail('limit', 429)
    await env.DB.prepare(
      `INSERT INTO taps (post_id, writer_hash, kind, value, ip_hash, created_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT (post_id, writer_hash, kind) DO UPDATE SET value = excluded.value`,
    ).bind(id, writerHash, kind, kind === 'kanji' ? body.kanji : '', ipHash, Date.now()).run()
    return json({ ok: true })
  }

  // PUT /api/p/:id/letter/image — the writer attaches one picture to their sealed letter (or replaces it).
  if (rest === '/letter/image' && req.method === 'PUT') {
    if (!writerHash) return fail('bad_writer')
    const letter = await env.DB.prepare('SELECT id, opened_at, image FROM letters WHERE post_id = ? AND writer_hash = ?')
      .bind(id, writerHash).first<{ id: number; opened_at: number | null; image: string | null }>()
    if (!letter) return fail('not_found', 404)
    if (letter.opened_at) return fail('already_opened', 409)
    if (Number(req.headers.get('content-length') || 0) > LIMITS.imageBytes) return fail('image_too_big', 413)
    const blocked = await env.DB.prepare('SELECT 1 FROM blocked WHERE ip_hash = ?').bind(ipHash).first()
    if (blocked) return fail('image_blocked', 403)
    const counts = await env.DB.prepare(
      'SELECT SUM(created_at > ?) hour, COUNT(*) day FROM uploads WHERE ip_hash = ? AND created_at > ?',
    ).bind(Date.now() - 3600_000, ipHash, dayAgo()).first<{ hour: number | null; day: number }>()
    if ((counts?.hour ?? 0) >= LIMITS.imagesPerIpPerHour || (counts?.day ?? 0) >= LIMITS.imagesPerIpPerDay) {
      return fail('image_limit', 429)
    }
    const bytes = new Uint8Array(await req.arrayBuffer())
    if (bytes.length > LIMITS.imageBytes) return fail('image_too_big', 413)
    const type = sniff(bytes)
    if (!type) return fail('image_type')
    const stripped = stripMetadata(bytes, type)
    if (!stripped) return fail('image_type')
    const key = `img/${id}/${letter.id}-${randomId(10)}`
    await env.IMAGES.put(key, stripped, { httpMetadata: { contentType: type } })
    const r = await env.DB.prepare('UPDATE letters SET image = ?, image_type = ?, updated_at = ? WHERE id = ? AND opened_at IS NULL')
      .bind(key, type, Date.now(), letter.id).run()
    await env.DB.prepare('INSERT INTO uploads (ip_hash, created_at) VALUES (?,?)').bind(ipHash, Date.now()).run()
    if (!r.meta.changes) {
      await env.IMAGES.delete(key)
      return fail('already_opened', 409)
    }
    await dropImages(env, [letter.image])
    return json({ ok: true, image: imageVersion(key) })
  }

  // DELETE /api/p/:id/letter/image — the writer takes the picture off their sealed letter.
  if (rest === '/letter/image' && req.method === 'DELETE') {
    if (!writerHash) return fail('bad_writer')
    const letter = await env.DB.prepare('SELECT id, image FROM letters WHERE post_id = ? AND writer_hash = ? AND opened_at IS NULL')
      .bind(id, writerHash).first<{ id: number; image: string | null }>()
    if (!letter) return fail('cannot_delete', 409)
    await env.DB.prepare('UPDATE letters SET image = NULL, image_type = NULL, updated_at = ? WHERE id = ?').bind(Date.now(), letter.id).run()
    await dropImages(env, [letter.image])
    return json({ ok: true })
  }

  // GET /api/p/:id/letters/:lid/image — the picture, for the owner once the letter is opened, or for its writer.
  const img = rest.match(/^\/letters\/(\d{1,10})\/image$/)
  if (img && req.method === 'GET') {
    const l = await env.DB.prepare('SELECT image, writer_hash, opened_at FROM letters WHERE post_id = ? AND id = ?')
      .bind(id, Number(img[1])).first<{ image: string | null; writer_hash: string; opened_at: number | null }>()
    if (!l?.image) return fail('not_found', 404)
    if (!((isOwner && l.opened_at) || (writerHash && l.writer_hash === writerHash))) return fail('forbidden', 403)
    const obj = await env.IMAGES.get(l.image)
    return obj ? imageResponse(obj) : fail('not_found', 404)
  }

  // POST /api/p/:id/letters/:lid/report — the owner reports a letter: it leaves the post, and a copy waits for review.
  const rep = rest.match(/^\/letters\/(\d{1,10})\/report$/)
  if (rep && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if (!isReportReason(body.reason)) return fail('bad_reason')
    const lid = Number(rep[1])
    const l = await env.DB.prepare('SELECT id, from_name, body, image, image_type, ip_hash FROM letters WHERE post_id = ? AND id = ?')
      .bind(id, lid).first<{ id: number; from_name: string; body: string; image: string | null; image_type: string | null; ip_hash: string }>()
    if (!l) return fail('not_found', 404)
    let evidence: string | null = null
    if (l.image) {
      const obj = await env.IMAGES.get(l.image)
      if (obj) {
        evidence = `reports/${id}-${l.id}-${randomId(10)}`
        await env.IMAGES.put(evidence, await obj.arrayBuffer(), { httpMetadata: { contentType: l.image_type || 'application/octet-stream' } })
      }
    }
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO letter_reports (post_id, letter_id, from_name, body, image, image_type, writer_ip, reason, note, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
      ).bind(id, l.id, l.from_name, l.body, evidence, l.image_type, l.ip_hash, body.reason, clean(body.note, 300), Date.now()),
      env.DB.prepare('DELETE FROM letters WHERE id = ?').bind(l.id),
    ])
    await dropImages(env, [l.image])
    await dropExtras(env, { letter: l.id })
    return json({ ok: true })
  }

  // POST /api/p/:id/reply-post — a writer tells the owner about their own post, so the owner can write back.
  // Needs the writer's key for the letter here and the owner key of the post being shared.
  if (rest === '/reply-post' && req.method === 'POST') {
    if (!writerHash) return fail('bad_writer')
    const target = typeof body.post === 'string' && /^[a-z0-9]{8}$/.test(body.post) ? body.post : null
    if (!target || target === id || !keyOk(body.postKey)) return fail('bad_post')
    const tp = await env.DB.prepare('SELECT owner_hash, hidden FROM posts WHERE id = ?').bind(target).first<{ owner_hash: string; hidden: number }>()
    if (!tp || tp.hidden || tp.owner_hash !== (await sha(body.postKey))) return fail('forbidden', 403)
    const r = await env.DB.prepare('UPDATE letters SET reply_post = ? WHERE post_id = ? AND writer_hash = ?')
      .bind(target, id, writerHash).run()
    return r.meta.changes ? json({ ok: true }) : fail('not_found', 404)
  }

  // DELETE /api/p/:id/letters/:lid — the writer takes back their letter (also after it was opened), or the owner removes any.
  const del = rest.match(/^\/letters\/(\d{1,10})$/)
  if (del && req.method === 'DELETE') {
    const lid = Number(del[1])
    if (isOwner) {
      const gone = await env.DB.prepare('DELETE FROM letters WHERE post_id = ? AND id = ? RETURNING image').bind(id, lid).first<{ image: string | null }>()
      await dropImages(env, [gone?.image])
      await dropExtras(env, { letter: lid })
      return json({ ok: true })
    }
    if (!writerHash) return fail('forbidden', 403)
    const gone = await env.DB.prepare(
      'DELETE FROM letters WHERE post_id = ? AND id = ? AND writer_hash = ? RETURNING image',
    ).bind(id, lid, writerHash).first<{ image: string | null }>()
    if (!gone) return fail('not_found', 404)
    await dropImages(env, [gone.image])
    await dropExtras(env, { letter: lid })
    return json({ ok: true })
  }

  // POST /api/p/:id/open — the owner opens one letter, from 00:00 on New Year's Day (Japan time).
  if (rest === '/open' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    const lid = Number(body.letter)
    if (!Number.isInteger(lid) || lid <= 0) return fail('bad_letter')
    // Before New Year only a letter the owner paid to read early (早めに読む): that one, or every letter of the post.
    if (!unlocked && !(await env.DB.prepare('SELECT 1 FROM early WHERE post_id = ? AND letter_id IN (0, ?)').bind(id, lid).first())) return fail('too_early', 403)
    // One request to the database: see readView().
    const [, letterRes, songRes, hungRes] = await env.DB.batch([
      env.DB.prepare('UPDATE letters SET opened_at = ? WHERE post_id = ? AND id = ? AND opened_at IS NULL').bind(Date.now(), id, lid),
      env.DB.prepare('SELECT id, from_name, sticker, greet, tone, design, body, image FROM letters WHERE post_id = ? AND id = ?').bind(id, lid),
      env.DB.prepare('SELECT * FROM songs WHERE letter_id = ? AND post_id = ?').bind(lid, id),
      env.DB.prepare("SELECT kind, grade FROM omamori WHERE letter_id = ? AND post_id = ? AND status = 'paid'").bind(lid, id),
    ])
    const l = letterRes.results[0] as { id: number; from_name: string; sticker: string; greet: string | null; tone: string | null; design: string | null; body: string; image: string | null } | undefined
    if (!l) return fail('not_found', 404)
    const song = ownerSong((songRes.results[0] as SongRow | undefined) ?? null)
    const hung = hungRes.results[0] as { kind: string; grade: string } | undefined
    const omamori = hung ? omamoriCode(hung.kind, hung.grade) : null
    return json({ letter: { id: l.id, from: l.from_name, sticker: l.sticker, greet: l.greet, tone: l.tone, design: l.design, body: l.body, image: imageVersion(l.image), song, omamori } })
  }

  // POST /api/p/:id/settings — the owner stops or reopens new letters (`closed`), changes the post's look (`theme`) or its name (`name`), writes the wish (`wish`), or takes a character off the board (`dropKanji`).
  if (rest === '/settings' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if ('closed' in body) await env.DB.prepare('UPDATE posts SET closed = ? WHERE id = ?').bind(body.closed ? 1 : 0, id).run()
    // A new name, under the same rules as a new post's.
    if ('name' in body) {
      const name = clean(body.name, LIMITS.name)
      if (!name) return fail('name_required')
      if (hasContactOrLink(name)) return fail('no_links')
      await env.DB.prepare('UPDATE posts SET name = ? WHERE id = ?').bind(name, id).run()
    }
    // A new look: the four open to all at any time, the others once enough letters have arrived.
    if ('theme' in body) {
      const needs = themeNeeds(body.theme)
      if (needs === null) return fail('bad_theme')
      if (needs > 0) {
        const have = await env.DB.prepare('SELECT COUNT(*) n FROM letters WHERE post_id = ?').bind(id).first<{ n: number }>()
        if ((have?.n ?? 0) < needs) return fail('theme_locked', 403)
      }
      await env.DB.prepare('UPDATE posts SET theme = ? WHERE id = ?').bind(body.theme, id).run()
    }
    // ことしの一字: the owner takes one character off the board, whoever chose it.
    if (typeof body.dropKanji === 'string') {
      await env.DB.prepare("DELETE FROM taps WHERE post_id = ? AND kind = 'kanji' AND value = ?").bind(id, body.dropKanji).run()
    }
    // 絵馬: the owner's wish for the year; empty takes it down. Cheers belong to the wish they were given to.
    if ('wish' in body) {
      const wish = clean(body.wish, LIMITS.wish)
      if (hasContactOrLink(wish)) return fail('no_links')
      if (wish !== (post.wish ?? '')) {
        await env.DB.batch([
          env.DB.prepare('UPDATE posts SET wish = ? WHERE id = ?').bind(wish || null, id),
          env.DB.prepare("DELETE FROM taps WHERE post_id = ? AND kind = 'cheer'").bind(id),
        ])
      }
    }
    return json({ ok: true })
  }

  // DELETE /api/p/:id — the owner deletes the post and every letter in it.
  if (rest === '' && req.method === 'DELETE') {
    if (!isOwner) return fail('forbidden', 403)
    await dropPostImages(env, id)
    await env.DB.batch([
      env.DB.prepare('DELETE FROM letters WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM reports WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM taps WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM specials WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM osongs WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM gacha WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM early WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM gacha_pulls WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id),
    ])
    return json({ ok: true })
  }

  // POST /api/p/:id/report — anyone can report a post; 5 different networks hide it.
  if (rest === '/report' && req.method === 'POST') {
    const reason = clean(body.reason, 200) || 'unspecified'
    const r = await env.DB.prepare('INSERT OR IGNORE INTO reports (post_id, ip_hash, reason, created_at) VALUES (?,?,?,?)')
      .bind(id, ipHash, reason, Date.now()).run()
    if (r.meta.changes) {
      await env.DB.prepare(
        'UPDATE posts SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= 5 THEN 1 ELSE hidden END WHERE id = ?',
      ).bind(id).run()
    }
    return json({ ok: true })
  }

  return fail('not_found', 404)
}

/**
 * Daily cron: delete, with its letters, every post whose owner has not opened it for IDLE_DAYS (a post never opened by
 * an owner counts from the day it was made). In capped batches.
 */
export async function cleanup(env: Env) {
  const now = Date.now()
  // 4 queries per post; stay well inside the per-invocation query limit.
  const BATCH = 250
  const old = await env.DB.prepare('SELECT id FROM posts WHERE COALESCE(seen_at, created_at) < ? LIMIT ?')
    .bind(now - IDLE_DAYS * 86400_000, BATCH).all<{ id: string }>()
  for (const { id } of old.results) {
    await dropPostImages(env, id)
    await env.DB.batch([
      env.DB.prepare('DELETE FROM letters WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM reports WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM taps WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM specials WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM osongs WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM gacha WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM early WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM gacha_pulls WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id),
    ])
  }
  // Upload counts only matter for a day; reviewed reports are kept 90 days.
  await env.DB.prepare('DELETE FROM uploads WHERE created_at < ?').bind(dayAgo()).run()
  const stale = await env.DB.prepare('SELECT id, image FROM letter_reports WHERE created_at < ? LIMIT 500')
    .bind(now - 90 * 86400_000).all<{ id: number; image: string | null }>()
  if (stale.results.length) {
    await dropImages(env, stale.results.map((r) => r.image))
    await env.DB.prepare(`DELETE FROM letter_reports WHERE id IN (${stale.results.map(() => '?').join(',')})`)
      .bind(...stale.results.map((r) => r.id)).run()
  }
  return old.results.length
}

/** The letter ids kept in specials.stand, or null. */
function standOf(raw: string | null | undefined): number[] | null {
  if (!raw) return null
  try {
    const a = JSON.parse(raw)
    return Array.isArray(a) && a.every((x) => Number.isInteger(x)) ? a : null
  } catch {
    return null
  }
}

/** Removes what was bought for one letter (`letter`) or for every letter of a post (`post`): songs with their files, charms. */
async function dropExtras(env: Env, by: { letter: number } | { post: string }) {
  await dropSongs(env, by)
  await env.DB.prepare(`DELETE FROM omamori WHERE ${'letter' in by ? 'letter_id' : 'post_id'} = ?`).bind('letter' in by ? by.letter : by.post).run()
}

/** Removes a post's pictures and songs from R2 (and the rows of its songs and charms). */
async function dropPostImages(env: Env, postId: string) {
  await dropExtras(env, { post: postId })
  await dropOsongs(env, postId)
  const sp = await env.DB.prepare('SELECT track FROM specials WHERE post_id = ? AND track IS NOT NULL').bind(postId).first<{ track: string }>()
  if (sp) await env.IMAGES.delete(sp.track)
  const r = await env.DB.prepare('SELECT image FROM letters WHERE post_id = ? AND image IS NOT NULL').bind(postId).all<{ image: string }>()
  await dropImages(env, r.results.map((x) => x.image))
}
