// The film as a file: the film page is set to each 1/30 s in turn and photographed, and the pictures go
// straight into ffmpeg together with the song (as in deartape/server/render/render.mjs). Three pages take turns, so frames arrive out of order and
// are handed on in order.
import { spawn } from 'node:child_process'

const FPS = 30, PAGES = 3

export async function render({ browser, url, seconds, audio, out, onFrame }) {
  const total = Math.round(seconds * FPS)
  const ff = spawn('ffmpeg', [
    '-v', 'error', '-y',
    '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', FPS, '-i', '-',
    '-i', audio,
    '-c:v', 'libx264', '-crf', '21', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709:out_range=tv',
    // The picture can run a little past the song (the sign-off): the sound is padded with silence to match.
    '-c:a', 'aac', '-b:a', '192k', '-af', 'apad', '-t', (total / FPS).toFixed(3),
    '-movflags', '+faststart', out,
  ].map(String), { stdio: ['pipe', 'ignore', 'pipe'] })
  let complaint = ''
  ff.stderr.on('data', (d) => (complaint = (complaint + d).slice(-2000)))
  const ended = new Promise((ok) => ff.on('close', ok))
  ff.stdin.on('error', () => {}) // ffmpeg gone: its exit code tells

  const waiting = new Map()
  let next = 0, taken = 0, failed = null
  const pass = async () => {
    while (waiting.has(next)) {
      const frame = waiting.get(next)
      waiting.delete(next++)
      if (!ff.stdin.write(frame)) await new Promise((r) => ff.stdin.once('drain', r))
      onFrame?.(next, total)
    }
  }
  let passing = Promise.resolve()
  await Promise.all(Array.from({ length: PAGES }, async () => {
    try {
      const page = await browser.open(url)
      while (taken < total && !failed && ff.exitCode === null) {
        const i = taken++
        await page.run(`seek(${i / FPS})`)
        waiting.set(i, await page.shot())
        // Don't run far ahead of ffmpeg: frames wait in memory.
        while (waiting.size > 24 && !failed && ff.exitCode === null) { await (passing = passing.then(pass)); await new Promise((r) => setTimeout(r, 5)) }
        passing = passing.then(pass)
      }
    } catch (err) { failed ??= err }
  }))
  await passing.then(pass)
  ff.stdin.end()
  const code = await ended
  if (failed) throw failed
  if (code) throw new Error(`ffmpeg ${code}: ${complaint.trim()}`)
}
