// Headless Chrome, driven over its debugging socket: open(url) gives a page to run script in and to photograph.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const FLAGS = [
  '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb',
  // A page that isn't in front must keep drawing: several are photographed at once.
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling', '--disable-features=CalculateNativeWinOcclusion',
]

/** `gl`: with WebGL, drawn in software; drawing the film is faster without. CHROME_FLAGS: more flags, for local work. */
export async function launch({ gl = false } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'chrome-'))
  const br = spawn(process.env.CHROME || 'chromium', [...FLAGS, ...(gl ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--disable-gpu']), ...(process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(' ') : []), '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const port = await new Promise((ok, no) => {
    br.stderr.on('data', (d) => { const m = /127\.0\.0\.1:(\d+)/.exec(d); if (m) ok(m[1]) })
    br.on('error', no)
    br.on('exit', (code) => no(new Error(`chrome exited ${code}`)))
    setTimeout(() => no(new Error('chrome did not start')), 30_000)
  })
  const socket = async (url) => {
    const ws = new WebSocket(url)
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('chrome socket')) })
    let id = 0
    const wait = new Map()
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (!m.id) return; const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result) }
    ws.onclose = () => wait.forEach(([, no]) => no(new Error('chrome closed')))
    return (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params })) })
  }
  const browser = await socket((await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()).webSocketDebuggerUrl)

  /** A page of its own window: in one window, only the tab in front ever finishes loading. */
  async function open(url, { width = 1080, height = 1920 } = {}) {
    const { targetId } = await browser('Target.createTarget', { url: 'about:blank', newWindow: true, background: false })
    const send = await socket(`ws://127.0.0.1:${port}/devtools/page/${targetId}`)
    const run = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    }
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url })
    for (let k = 0; k < 600 && !(await run('!!window.ready')); k++) await new Promise((r) => setTimeout(r, 100))
    if (!(await run('!!window.ready'))) throw new Error('page not ready')
    return { run, shot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 })).data, 'base64') }
  }

  const close = async () => {
    const gone = new Promise((r) => br.once('close', r))
    br.removeAllListeners('exit')
    br.kill('SIGKILL') // asked politely, headless Chrome doesn't always leave
    await gone
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
  }
  return { open, close }
}
