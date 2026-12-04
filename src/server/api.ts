import {
  LIMITS, clean, cleanBody, deleteAt, hasContactOrLink, isSticker, isTheme, isUnlocked, seasonFor, unlockAt,
} from '../lib/shared'

type Env = { DB: D1Database; IP_SALT: string }
type Post = {
  id: string; owner_hash: string; name: string; theme: string; season: number
  closed: number; hidden: number; created_at: number
}
type Letter = {
  id: number; from_name: string; sticker: string; body: string; writer_hash: string; opened_at: number | null
  reply_post: string | null
}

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
const keyOk = (k: unknown): k is string => typeof k === 'string' && /^[a-z0-9]{16,48}$/.test(k)
const dayAgo = () => Date.now() - 86400_000

export async function handleApi(req: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/^\/api/, '')
  const ip = req.headers.get('cf-connecting-ip') || '0'
  const ipHash = (await sha(`${env.IP_SALT}:${ip}`)).slice(0, 24)
  let body: Record<string, unknown> = {}
  if (req.method !== 'GET') {
    // Writes only from our own pages.
    const origin = req.headers.get('origin')
    if (origin && new URL(origin).host !== url.host) return fail('origin', 403)
    try { body = (await req.json()) as Record<string, unknown> } catch { body = {} }
  }

  // POST /api/p — open a new post.
  if (path === '/p' && req.method === 'POST') {
    const name = clean(body.name, LIMITS.name)
    if (!name) return fail('name_required')
    if (hasContactOrLink(name)) return fail('no_links')
    if (!isTheme(body.theme)) return fail('bad_theme')
    const recent = await env.DB.prepare('SELECT COUNT(*) n FROM posts WHERE ip_hash = ? AND created_at > ?')
      .bind(ipHash, dayAgo()).first<{ n: number }>()
    if ((recent?.n ?? 0) >= LIMITS.postsPerIpPerDay) return fail('limit', 429)
    const id = randomId(8)
    const ownerKey = randomId(24)
    await env.DB.prepare('INSERT INTO posts (id, owner_hash, name, theme, season, ip_hash, created_at) VALUES (?,?,?,?,?,?,?)')
      .bind(id, await sha(ownerKey), name, body.theme, seasonFor(), ipHash, Date.now()).run()
    return json({ id, ownerKey })
  }

  const m = path.match(/^\/p\/([a-z0-9]{8})(\/.*)?$/)
  if (!m) return fail('not_found', 404)
  const [, id, rest = ''] = m
  const post = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first<Post>()
  if (!post || post.hidden) return fail('not_found', 404)
  const k = req.method === 'GET' ? url.searchParams.get('k') : body.k
  const w = req.method === 'GET' ? url.searchParams.get('w') : body.w
  const isOwner = keyOk(k) && (await sha(k)) === post.owner_hash
  const writerHash = keyOk(w) ? await sha(`w:${w}`) : null
  const letters = async () =>
    (await env.DB.prepare(
      `SELECT l.id, l.from_name, l.sticker, l.body, l.writer_hash, l.opened_at,
        CASE WHEN p.hidden = 0 THEN l.reply_post END AS reply_post
       FROM letters l LEFT JOIN posts p ON p.id = l.reply_post WHERE l.post_id = ? ORDER BY l.id`)
      .bind(id).all<Letter>()).results
  const unlocked = isUnlocked(post.season)

  // GET /api/p/:id — the post as this visitor may see it. Bodies only reach the owner, and only once opened.
  if (rest === '' && req.method === 'GET') {
    const list = await letters()
    const mine = writerHash ? list.find((l) => l.writer_hash === writerHash) : undefined
    // Owner: which friends' posts this browser has already written back to.
    const replyIds = isOwner ? [...new Set(list.map((l) => l.reply_post).filter((x): x is string => !!x))] : []
    const replied = new Set<string>()
    // D1 allows 100 bound values per query.
    for (let i = 0; writerHash && i < replyIds.length; i += 90) {
      const ids = replyIds.slice(i, i + 90)
      const r = await env.DB.prepare(
        `SELECT post_id FROM letters WHERE writer_hash = ? AND post_id IN (${ids.map(() => '?').join(',')})`,
      ).bind(writerHash, ...ids).all<{ post_id: string }>()
      for (const x of r.results) replied.add(x.post_id)
    }
    return json({
      id: post.id, name: post.name, theme: post.theme, season: post.season, closed: !!post.closed, isOwner,
      unlockAt: unlockAt(post.season), deleteAt: deleteAt(post.season), now: Date.now(),
      letters: list.map((l) => ({
        id: l.id,
        from: l.from_name,
        sticker: l.sticker,
        mine: l === mine,
        opened: !!l.opened_at,
        body: isOwner && l.opened_at ? l.body : null,
        replyPost: isOwner ? l.reply_post : null,
        replied: isOwner && !!l.reply_post && replied.has(l.reply_post),
      })),
      myLetter: mine
        ? { id: mine.id, from: mine.from_name, sticker: mine.sticker, body: mine.body, opened: !!mine.opened_at, replyPost: mine.reply_post }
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
    const existing = await env.DB.prepare('SELECT id, opened_at FROM letters WHERE post_id = ? AND writer_hash = ?')
      .bind(id, writerHash).first<{ id: number; opened_at: number | null }>()
    if (existing) {
      if (existing.opened_at) return fail('already_opened', 409)
      await env.DB.prepare('UPDATE letters SET from_name = ?, sticker = ?, body = ?, updated_at = ? WHERE id = ? AND opened_at IS NULL')
        .bind(from, body.sticker, text, Date.now(), existing.id).run()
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
      'INSERT OR IGNORE INTO letters (post_id, from_name, sticker, body, writer_hash, ip_hash, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)',
    ).bind(id, from, body.sticker, text, writerHash, ipHash, now, now).run()
    if (!r.meta.changes) return fail('already_written', 409)
    return json({ ok: true, id: r.meta.last_row_id })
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

  // DELETE /api/p/:id/letters/:lid — the writer takes back a sealed letter, or the owner removes any.
  const del = rest.match(/^\/letters\/(\d{1,10})$/)
  if (del && req.method === 'DELETE') {
    const lid = Number(del[1])
    if (isOwner) {
      await env.DB.prepare('DELETE FROM letters WHERE post_id = ? AND id = ?').bind(id, lid).run()
      return json({ ok: true })
    }
    if (!writerHash) return fail('forbidden', 403)
    const r = await env.DB.prepare('DELETE FROM letters WHERE post_id = ? AND id = ? AND writer_hash = ? AND opened_at IS NULL')
      .bind(id, lid, writerHash).run()
    return r.meta.changes ? json({ ok: true }) : fail('cannot_delete', 409)
  }

  // POST /api/p/:id/open — the owner opens one letter, from 00:00 on New Year's Day (Japan time).
  if (rest === '/open' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    if (!unlocked) return fail('too_early', 403)
    const lid = Number(body.letter)
    if (!Number.isInteger(lid)) return fail('bad_letter')
    await env.DB.prepare('UPDATE letters SET opened_at = ? WHERE post_id = ? AND id = ? AND opened_at IS NULL')
      .bind(Date.now(), id, lid).run()
    const l = await env.DB.prepare('SELECT id, from_name, sticker, body FROM letters WHERE post_id = ? AND id = ?')
      .bind(id, lid).first<{ id: number; from_name: string; sticker: string; body: string }>()
    if (!l) return fail('not_found', 404)
    return json({ letter: { id: l.id, from: l.from_name, sticker: l.sticker, body: l.body } })
  }

  // POST /api/p/:id/settings — the owner stops or reopens new letters.
  if (rest === '/settings' && req.method === 'POST') {
    if (!isOwner) return fail('forbidden', 403)
    await env.DB.prepare('UPDATE posts SET closed = ? WHERE id = ?').bind(body.closed ? 1 : 0, id).run()
    return json({ ok: true })
  }

  // DELETE /api/p/:id — the owner deletes the post and every letter in it.
  if (rest === '' && req.method === 'DELETE') {
    if (!isOwner) return fail('forbidden', 403)
    await env.DB.batch([
      env.DB.prepare('DELETE FROM letters WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM reports WHERE post_id = ?').bind(id),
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

/** Daily cron: from February 1 (Japan time) of a post's New Year, delete it with its letters, in capped batches. */
export async function cleanup(env: Env) {
  const now = Date.now()
  // Newest season already past its deletion date.
  let cutoff = seasonFor(now)
  while (deleteAt(cutoff) > now) cutoff--
  // 3 queries per post; stay well inside the per-invocation query limit.
  const BATCH = 250
  const old = await env.DB.prepare('SELECT id FROM posts WHERE season <= ? LIMIT ?').bind(cutoff, BATCH).all<{ id: string }>()
  for (const { id } of old.results) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM letters WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM reports WHERE post_id = ?').bind(id),
      env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id),
    ])
  }
  return old.results.length
}
