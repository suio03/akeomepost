// 新春ガチャ: the turns of a post's capsule machine and what they gave. See GACHA in ../lib/shared.
import { GACHA, gachaEarned, type GachaItem } from '../lib/shared'

type Env = { DB: D1Database }
export type GachaRow = { free_used: number; bought: number; paid_used: number }
export type Pull = { item: string; luck: number; dup: boolean; paid: boolean }

export const gachaOf = (env: Env, post: string) =>
  env.DB.prepare('SELECT free_used, bought, paid_used FROM gacha WHERE post_id = ?').bind(post).first<GachaRow>()

/** The ornaments on a post's shelf, in the order they came. */
export async function shelfOf(env: Env, post: string): Promise<string[]> {
  const r = await env.DB.prepare('SELECT item FROM gacha_pulls WHERE post_id = ? AND dup = 0 ORDER BY id').bind(post).all<{ item: string }>()
  return [...new Set(r.results.map((x) => x.item))]
}

/** What the owner sees: turns left (free, paid), the letters at which the next free one comes, and the shelf. */
export function ownerGacha(row: GachaRow | null, letters: number, shelf: string[]) {
  const free = Math.max(0, gachaEarned(letters) - (row?.free_used ?? 0))
  const paid = Math.max(0, (row?.bought ?? 0) - (row?.paid_used ?? 0))
  return { free, paid, missing: GACHA.items.length - shelf.length }
}

/** One of `from` by the weight of its rarity; `roll` is in [0, 1). */
export function draw(from: readonly GachaItem[], roll: number): GachaItem {
  const total = from.reduce((n, x) => n + GACHA.weight[x.rare], 0)
  let at = roll * total
  for (const x of from) {
    at -= GACHA.weight[x.rare]
    if (at < 0) return x
  }
  return from[from.length - 1]
}

/** A fortune (an index of GACHA.lucks) by how often each comes; `roll` is in [0, 1). */
export function drawLuck(roll: number): number {
  let at = roll * 100
  for (let i = 0; i < GACHA.lucks.length; i++) {
    at -= GACHA.lucks[i].of
    if (at < 0) return i
  }
  return GACHA.lucks.length - 1
}

const roll = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32

/**
 * One turn for `post`, which holds `letters` letters: a free turn when one is left, else a bought one; null when there
 * is none. The turn is taken in the row first, so two taps at once cannot both use the last one.
 */
export async function pull(env: Env, post: string, letters: number): Promise<Pull | null> {
  const now = Date.now()
  await env.DB.prepare('INSERT OR IGNORE INTO gacha (post_id, created_at, updated_at) VALUES (?,?,?)').bind(post, now, now).run()
  let paid = false
  const free = await env.DB.prepare('UPDATE gacha SET free_used = free_used + 1, updated_at = ? WHERE post_id = ? AND free_used < ?')
    .bind(now, post, gachaEarned(letters)).run()
  if (!free.meta.changes) {
    const bought = await env.DB.prepare('UPDATE gacha SET paid_used = paid_used + 1, updated_at = ? WHERE post_id = ? AND paid_used < bought').bind(now, post).run()
    if (!bought.meta.changes) return null
    paid = true
  }
  const have = new Set(await shelfOf(env, post))
  const missing = GACHA.items.filter((x) => !have.has(x.id))
  const item = draw(missing.length ? missing : GACHA.items, roll())
  const luck = drawLuck(roll())
  const dup = !missing.length
  await env.DB.prepare('INSERT INTO gacha_pulls (post_id, item, luck, paid, dup, created_at) VALUES (?,?,?,?,?,?)').bind(post, item.id, luck, paid ? 1 : 0, dup ? 1 : 0, now).run()
  return { item: item.id, luck, dup, paid }
}
