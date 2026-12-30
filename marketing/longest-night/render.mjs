// Renders 「いちばん長い夜」 frame by frame in headless Chrome.
//   node render.mjs                 full film -> out/longest-night.mp4 (+ cover, contact sheet)
//   node render.mjs --stills 0,3,12 stills at those seconds -> out/stills/
//   node render.mjs --from 30 --to 36   a section only (silent) -> out/part.mp4
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { FPS, W, H, FRAMES, T } from './timing.js'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(DIR, 'out')
const ROOT = path.resolve(DIR, '../..')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const args = process.argv.slice(2)
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1] ?? '' }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (p === '/') p = '/film.html'
  const file = p.startsWith('/stickers/') ? path.join(ROOT, 'public', p) : path.join(DIR, p)
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  fs.createReadStream(file).pipe(res)
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const url = `http://127.0.0.1:${server.address().port}/film.html`

if (args.includes('--serve')) {
  console.log(`preview: ${url}?play   (or ?t=12.5 for one frame)`)
  await new Promise(() => {})
}

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--force-color-profile=srgb', '--disable-lcd-text', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H, deviceScaleFactor: 1 },
})
const page = await browser.newPage()
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warn') console.log('[page]', m.text()) })
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.goto(url, { waitUntil: 'load' })
await page.waitForFunction('window.FILM && (window.FILM.ready || window.FILM.error)', { timeout: 120000 })
const err = await page.evaluate('window.FILM.error')
if (err) { console.error(err); await browser.close(); server.close(); process.exit(1) }

fs.mkdirSync(OUT, { recursive: true })
const shot = async (f, type = 'png') => {
  await page.evaluate((n) => window.FILM.renderFrame(n), f)
  return page.screenshot({ type, optimizeForSpeed: true, ...(type === 'jpeg' ? { quality: 96 } : {}) })
}

if (args.includes('--stills')) {
  const dir = path.join(OUT, 'stills')
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  for (const s of opt('--stills').split(',').map(Number)) {
    const name = `t${s.toFixed(2).padStart(5, '0')}.png`
    fs.writeFileSync(path.join(dir, name), await shot(Math.round(s * FPS)))
    console.log(name)
  }
} else {
  const f0 = Math.round((parseFloat(opt('--from')) || 0) * FPS)
  const f1 = opt('--to') ? Math.round(parseFloat(opt('--to')) * FPS) : FRAMES
  const part = f0 > 0 || f1 < FRAMES
  const silent = path.join(OUT, part ? 'part.mp4' : 'video-silent.mp4')
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709', '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] })
  const done = new Promise((ok, no) => ff.on('close', (c) => (c ? no(new Error('ffmpeg ' + c)) : ok())))
  const start = Date.now()
  for (let f = f0; f < f1; f++) {
    const buf = await shot(f)
    if (!ff.stdin.write(buf)) await new Promise((ok) => ff.stdin.once('drain', ok))
    if (f % 60 === 0) console.log(`frame ${f}/${f1}  ${((Date.now() - start) / 1000).toFixed(0)}s`)
  }
  ff.stdin.end()
  await done
  if (!part) {
    const wav = path.join(OUT, 'score.wav')
    const final = path.join(OUT, 'longest-night.mp4')
    if (fs.existsSync(wav)) {
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', wav, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', final])
    } else {
      console.log('no out/score.wav: run `node audio.mjs` first; wrote the silent video only')
      fs.copyFileSync(silent, final)
    }
    // frame 0 is the cover on TikTok and Reels
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', final, '-frames:v', '1', '-update', '1', path.join(OUT, 'cover.png')])
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', final, '-vf', `fps=1/1.5,scale=216:-1,tile=10x4`, '-frames:v', '1', '-update', '1', path.join(OUT, 'contact-sheet.png')])
    console.log(`done: ${final} (${(FRAMES / FPS).toFixed(1)} s)`)
  }
}
await browser.close()
server.close()
