// Browser-only helpers: local keys, API calls, analytics.

export const SITE_URL = 'https://akeomepost.com'
export const SITE_HOST = 'akeomepost.com'
export const SITE_NAME = 'あけおめポスト'

/** `ok`: this browser made the post, received it as a gift, or said it is the owner's (OwnerAsk). */
type Owned = Record<string, { k: string; name: string; at: number; ok?: boolean }>
type Written = Record<string, { name: string; at: number }>

const read = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
const write = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {}
}
const rand = (n: number) => {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789'
  return [...crypto.getRandomValues(new Uint8Array(n))].map((b) => a[b % a.length]).join('')
}

export const owned = () => read<Owned>('ap_owned', {})
export const ownerKey = (id: string) => owned()[id]?.k ?? null
export function rememberOwned(id: string, k: string, name: string, ok = false) {
  const o = owned()
  o[id] = { k, name: name || o[id]?.name || '', at: o[id]?.at ?? Date.now(), ...(ok || o[id]?.ok ? { ok: true } : {}) }
  write('ap_owned', o)
  if (ok) dropAside(id)
}
/** The key is known to be in the owner's hands. A send-step record is made only in the browser that made the post. */
export const ownerSure = (id: string) => { const o = owned()[id]; return !!o && (!!o.ok || !!sendSteps()[id]) }
/**
 * An owner key whose holder said they are a friend: out of use, but kept, so that an owner who tapped the wrong button
 * can be asked again (from the help sheet) and doesn't lose the post.
 */
export const asideKey = (id: string) => read<Owned>('ap_owned_aside', {})[id]?.k ?? null
export function setAsideOwned(id: string, k: string, name: string) {
  const all = read<Owned>('ap_owned_aside', {})
  all[id] = { k, name, at: Date.now() }
  write('ap_owned_aside', all)
  forgetOwned(id)
}
function dropAside(id: string) {
  const all = read<Owned>('ap_owned_aside', {})
  if (!(id in all)) return
  delete all[id]
  write('ap_owned_aside', all)
}
export function forgetOwned(id: string) {
  const o = owned()
  delete o[id]
  write('ap_owned', o)
}

export function writerKey() {
  let w = read<string | null>('ap_writer', null)
  if (!w) {
    w = rand(24)
    write('ap_writer', w)
  }
  return w
}
export const written = () => read<Written>('ap_written', {})
export function rememberWritten(id: string, name: string) {
  const o = written()
  o[id] = { name, at: o[id]?.at ?? Date.now() }
  write('ap_written', o)
}
export function forgetWritten(id: string) {
  const o = written()
  delete o[id]
  write('ap_written', o)
}
/**
 * Tell the owner of `sourceId` about my own post, so they can write back (返事).
 * Uses this browser's writer key for my letter there and the owner key of my post.
 */
export async function linkReply(sourceId: string, postId: string, postKey: string) {
  await api(`/p/${sourceId}/reply-post`, { body: { w: writerKey(), post: postId, postKey } })
}

/**
 * 先に出す年賀状: posts this browser made for friends, with the key the friend receives each one with.
 * Kept so the sender can send the link again until the friend has received the post.
 */
type Gifts = Record<string, { g: string; to: string; at: number }>
export const giftOf = (id: string) => read<Gifts>('ap_gifts', {})[id] ?? null
export function rememberGift(id: string, g: string, to: string) {
  const all = read<Gifts>('ap_gifts', {})
  all[id] = { g, to, at: Date.now() }
  write('ap_gifts', all)
}
/** The link a sender gives the friend: `gift=1` picks the receiver's link card; the key rides in the hash, never sent to a server log. */
export const giftUrl = (id: string, g: string, via: string) =>
  `${postUrl(id)}?${new URLSearchParams({ gift: '1', utm_source: via, utm_medium: 'gift' })}#g=${g}`

/** A letter being written, kept in this browser until it is posted: closing the page or a dropped connection loses nothing. */
export type Draft = { from: string; sticker: string; greet?: string; tone?: string; design?: string; body: string; at: number }
export const draftOf = (id: string) => read<Record<string, Draft>>('ap_drafts', {})[id] ?? null
export function saveDraft(id: string, d: Omit<Draft, 'at'>) {
  const all = read<Record<string, Draft>>('ap_drafts', {})
  all[id] = { ...d, at: Date.now() }
  // Keep the newest few: drafts for posts never returned to shouldn't pile up.
  write('ap_drafts', Object.fromEntries(Object.entries(all).sort((x, y) => y[1].at - x[1].at).slice(0, 20)))
}
/** When this page was loaded, and the posts whose draft it has already counted as brought back. */
const LOADED = Date.now()
const restored = new Set<string>()
/**
 * True once per page load, for a draft left by an earlier one: the page was closed or reloaded and the words came back.
 * Closing the letter form and opening it again on the same page is not that.
 */
export function draftCameBack(id: string, d: Draft | null) {
  if (!d || d.at >= LOADED || restored.has(id)) return false
  restored.add(id)
  return true
}
export function forgetDraft(id: string) {
  const all = read<Record<string, Draft>>('ap_drafts', {})
  if (!(id in all)) return
  delete all[id]
  write('ap_drafts', all)
}

/** The highest letter count whose reward look this browser has already been told about, per post. */
export const rewardSeen = (id: string) => read<Record<string, number>>('ap_rewards', {})[id] ?? 0
export function markRewardSeen(id: string, at: number) {
  const all = read<Record<string, number>>('ap_rewards', {})
  all[id] = Math.max(all[id] ?? 0, at)
  write('ap_rewards', all)
}

/** Posts whose owner already answered the notice about the 投函 button of 2026-12-12〜15 (sent again or closed it). */
export const resendDone = (id: string) => read<string[]>('ap_resend', []).includes(id)
export function markResendDone(id: string) {
  const all = read<string[]>('ap_resend', [])
  if (!all.includes(id)) write('ap_resend', [...all, id].slice(-50))
}

/** The kinds of group chat (family, best friends, club…) this browser already sent the post's link to, per post. */
export const groupsSent = (id: string) => read<Record<string, string[]>>('ap_groups', {})[id] ?? []
export function markGroupSent(id: string, g: string) {
  const all = read<Record<string, string[]>>('ap_groups', {})
  all[id] = [...new Set([...(all[id] ?? []), g])]
  write('ap_groups', all)
}

/**
 * The full-screen "send it to friends" step, per post: when it was shown (at most twice), and whether the owner has used
 * any of the ways to send the link from this browser. A post with no record was made before the step existed.
 */
type SendStep = { shown: number[]; sent?: boolean }
const sendSteps = () => read<Record<string, SendStep>>('ap_send_step', {})
/** 1: just made. 2: back later with the link still unsent. 0: don't show it. A reload within 10 minutes is not "later". */
export function sendStepDue(id: string, isNew: boolean): 0 | 1 | 2 {
  const s = sendSteps()[id]
  if (s?.sent) return 0
  if (!s) return isNew ? 1 : 0
  return s.shown.length === 1 && Date.now() - s.shown[0] > 600_000 ? 2 : 0
}
export function markSendStep(id: string) {
  const all = sendSteps()
  all[id] = { ...all[id], shown: [...(all[id]?.shown ?? []), Date.now()] }
  write('ap_send_step', all)
}
/** True for a post made with the send step whose link this browser never sent: its owner is told so on every visit. */
export const linkUnsent = (id: string) => { const s = sendSteps()[id]; return !!s && !s.sent }
/** The owner put the reminder in a calendar, per post (ReminderCard). */
export const reminded = (id: string) => !!read<Record<string, number>>('ap_remind', {})[id]
export function markReminded(id: string) {
  const all = read<Record<string, number>>('ap_remind', {})
  all[id] = 1
  write('ap_remind', all)
}

/** This browser's arm of an experiment, drawn once with equal chances and kept. Without storage: the first arm. */
export function expArm<T extends string>(key: string, arms: readonly T[]): T {
  try {
    const kept = localStorage.getItem(key) as T | null
    if (kept && arms.includes(kept)) return kept
    const drawn = arms[Math.floor(Math.random() * arms.length)]
    localStorage.setItem(key, drawn)
    return drawn
  } catch {
    return arms[0]
  }
}

export function markLinkSent(id: string) {
  const all = sendSteps()
  if (!all[id] || all[id].sent) return
  all[id] = { ...all[id], sent: true }
  write('ap_send_step', all)
}

/** The characters this browser already asked the owner to share, per post: one ask for each character that comes out on top. */
export const kanjiNudged = (id: string) => read<Record<string, string[]>>('ap_kanji_nudge', {})[id] ?? []
export function markKanjiNudged(id: string, k: string) {
  const all = read<Record<string, string[]>>('ap_kanji_nudge', {})
  all[id] = [...(all[id] ?? []), k].slice(-12)
  write('ap_kanji_nudge', all)
}

/** What an owner had on a post when this browser last showed it: the newest letter's id, the characters chosen, the cheers. */
export type Seen = { letter: number; kanji: number; cheers: number }
export const seenOf = (id: string) => read<Record<string, Seen>>('ap_seen', {})[id] ?? null
export function markSeen(id: string, s: Seen) {
  const all = read<Record<string, Seen>>('ap_seen', {})
  all[id] = s
  write('ap_seen', all)
}

export const lastFrom = () => read<string>('ap_from', '')
export const saveFrom = (s: string) => write('ap_from', s)

export class ApiError extends Error {
  constructor(public code: string, public status: number) {
    super(code)
  }
}
export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? (init?.body ? 'POST' : 'GET'),
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new ApiError(data.error ?? 'server', res.status)
  return data
}

/** Worth sending again unchanged: the connection dropped, or the server was too busy to answer. */
export const transient = (e: unknown) => !(e instanceof ApiError) || e.status >= 500
/** Seconds waited before each further try of a send that failed for a passing reason (about a minute in all). */
const WAITS = [2, 4, 8, 15, 30]
/** Waits `sec` seconds; while the phone is offline, ends as soon as it is back online. */
const pause = (sec: number) =>
  new Promise<void>((done) => {
    const end = () => { clearTimeout(t); window.removeEventListener('online', end); done() }
    const t = setTimeout(end, sec * 1000)
    if (!navigator.onLine) window.addEventListener('online', end)
  })
/**
 * Runs `send`, and again after a wait each time it fails for a passing reason. `onWait(n)` is told before the n-th
 * further try; `alive` turning false (the form was closed) stops it. Throws the last error once the tries run out.
 */
export async function sendPatiently<T>(send: () => Promise<T>, onWait: (n: number) => void, alive: () => boolean): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await send()
    } catch (e) {
      if (!transient(e) || n >= WAITS.length || !alive()) throw e
      onWait(n + 1)
      await pause(WAITS[n])
      if (!alive()) throw e
    }
  }
}

export const ERRORS: Record<string, string> = {
  name_required: 'ポストの名前を入れてください。',
  from_required: '差出人の名前を入れてください。',
  body_required: 'メッセージを書いてください。',
  no_links: 'URL・メールアドレス・電話番号は書けません。ことばだけで届けましょう。',
  already_written: 'このポストにはもう年賀状を出しています。届いた年賀状は書き直せます。',
  already_opened: 'この年賀状はもう開封されたので、書き直せません。',
  pass_required: 'この切手は記念切手セットのものです。ふつうの切手を選ぶか、セットを買ってから投函してください。',
  pay_limit: 'お支払いの回数が多すぎます。また明日お試しください。',
  bad_code: 'コードが見つかりません。もう一度お確かめください。',
  code_used_up: 'このコードは使える回数を超えました。お問い合わせください。',
  post_full: 'このポストは満杯です。',
  limit: '同じネットワークからの投稿が多すぎます。また明日お試しください。',
  closed: 'このポストは受付を終了しました。',
  unsafe: 'この年賀状の言葉は、歌にできない内容をふくむと判定されました。お支払いは発生していません。',
  own_post: '自分のポストには出せません。リンクを友だちに送ってください。',
  early_have: 'この年賀状は、もう読めるようになっています。ページを読み込み直してください。',
  too_early: 'まだ開けられません。1月1日0時（日本時間）までお待ちください。',
  cannot_delete: 'もう開封されたので取り消せません。',
  not_found: 'このポストは見つかりませんでした。削除された可能性があります。',
  server: 'エラーが起きました。もう一度お試しください。',
  forbidden: 'このポストは操作できません。',
  image_too_big: '画像が大きすぎます。別の画像を選んでください。',
  image_type: 'この画像は使えません。JPEG・PNG・WebP・HEIC の画像を選んでください。',
  image_limit: '画像の送信が多すぎます。しばらくしてからお試しください。',
  letter_blocked: 'このネットワークからは年賀状を出せません。',
  image_blocked: 'このネットワークからは画像を送れません。',
  image_read: 'この画像は読み込めませんでした。別の画像を選んでください。',
  theme_locked: 'この着せかえは、年賀状がもう少し届くと使えます。',
  bad_kanji: '漢字ひと文字で入れてください。使えない字もあります。',
  bad_tap: 'いまは押せません。ページを読み込み直してください。',
  bad_reason: '理由を選んでください。',
  to_required: '送る相手の名前を入れてください。',
  gift_gone: 'この年賀状は、もう受け取られています。受け取ったときのブラウザで開いてください。',
  own_gift: 'これはあなたが出した年賀状です。リンクを相手に送ってください。',
  song_off: 'いまは歌をつくれません。しばらくしてからお試しください。',
  bad_picks: '開けた年賀状から3〜8通えらんでください。',
  bad_state: 'いまは操作できません。ページを読み込み直してください。',
  bad_gift: 'このリンクでは受け取れません。送ってくれた人に、もう一度リンクを送ってもらってください。',
}
/** Attach (or replace) the picture on my letter in post `id`. Returns the new picture's version. */
export async function uploadImage(id: string, file: Blob): Promise<string> {
  const res = await fetch(`/api/p/${id}/letter/image?w=${writerKey()}`, { method: 'PUT', headers: { 'content-type': file.type }, body: file })
  const data = (await res.json().catch(() => ({}))) as { image?: string; error?: string }
  if (!res.ok || !data.image) throw new ApiError(data.error ?? 'server', res.status)
  return data.image
}
/** Address of a letter's picture: `key` is the owner key (`k`) or my writer key (`w`). */
export const imageUrl = (id: string, letter: number, v: string, key: { k: string } | { w: string }) =>
  `/api/p/${id}/letters/${letter}/image?v=${v}&${'k' in key ? `k=${key.k}` : `w=${key.w}`}`

export const errorText = (e: unknown) =>
  ERRORS[e instanceof ApiError ? e.code : 'server'] ?? ERRORS.server

declare global {
  interface Window {
    plausible?: ((event: string, opts?: { props?: Record<string, string | number | boolean> }) => void) & { q?: unknown[] }
  }
}
type Props = Record<string, string | number | boolean>
let mirror: ((event: string, props?: Props) => void) | undefined
/** The session recorder (replay.ts) gets every tracked event too, to mark them in the recording. */
export function mirrorEvents(fn: (event: string, props?: Props) => void) {
  mirror = fn
}
export function track(event: string, props?: Props) {
  try {
    window.plausible?.(event, props ? { props } : undefined)
    mirror?.(event, props)
  } catch {}
}

export const postUrl = (id: string) => `${SITE_URL}/p/${id}`
/**
 * The post link as sent from a share button. In-app browsers (LINE above all) send no referrer, so without the tag every
 * such visit lands in Plausible as Direct. `via` names the place (line, x, instagram, tiktok, copy, sheet); `who` the sender.
 */
export const shareUrl = (id: string, via: string, who?: string) =>
  `${postUrl(id)}?${new URLSearchParams({ utm_source: via, utm_medium: 'share', ...(who ? { utm_content: who } : {}) })}`
export const ownerUrl = (id: string, k: string) => `${SITE_URL}/p/${id}#k=${k}`

/** The app whose built-in browser this page is open in, if any. Its storage is separate from Safari's or Chrome's. */
export type InApp = 'line' | 'instagram' | 'facebook' | 'tiktok' | null
export function inAppBrowser(): InApp {
  const ua = navigator.userAgent
  if (/\bLine\//i.test(ua)) return 'line'
  if (/Instagram/i.test(ua)) return 'instagram'
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'facebook'
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'tiktok'
  return null
}
export const IN_APP_NAME: Record<Exclude<InApp, null>, string> = { line: 'LINE', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' }
/** LINE opens a link in the phone's default browser when it carries openExternalBrowser=1. */
export const externalUrl = (url: string) => {
  const [base, hash] = url.split('#')
  return `${base}${base.includes('?') ? '&' : '?'}openExternalBrowser=1${hash ? `#${hash}` : ''}`
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/**
 * Save pictures: the phone's share sheet (which has "画像を保存") when it takes files, else downloads.
 * False when neither works (in-app browsers): the caller shows the pictures on screen to save with a long press.
 */
export async function savePictures(blobs: Blob[], name: string) {
  const files = blobs.map((b, i) => new File([b], `${name}${blobs.length > 1 ? `-${i + 1}` : ''}.${EXT[b.type] ?? 'png'}`, { type: b.type }))
  if (matchMedia('(pointer: coarse)').matches && !inAppBrowser() && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files })
      return true
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return true
    }
  }
  if (inAppBrowser()) return false
  for (const file of files) {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 4000)
    // Browsers drop downloads started in the same instant.
    if (files.length > 1) await new Promise((r) => window.setTimeout(r, 350))
  }
  return true
}
