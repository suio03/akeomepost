import { useEffect } from 'react'
import { draftOf, track } from '../lib/client'

/** Script errors reported per page load at most: one broken loop must not flood the stats. */
const MAX_ERRORS = 5
/** Error messages can quote what a visitor typed, so addresses and long numbers are blanked out. */
const scrub = (message: string) => message.replace(/[^\s@]+@[^\s@]+/g, '<email>').replace(/\d{4,}/g, '<number>').slice(0, 160)

/**
 * Errors of the scripts Instagram's in-app browser puts into every page (its bridge to the app, its autofill), not
 * ours: those who had them wrote letters as usual (31 of 39), and they were nearly all of js_error.
 */
const NOT_OURS = /Java object is gone|_AutofillCallbackHandler/

/**
 * What tells us where a visitor got stuck, once per page load:
 * - js_error: a script error or a promise nobody caught (message, file);
 * - page_reloaded: the page came by reload or back/forward rather than a link, and whether a letter was left
 *   half-written on it (a pull-to-refresh or an in-app browser reloading by itself closes the letter form);
 * - the session recorder (lib/replay.ts), loaded when the browser is idle so it never competes with the first render.
 */
export function Diagnostics() {
  useEffect(() => {
    let errors = 0
    const report = (message: string, source: string) => {
      if (NOT_OURS.test(message) || errors++ >= MAX_ERRORS) return
      track('js_error', { message: scrub(message), source })
    }
    const onError = (e: ErrorEvent) => {
      let source = ''
      try { source = e.filename ? new URL(e.filename, location.href).pathname.slice(-60) : '' } catch {}
      report(String(e.message), source)
    }
    const onRejection = (e: PromiseRejectionEvent) =>
      report(e.reason instanceof Error ? `${e.reason.name}: ${e.reason.message}` : String(e.reason), 'promise')
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onRejection)

    try {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      if (nav && nav.type !== 'navigate') {
        const id = location.pathname.match(/^\/p\/([a-z0-9]{8})\/?$/)?.[1]
        track('page_reloaded', { type: nav.type, draft: id && draftOf(id) ? 1 : 0 })
      }
    } catch {}

    let idleId: number | undefined
    if (import.meta.env.PROD && !navigator.webdriver) {
      const start = () => void import('../lib/replay').then((m) => m.startReplay()).catch(() => {})
      const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 1500))
      idleId = idle(start, { timeout: 4000 })
    }
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onRejection)
      if (idleId !== undefined) (window.cancelIdleCallback ?? clearTimeout)(idleId)
    }
  }, [])
  return null
}
