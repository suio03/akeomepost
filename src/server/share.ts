import { isUnlocked } from '../lib/shared'
import { ogName, ogPhase } from './ogImage'
// Share-preview tags for /p/<id>: the post's own name and letter count in the title and description.
// The image is the post's own picture (/p/<id>/og.png, see ogImage.ts); its URL names the letter count and marks the name so link cards refresh.

type Env = { DB: D1Database }

async function postInfo(env: Env, id: string) {
  if (!/^[a-z0-9]{8}$/.test(id)) return null
  // One request to the database for all of it: see readView() in api.ts.
  // `from`: for a post still waiting for the friend it was made for, who the first letter is from, for the link card the friend sees.
  const post = await env.DB.prepare(
    `SELECT p.id, p.name, p.season, p.gift_hash, (SELECT COUNT(*) FROM letters WHERE post_id = p.id) AS n,
      CASE WHEN p.gift_hash IS NOT NULL THEN (SELECT from_name FROM letters WHERE post_id = p.id ORDER BY id LIMIT 1) END AS first_from
     FROM posts p WHERE p.id = ? AND p.hidden = 0`,
  ).bind(id).first<{ id: string; name: string; season: number; gift_hash: string | null; n: number; first_from: string | null }>()
  if (!post) return null
  return { id: post.id, name: post.name, season: post.season, count: post.n, waiting: !!post.gift_hash, from: post.first_from }
}

/** `gift`: the link is the one a sender gives the friend a post was made for (先に出す年賀状), so the card speaks to the receiver. */
export async function withShareTags(res: Response, env: Env, id: string, origin: string, gift = false) {
  if (!(res.headers.get('content-type') ?? '').includes('text/html')) return res
  const info = await postInfo(env, id).catch(() => null)
  if (!info) return res
  const forReceiver = gift && info.waiting
  const title = forReceiver
    ? `${info.from ? `${info.from}さんから、` : ''}年賀状が届いています｜あけおめポスト`
    : `${info.name}｜あけおめポストに年賀状を届けよう`
  const desc = forReceiver
    ? isUnlocked(info.season)
      ? 'あなたあての年賀状です。受け取ると、すぐに開けられます。登録不要・無料。'
      : `あなたあての年賀状です。${info.season}年1月1日0時に開けられます。リンクを開いて受け取ってね。登録不要・無料。`
    : isUnlocked(info.season)
    ? `元旦を過ぎても、まだ間に合います。ひとこと年賀状を書いて投函すると、すぐ持ち主に届きます。登録不要・無料。`
    : info.count > 0
      ? `いま${info.count}通の年賀状が届いています。ひとこと書いて投函すると、${info.season}年1月1日0時にポストの持ち主が開けます。登録不要・無料。`
      : `ひとこと年賀状を書いて投函しよう。${info.season}年1月1日0時まで封をしたまま届きます。登録不要・無料。`
  const url = `${origin}/p/${info.id}`
  const image = `${url}/og.png?n=${info.count}&t=${ogPhase(info.season)}&h=${ogName(info.name)}`
  const content: Record<string, string> = {
    'og:title': title, 'og:description': desc, 'og:url': url, description: desc,
    'og:image': image, 'og:image:alt': `${info.name}のあけおめポスト`,
  }
  return new HTMLRewriter()
    .on('title', { element: (e) => { e.setInnerContent(title) } })
    .on('meta', {
      element: (e) => {
        const k = e.getAttribute('property') ?? e.getAttribute('name') ?? ''
        if (k in content) e.setAttribute('content', content[k])
      },
    })
    .transform(res)
}
