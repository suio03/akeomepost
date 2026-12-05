import { isUnlocked } from '../lib/shared'
import { ogPhase } from './ogImage'
// Share-preview tags for /p/<id>: the post's own name and letter count in the title and description.
// The image is the post's own picture (/p/<id>/og.png, see ogImage.ts); its URL names the letter count so link cards refresh.

type Env = { DB: D1Database }

async function postInfo(env: Env, id: string) {
  if (!/^[a-z0-9]{8}$/.test(id)) return null
  const post = await env.DB.prepare('SELECT id, name, season FROM posts WHERE id = ? AND hidden = 0')
    .bind(id).first<{ id: string; name: string; season: number }>()
  if (!post) return null
  const c = await env.DB.prepare('SELECT COUNT(*) n FROM letters WHERE post_id = ?').bind(id).first<{ n: number }>()
  return { ...post, count: c?.n ?? 0 }
}

export async function withShareTags(res: Response, env: Env, id: string, origin: string) {
  if (!(res.headers.get('content-type') ?? '').includes('text/html')) return res
  const info = await postInfo(env, id).catch(() => null)
  if (!info) return res
  const title = `${info.name}｜あけおめポストに年賀状を届けよう`
  const desc = isUnlocked(info.season)
    ? `元旦を過ぎても、まだ間に合います。ひとこと年賀状を書いて投函すると、すぐ持ち主に届きます。登録不要・無料。`
    : info.count > 0
      ? `いま${info.count}通の年賀状が届いています。ひとこと書いて投函すると、${info.season}年1月1日0時にポストの持ち主が開けます。登録不要・無料。`
      : `ひとこと年賀状を書いて投函しよう。${info.season}年1月1日0時まで封をしたまま届きます。登録不要・無料。`
  const url = `${origin}/p/${info.id}`
  const image = `${url}/og.png?n=${info.count}&t=${ogPhase(info.season)}`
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
