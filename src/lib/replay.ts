import { record } from '@rrweb/record'
import { SITE_HOST, mirrorEvents } from './client'

/**
 * Session recording for our own analytics (Recount, recount.tools: POST /api/replay, read back with its
 * replay tools), to see where a visitor gets stuck. Records DOM changes with rrweb, never typed values
 * (a letter's words never leave the page this way), and only the text of controls, navigation and
 * headings: everything else, and anything under [data-rc-mask], becomes asterisks before it leaves the
 * page. [data-rc-block] isn't recorded at all. The keys a link or picture address carries (k, w, g) are
 * cut out of every batch. The analytics events sent with track() go into the recording too.
 *
 * Visitor and session ids are first-party cookies: a year for the visitor, 30 minutes since the last
 * recorded activity for the session. Started once per page load by startReplay(); production only.
 *
 * Nothing is sent until the visitor scrolls, taps, clicks or types (or the load is part of a session
 * already being recorded). Automated browsers (navigator.webdriver) aren't recorded at all.
 */

const ENDPOINT = 'https://recount.tools/api/replay'
const FLUSH_MS = 5000
const FLUSH_EVENTS = 200
/** Browsers drop keepalive requests whose bodies total more than 64 KB. */
const KEEPALIVE_BYTES = 60_000
const VISITOR_COOKIE = 'ap_rvid'
const SESSION_COOKIE = 'ap_rsid'
const VISITOR_SECONDS = 365 * 86_400
const SESSION_SECONDS = 30 * 60

/** Text that stays readable: what a visitor clicks or reads to find their way. */
const KEEP_TEXT =
  'a,button,[role="button"],[role="tab"],[role="menuitem"],[role="radio"],nav,label,summary,legend,h1,h2,h3,h4,h5,h6,th,[data-rc-unmask]'
/** Sections a visitor can scroll to: named regions and headings, with their offset from the top. */
const SECTIONS = '[data-rc-section],h1,h2,h3'
const ERROR_TEXT = 200
const SAME_PLACE_PX = 100
/** A batch the server didn't take goes out again with the next one, this many times at most. */
const MAX_RETRIES = 3
/** What counts as a person being there; until one of these, nothing is sent. */
const ENGAGE_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel'] as const

/** An owner's, writer's or gift key in a link or picture address: as good as a password, so never recorded. */
const SECRET = /([?&#](?:k|w|g)=)[a-z0-9]{16,48}/g

/**
 * rrweb copies every stylesheet into the page snapshot, and ours list some 490 @font-face rules for the
 * Japanese fonts (0.5 MB, 250 KB gzipped): more than the server takes in one batch (120 KB), so the snapshot
 * was refused and a recording had nothing to show. A recording plays with the browser's own fonts instead.
 */
const FONT_FACES = /@font-face\s*\{[^}]*\}/g

const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

function cookie(name: string) {
  return document.cookie.match(new RegExp(`(?:^|; )${name}=([A-Za-z0-9_-]{8,64})`))?.[1]
}

function setCookie(name: string, value: string, seconds: number) {
  document.cookie = `${name}=${value}; path=/; max-age=${seconds}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`
}

/** The ids for a batch; each call counts as activity and keeps the session open 30 more minutes. */
function ids() {
  const vid = cookie(VISITOR_COOKIE) ?? newId()
  const sid = cookie(SESSION_COOKIE) ?? newId()
  setCookie(VISITOR_COOKIE, vid, VISITOR_SECONDS)
  setCookie(SESSION_COOKIE, sid, SESSION_SECONDS)
  return { vid, sid }
}

function maskText(text: string, element: HTMLElement | null) {
  const keep = element?.closest(KEEP_TEXT) && !element.closest('[data-rc-mask]')
  return keep ? text : text.replace(/\S/g, '*')
}

async function gzip(text: string): Promise<Blob> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(stream).blob()
}

/** Error messages can quote user data, so emails and long numbers are blanked out. */
const scrub = (message: string) =>
  message
    .replace(/[^\s@]+@[^\s@]+/g, '<email>')
    .replace(/\d{4,}/g, '<number>')
    .slice(0, ERROR_TEXT)

let started = false

export function startReplay() {
  if (started || typeof CompressionStream === 'undefined' || navigator.webdriver) return
  started = true

  // A load inside a session that's already being recorded (the cookie is only set once a person interacted)
  // records from the start.
  let engaged = Boolean(cookie(SESSION_COOKIE))
  const engage = () => {
    engaged = true
    for (const type of ENGAGE_EVENTS) removeEventListener(type, engage, true)
  }
  for (const type of ENGAGE_EVENTS) addEventListener(type, engage, { capture: true, passive: true })

  /** One id per page load; a session's recording is its page loads ordered by time. */
  const load = newId()
  let buffer: unknown[] = []
  let seq = 0
  let sessionId: string | undefined
  let lastHeight = 0
  let sending = false
  let failures = 0

  /**
   * After 30 minutes without activity the session cookie is gone: the next session starts its
   * recording with a fresh full snapshot, and what was buffered without one is dropped.
   */
  function rollover() {
    if (!sessionId || cookie(SESSION_COOKIE) === sessionId) return
    buffer = []
    seq = 0
    lastHeight = 0
    record.takeFullSnapshot(true)
  }

  async function flush(leaving = false) {
    rollover()
    // One batch at a time, so a batch sent again stays ahead of newer ones; the page leaving
    // sends what is left regardless.
    if (!engaged || !buffer.length || (sending && !leaving)) return
    const { vid, sid } = ids()
    sessionId = sid
    const events = buffer
    buffer = []
    const params = new URLSearchParams({ s: SITE_HOST, vid, sid, load, seq: String(seq++) })
    const json = JSON.stringify(events).replace(SECRET, '$1x').replace(FONT_FACES, '')
    // Compression is asynchronous and may not finish while the page unloads, so a small last
    // batch goes out as plain JSON; the server accepts both.
    const body = leaving && json.length < KEEPALIVE_BYTES ? json : await gzip(json)
    const size = typeof body === 'string' ? body.length : body.size
    sending = true
    let ok = true
    try {
      // text/plain keeps this a simple request (no CORS preflight).
      const res = await fetch(`${ENDPOINT}?${params}`, {
        method: 'POST',
        body,
        headers: { 'Content-Type': 'text/plain' },
        keepalive: leaving && size < KEEPALIVE_BYTES,
      })
      // 4xx means the batch itself is refused; sending it again wouldn't help.
      ok = res.status < 500
    } catch {
      ok = false
    } finally {
      sending = false
    }
    if (ok || leaving || failures >= MAX_RETRIES || sessionId !== cookie(SESSION_COOKIE)) {
      failures = 0
      return
    }
    failures++
    buffer = events.concat(buffer)
  }

  const stop = record({
    emit(event, isCheckout) {
      buffer.push(event)
      if (!isCheckout && buffer.length >= FLUSH_EVENTS) void flush()
    },
    maskAllInputs: true,
    // Lets the timeline tell typing from values the page sets itself.
    userTriggeredOnInput: true,
    maskTextSelector: '*',
    maskTextFn: maskText,
    blockSelector: '[data-rc-block]',
    // Fewer mouse samples: the timeline needs where the pointer went, not every pixel. Input
    // keeps rrweb's default (every input event): 'last' listens only for change, which never
    // fires for a field the visitor fills and leaves without blurring.
    sampling: { mousemove: 100, scroll: 150 },
    recordCanvas: false,
    collectFonts: false,
    inlineImages: false,
  })
  if (!stop) return

  mirrorEvents((name, props) => record.addCustomEvent('event', { name, ...(props && { props }) }))

  // The page's height and where its sections start, so a scroll position can be read as the section reached.
  function layoutIfChanged() {
    const height = document.documentElement.scrollHeight
    if (height === lastHeight) return
    lastHeight = height
    const found = [...document.querySelectorAll<HTMLElement>(SECTIONS)].slice(0, 50).map((el) => ({
      name: el.closest('[data-rc-mask]') ? '' : (el.dataset.rcSection ?? el.textContent?.trim().slice(0, 80) ?? ''),
      top: Math.round(el.getBoundingClientRect().top + scrollY),
    }))
    // A named region and the heading at its top are one place.
    const sections = found.filter((s, i) => !i || s.top - (found[i - 1]?.top ?? 0) > SAME_PLACE_PX)
    record.addCustomEvent('layout', { height, viewport: innerHeight, sections })
  }

  window.addEventListener('error', (e) => {
    record.addCustomEvent('error', {
      message: scrub(String(e.message)),
      source: e.filename ? new URL(e.filename, location.href).pathname : '',
    })
  })
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason instanceof Error ? e.reason.message : String(e.reason)
    record.addCustomEvent('error', { message: scrub(reason), source: 'promise' })
  })

  setInterval(() => {
    rollover()
    layoutIfChanged()
    void flush()
  }, FLUSH_MS)

  // rrweb notes the URL only with full snapshots, so client-side route changes are marked.
  let href = location.href
  function navigated() {
    if (location.href === href) return
    href = location.href
    record.addCustomEvent('nav', { href })
    setTimeout(layoutIfChanged, 1000)
  }
  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method]
    history[method] = function (this: History, ...args: Parameters<History['pushState']>) {
      original.apply(this, args)
      navigated()
    }
  }
  addEventListener('popstate', navigated)

  if (document.readyState === 'complete') layoutIfChanged()
  else addEventListener('load', layoutIfChanged)

  addEventListener('pagehide', () => void flush(true))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush(true)
  })
}
