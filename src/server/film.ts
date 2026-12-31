import { Container } from '@cloudflare/containers'
import { waitUntil } from 'cloudflare:workers'
import { OSONG } from '../lib/shared'
import type { OsongRow } from './osong'
import { songAudio, type SongEnv } from './song'

// The video of みんなからの歌 (9:16 mp4), made by our own container (render/): headless Chrome opens the film page
// (/film/<post>?k=<key>, src/routes/film.$id.tsx), sets it to each 1/30 s in turn and photographs it, and ffmpeg
// joins the pictures with the song. The same way as deartape's Renderer (deartape/server/src/server/render.ts).
//
// The Worker starts one container per job. The container comes back for the song and puts the finished file, under
// /api/p/<post>/film/<key>/…: the key is random, made for this one job, and is all that opens those addresses and the
// film page. Where the job stands is kept on the song's row (osongs.fstate, fkey, fat, ffile).

export type FilmEnv = SongEnv & {
  RENDERER?: DurableObjectNamespace<Renderer>
  /** A render server run by hand (`node render/server.mjs`, or the image in Docker), for local work. */
  RENDER_URL?: string
  /** How the render server reaches this Worker, when not at akeomepost.com (local work). */
  RENDER_HOME?: string
}

/** A song of a minute and a half takes about three minutes; past this the job is taken for dead. */
const MINUTES = 20
/** Time for the container to come up before "it doesn't know the job" means the job is lost. */
const STARTING_SECONDS = 150
const HOME = 'https://akeomepost.com'

type Progress = { state: 'working' | 'done' | 'failed' | 'unknown'; step?: string; done?: number; total?: number; reason?: string }

export class Renderer extends Container {
  defaultPort = 8080
  sleepAfter = '5m'

  /** Bring the container up and hand it the job. */
  async begin(body: string) {
    await this.startAndWaitForPorts()
    const res = await this.containerFetch('http://container/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body })
    if (!res.ok) throw new Error(`start ${res.status}`)
  }

  /** How far along it is. Never starts a container that has stopped: a finished one stays finished. */
  async progress(name: string): Promise<Progress> {
    if (!this.ctx.container?.running) return { state: 'unknown' }
    return this.containerFetch(`http://container/status?id=${encodeURIComponent(name)}`)
      .then((r) => r.json<Progress>())
      .catch(() => ({ state: 'unknown' as const }))
  }

  // Nobody may be watching, and the container talks to the Worker, not through here: keep it up while it works.
  // Once the job is over it is killed outright, so it stops costing.
  override async onActivityExpired() {
    if (!this.ctx.container?.running) return
    const status = await this.containerFetch('http://container/')
      .then((r) => r.json<{ working: number }>())
      .catch(() => null)
    if (status?.working) this.renewActivityTimeout()
    else await this.destroy()
  }
}

export const filmOn = (env: FilmEnv) => !!(env.RENDER_URL || env.RENDERER)
const local = (env: FilmEnv) => env.RENDER_URL?.replace(/\/$/, '')
/** The container's name for the job: also its Durable Object's name and its work folder. */
const nameOf = (post: string, key: string) => `f${post}.${key}`
const rowOf = (env: FilmEnv, post: string) => env.DB.prepare('SELECT * FROM osongs WHERE post_id = ? AND letter_id = 0').bind(post).first<OsongRow>()

async function begin(env: FilmEnv, name: string, body: string) {
  const url = local(env)
  if (!url) return env.RENDERER!.get(env.RENDERER!.idFromName(name)).begin(body)
  const res = await fetch(`${url}/start`, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`start ${res.status}`)
}

async function progress(env: FilmEnv, name: string): Promise<Progress> {
  const url = local(env)
  if (!url) return env.RENDERER!.get(env.RENDERER!.idFromName(name)).progress(name)
  return fetch(`${url}/status?id=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(10_000) })
    .then((r) => r.json<Progress>())
    .catch(() => ({ state: 'unknown' as const }))
}

const failFilm = (env: FilmEnv, post: string, key: string, reason: string) =>
  env.DB.prepare("UPDATE osongs SET fstate = 'failed', freason = ?, updated_at = ? WHERE post_id = ? AND letter_id = 0 AND fkey = ? AND fstate = 'working'")
    .bind(reason.slice(0, 200), Date.now(), post, key).run()

/**
 * Moves the video of a finished, paid song one step on: a queued one is handed to a container, a working one is
 * checked for having died. Returns the row as it then stands.
 */
export async function advanceFilm(env: FilmEnv, row: OsongRow): Promise<OsongRow | null> {
  const post = row.post_id
  const now = Date.now()
  if (row.fstate === 'queued') {
    if (!filmOn(env) || !row.track) return row
    if (row.ftries >= OSONG.filmTries) {
      await env.DB.prepare("UPDATE osongs SET fstate = 'failed', freason = 'tries', updated_at = ? WHERE post_id = ? AND letter_id = 0 AND fstate = 'queued'").bind(now, post).run()
      return rowOf(env, post)
    }
    const key = [...crypto.getRandomValues(new Uint8Array(18))].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')
    const claim = await env.DB.prepare(
      "UPDATE osongs SET fstate = 'working', fkey = ?, fat = ?, ftries = ftries + 1, freason = NULL, updated_at = ? WHERE post_id = ? AND letter_id = 0 AND fstate = 'queued' AND updated_at = ?",
    ).bind(key, now, now, post, row.updated_at).run()
    if (!claim.meta.changes) return rowOf(env, post)
    const home = (env.RENDER_HOME || HOME).replace(/\/$/, '')
    const body = JSON.stringify({ id: nameOf(post, key), base: `${home}/api/p/${post}/film/${key}`, page: `${home}/film/${post}?k=${key}` })
    // The container takes a while to come up: the owner's page doesn't wait for it. If it never starts, the job is
    // marked failed and can be started again.
    waitUntil(begin(env, nameOf(post, key), body).catch(async (err) => {
      console.error('[film] start', post, err)
      await failFilm(env, post, key, 'start')
    }))
    return rowOf(env, post)
  }
  if (row.fstate === 'working' && row.fkey) {
    // Asked at most every few seconds, whoever is looking.
    const turn = await env.DB.prepare("UPDATE osongs SET updated_at = ? WHERE post_id = ? AND letter_id = 0 AND fstate = 'working' AND updated_at <= ?").bind(now, post, now - 5000).run()
    if (!turn.meta.changes) return row
    const age = (now - (row.fat ?? now)) / 1000
    if (age > MINUTES * 60) { await failFilm(env, post, row.fkey, 'timeout'); return rowOf(env, post) }
    const at = await progress(env, nameOf(post, row.fkey))
    if (at.state === 'failed') await failFilm(env, post, row.fkey, at.reason ?? 'failed')
    // It stopped without a word (out of memory, a deploy): the file is not coming.
    else if (at.state === 'unknown' && age > STARTING_SECONDS) await failFilm(env, post, row.fkey, 'lost')
    return rowOf(env, post)
  }
  return row
}

// ── For the container (/api/p/<post>/film/<key>/…) and the film page ───────────────────────

/** The song row a render key opens, while its job is working. */
export const filmJob = async (env: FilmEnv, post: string, key: string) => {
  if (!/^[a-z0-9]{18}$/.test(key)) return null
  const row = await rowOf(env, post)
  return row && row.fkey === key && row.fstate === 'working' ? row : null
}

/** The finished file, from the container. */
export async function filmOutput(env: FilmEnv, row: OsongRow, req: Request) {
  if (!req.body) return false
  const file = `films/own-${row.post_id}-${crypto.randomUUID().slice(0, 8)}`
  await env.IMAGES.put(file, await req.arrayBuffer(), { httpMetadata: { contentType: 'video/mp4' } })
  const done = await env.DB.prepare("UPDATE osongs SET fstate = 'done', ffile = ?, freason = NULL, updated_at = ? WHERE post_id = ? AND letter_id = 0 AND fkey = ? AND fstate = 'working'")
    .bind(file, Date.now(), row.post_id, row.fkey).run()
  if (!done.meta.changes) { await env.IMAGES.delete(file); return false }
  if (row.ffile) await env.IMAGES.delete(row.ffile)
  return true
}

export const filmFailed = (env: FilmEnv, row: OsongRow, reason: string) => failFilm(env, row.post_id, row.fkey!, reason || 'failed')

/** The video's file, in parts when asked (`name`: as a download under that name). */
export async function filmFile(env: FilmEnv, req: Request, r: OsongRow, name?: string) {
  if (r.fstate !== 'done' || !r.ffile || !r.paid) return null
  const res = await songAudio(env, req, r.ffile)
  if (!res) return null
  res.headers.set('content-type', 'video/mp4')
  if (name) res.headers.set('content-disposition', `attachment; filename="video.mp4"; filename*=UTF-8''${encodeURIComponent(name)}.mp4`)
  return res
}
