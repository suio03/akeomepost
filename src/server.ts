import handler from '@tanstack/react-start/server-entry'
import { cleanup, handleApi } from './server/api'
import { withShareTags } from './server/share'
import { reminderIcs } from './server/reminder'
import { ogImage } from './server/ogImage'

export { Renderer } from './server/film'

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url)
    if (url.hostname === 'www.akeomepost.com') {
      return Response.redirect(`https://akeomepost.com${url.pathname}${url.search}`, 301)
    }
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url)
      } catch (e) {
        console.error('api', e)
        return new Response(JSON.stringify({ error: 'server' }), { status: 500, headers: { 'content-type': 'application/json' } })
      }
    }
    const ics = url.pathname.match(/^\/p\/([a-z0-9]+)\/reminder\.ics$/)
    if (ics && request.method === 'GET') return reminderIcs(env, ics[1], url)
    const og = url.pathname.match(/^\/p\/([a-z0-9]+)\/og\.png$/)
    if (og && (request.method === 'GET' || request.method === 'HEAD')) return ogImage(env, og[1], url, ctx)
    if (url.pathname.startsWith('/assets/')) return new Response('Not found', { status: 404 })
    if (request.method === 'GET' || request.method === 'HEAD') {
      const asset = await env.ASSETS.fetch(request)
      if (asset.status !== 404) return asset
    }
    const res = await handler.fetch(request)
    if (!url.pathname.startsWith('/p/') && !url.pathname.startsWith('/film/') && url.pathname !== '/my') return res
    const post = url.pathname.match(/^\/p\/([a-z0-9]+)$/)
    const tagged = post ? await withShareTags(res, env, post[1], url.origin, url.searchParams.has('gift')) : res
    const out = new Response(tagged.body, tagged)
    out.headers.set('X-Robots-Tag', 'noindex')
    return out
  },
  async scheduled(_c: ScheduledController, env: Env) {
    const n = await cleanup(env)
    if (n) console.log('cleanup deleted posts', n)
  },
}
