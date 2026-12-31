// The render container's only program. The Worker posts a job (src/server/film.ts); this fetches the song from the
// Worker, has Chrome draw the film page frame by frame, and puts the mp4 back.
//
//   POST /start   { id, base, page }  answered at once; the work goes on after
//   GET  /status?id=                  { state: working|done|failed|unknown, step, done, total }
//
// `base` is the job's own address at the Worker (the key in it is all that opens it): GET base/song, PUT base/video,
// POST base/failed. `page` is the film page Chrome opens (src/routes/film.$id.tsx): it sets window.ready once its
// fonts and pictures are in, and seek(t) draws second t.
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, statSync, writeFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch } from './chrome.mjs'
import { render } from './render.mjs'

const PORT = +(process.env.PORT || 8080), WORK = process.env.WORK || join(tmpdir(), 'films')
/** In the container one job is the whole life of the process: it leaves when the job is over, and the container stops. */
const ONE_JOB = process.env.ONE_JOB === '1'
/** The film runs this long past the song: the closing card. The page knows the same number (TAIL in src/lib/film.ts). */
const TAIL = 3
const jobs = new Map()
mkdirSync(WORK, { recursive: true })

const seconds = (file) => new Promise((ok, no) => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], (err, out) => (err || !(+out > 0) ? no(new Error('song unreadable')) : ok(+out))))

async function work(id, base, page) {
  const state = jobs.get(id), dir = join(WORK, id), step = (s) => { state.step = s; console.log(id.slice(0, 12), s) }
  let browser
  try {
    mkdirSync(dir, { recursive: true })
    step('fetch')
    const audio = join(dir, 'song')
    const got = await fetch(`${base}/song`, { signal: AbortSignal.timeout(120_000) })
    if (!got.ok) throw new Error(`song ${got.status}`)
    writeFileSync(audio, Buffer.from(await got.arrayBuffer()))
    const secs = await seconds(audio)
    browser = await launch()
    step('draw')
    const out = join(dir, 'film.mp4'), began = Date.now()
    await render({ browser, url: `${page}&secs=${secs.toFixed(2)}`, seconds: secs + TAIL, audio, out, onFrame: (done, total) => Object.assign(state, { done, total }) })
    console.log(id.slice(0, 12), `drawn ${(secs + TAIL).toFixed(0)}s in ${((Date.now() - began) / 1000).toFixed(0)}s, ${(statSync(out).size / 1e6).toFixed(1)} MB`)
    step('send')
    const put = await fetch(`${base}/video`, { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: readFileSync(out), signal: AbortSignal.timeout(300_000) })
    if (!put.ok) throw new Error(`send ${put.status}`)
    state.state = 'done'
    step('done')
  } catch (err) {
    console.error(id.slice(0, 12), 'failed', err)
    Object.assign(state, { state: 'failed', reason: String(err?.message ?? err).slice(0, 200) })
    await fetch(`${base}/failed`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason: state.reason }), signal: AbortSignal.timeout(30_000) }).catch(() => {})
  } finally {
    await browser?.close().catch(() => {})
    if (!process.env.KEEP) rmSync(dir, { recursive: true, force: true })
    if (ONE_JOB) setTimeout(() => process.exit(0), 1000)
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
  try {
    if (req.method === 'POST' && url.pathname === '/start') {
      let body = ''
      for await (const chunk of req) body += chunk
      const { id, base, page } = JSON.parse(body)
      if (!/^[a-zA-Z0-9._-]{16,80}$/.test(id) || !/^https?:\/\//.test(base) || !/^https?:\/\/[^?]+\?k=[a-z0-9]+$/.test(page)) return json(400, { error: 'bad_job' })
      if (!jobs.has(id)) { jobs.set(id, { state: 'working', step: 'start', done: 0, total: 0 }); work(id, base, page) }
      return json(202, { ok: true })
    }
    if (url.pathname === '/status') return json(200, jobs.get(url.searchParams.get('id')) ?? { state: 'unknown' })
    if (url.pathname === '/') return json(200, { ok: true, working: [...jobs.values()].filter((j) => j.state === 'working').length })
    json(404, { error: 'not_found' })
  } catch (err) {
    console.error(err)
    json(500, { error: 'failed' })
  }
}).listen(PORT, () => console.log(`render server on ${PORT}`))
