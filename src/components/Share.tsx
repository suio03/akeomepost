// Sharing a post on the four places Japanese friends gather:
//   LINE and X take a link with text (X also shows the link's preview card).
//   Instagram and TikTok can't take a tappable link in a post, so they get a picture made on the spot with the post code
//   printed on it (friends type it at /code); the link is copied too, for a story's Link sticker.
// Pictures go out through the phone's share sheet when it accepts files; otherwise (desktop, or in-app browsers that
// can't share or download) the picture opens on screen to save with a long press.
import { useEffect, useRef, useState } from 'react'
import { inAppBrowser, markLinkSent, savePictures, shareUrl, track } from '../lib/client'
import { formatCode, isUnlocked, matsuEnd } from '../lib/shared'
import { makeSharePic, type PicInput, type PicKind } from '../lib/sharePic'

export type SharePost = { id: string; name: string; theme: string; season: number; letters: Array<{ sticker: string }>; unlockAt: number }

const coarse = () => matchMedia('(pointer: coarse)').matches
const picInput = (p: SharePost): PicInput => ({ id: p.id, name: p.name, theme: p.theme, season: p.season, stickers: p.letters.map((l) => l.sticker) })
export const inviteText = (p: SharePost) =>
  isUnlocked(p.season)
    ? `${p.name}に年賀状を届けてね📮 ${Date.now() < matsuEnd(p.season) ? '1月7日まで受付中。' : ''}ひとこと書いて投函してくれたら、すぐ開けます`
    : `${p.name}に年賀状を届けてね📮 ひとこと書いて投函してくれたら、元旦にまとめて開けます`
/** For X, where most readers are online friends without each other's address: the "募集中" wording people know from question boxes, and the no-address point. */
export const xInviteText = (p: SharePost) =>
  isUnlocked(p.season)
    ? `${p.name}のあけおめポスト、${Date.now() < matsuEnd(p.season) ? '1月7日まで' : 'まだ'}年賀状を受付中📮 住所も登録もいらないので、ひとこと書いてね`
    : `${p.name}のあけおめポストで年賀状を募集中📮 住所も登録もいらないので、ひとこと書いてもらえたらうれしい。元旦にまとめて開けます`
/** How many letters the post held when its link was sent, in the steps of the owner's goals (for the `letters` event property). */
export const lettersStep = (n: number) => (n === 0 ? '0' : n < 5 ? '1-4' : n < 10 ? '5-9' : n < 20 ? '10-19' : '20+')
export const lineHref = (text: string, url: string) => `https://line.me/R/share?text=${encodeURIComponent(`${text}\n${url}`)}`
/** Opens a share page from a plain button: content blockers hide links that point at line.me or x.com share pages. */
export function openOut(url: string) {
  const w = window.open(url, '_blank')
  if (w) w.opener = null
  else location.href = url
}
export const xHref = (text: string, url: string) =>
  `https://x.com/intent/post?${new URLSearchParams({ text, url, hashtags: 'あけおめポスト,年賀状' })}`

export async function copyText(text: string) {
  try {
    // Some browsers leave the promise pending (unfocused page, a permission prompt): don't wait on it forever.
    const ok = await Promise.race([
      navigator.clipboard.writeText(text).then(() => true),
      new Promise<false>((r) => window.setTimeout(() => r(false), 1200)),
    ])
    if (ok) return true
    throw new Error('clipboard')
  } catch {
    // Older in-app browsers: copy through a hidden field.
    const t = document.createElement('textarea')
    t.value = text
    t.setAttribute('readonly', '')
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}

/* ---------- icons (brand marks drawn simply, one per platform) ---------- */
const I = {
  line: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2.5C6.2 2.5 1.5 6.3 1.5 11c0 4.2 3.7 7.7 8.8 8.4.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s6-3.5 8.2-6.1c1.5-1.6 2.3-3.3 2.3-5.2C22.5 6.3 17.8 2.5 12 2.5Z" />
      <path fill="#06c755" d="M6.3 13.4h2.1c.3 0 .5-.2.5-.5s-.2-.5-.5-.5H6.8V9c0-.3-.2-.5-.5-.5s-.5.2-.5.5v3.9c0 .3.2.5.5.5Zm3.4-.5V9c0-.3-.2-.5-.5-.5s-.5.2-.5.5v3.9c0 .3.2.5.5.5s.5-.2.5-.5Zm4.6 0V9c0-.3-.2-.5-.5-.5s-.5.2-.5.5v2.4l-2-2.7a.5.5 0 0 0-.9.3v3.9c0 .3.2.5.5.5s.5-.2.5-.5v-2.4l2 2.7c.1.1.2.2.4.2h.2c.2-.1.3-.3.3-.5Zm3.4-2.4c.3 0 .5-.2.5-.5s-.2-.5-.5-.5h-1.6V9h1.6c.3 0 .5-.2.5-.5s-.2-.5-.5-.5h-2.1c-.3 0-.5.2-.5.5v3.9c0 .3.2.5.5.5h2.1c.3 0 .5-.2.5-.5s-.2-.5-.5-.5h-1.6v-.9h1.6Z" />
    </svg>
  ),
  x: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M18.9 1.2h3.7l-8 9.2L24 22.8h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9 6.1-6.9Zm-1.3 19.5h2L6.5 3.2H4.3l13.3 17.5Z" />
    </svg>
  ),
  instagram: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2">
      <rect x="3" y="3" width="18" height="18" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  ),
  tiktok: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12.5 0h3.9c.1 1.5.6 3.1 1.8 4.2 1.1 1.1 2.7 1.6 4.2 1.8V10c-1.4-.1-2.9-.4-4.2-1-.6-.3-1.1-.6-1.6-.9v8.7c-.1 1.4-.5 2.8-1.4 3.9-1.3 1.9-3.6 3.2-5.9 3.2-1.4.1-2.9-.3-4.1-1-2-1.2-3.4-3.4-3.6-5.7v-1.5c.2-1.9 1.1-3.7 2.6-5 1.7-1.4 4-2.1 6.2-1.7v4.4c-1-.3-2.2-.2-3 .4-.6.4-1.1 1-1.4 1.8-.2.5-.2 1.1-.1 1.6.2 1.6 1.8 3 3.5 2.9 1.1 0 2.2-.7 2.8-1.6.2-.3.4-.7.4-1.1.1-1.8.1-3.6.1-5.4V0Z" />
    </svg>
  ),
  link: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    </svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M7 8l5-5 5 5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  ),
  image: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.8" />
      <path d="m21 15-5-5L5 21" />
    </svg>
  ),
}
export const ShareIcon = I

/* ---------- pictures ---------- */

type Shown = { url: string; kind: PicKind; copied: boolean; file: string }

/**
 * Makes pictures ahead of the tap (a phone's share sheet only opens straight after a tap, not after a slow render),
 * then on the tap shares one as a file, or shows it on screen. `id` names a picture's content, so a changed one is drawn again.
 */
export function usePics() {
  const cache = useRef(new Map<string, Promise<Blob>>())
  const [shown, setShown] = useState<Shown | null>(null)
  const [busy, setBusy] = useState<PicKind | null>(null)
  const get = (id: string, make: () => Promise<Blob>) => {
    let p = cache.current.get(id)
    if (!p) {
      p = make()
      p.catch(() => cache.current.delete(id))
      cache.current.set(id, p)
    }
    return p
  }
  const prepare = (id: string, make: () => Promise<Blob>) => void get(id, make).catch(() => {})

  /** `link`: copied with the picture, for a story's Link sticker. */
  async function share(kind: PicKind, id: string, make: () => Promise<Blob>, o: { via: string; file: string; link?: string }) {
    const pending = get(id, make)
    setBusy(kind)
    const copied = o.link ? await copyText(o.link) : false
    let blob: Blob
    try {
      blob = await pending
    } catch {
      setBusy(null)
      return
    }
    setBusy(null)
    const file = new File([blob], o.file, { type: 'image/png' })
    if (coarse() && !inAppBrowser() && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] })
        track('pic_shared', { kind, via: o.via })
        return
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return
      }
    }
    track('pic_shown', { kind, via: o.via })
    setShown({ url: URL.createObjectURL(blob), kind, copied, file: o.file })
  }
  const close = () => {
    if (shown) URL.revokeObjectURL(shown.url)
    setShown(null)
  }
  /** The picture itself, for a preview: the same one share sends. */
  const load = (id: string, make: () => Promise<Blob>) => get(id, make)
  return { share, prepare, load, busy, shown, close }
}

/** An owner's link for Instagram: `utm_campaign` tells a story's visits from those of a DM. */
export const igUrl = (id: string, to: 'story' | 'dm') => `${shareUrl(id, 'instagram', 'owner')}&utm_campaign=${to}`

/** The post's own pictures: the story invite and, after New Year, how many cards came. */
export function useSharePic(post: SharePost) {
  const pics = usePics()
  const id = (k: PicKind) => `${k}:${post.id}:${post.letters.length}:${post.theme}:${post.name}`
  const make = (k: PicKind) => () => makeSharePic(k, picInput(post))
  return {
    ...pics,
    prepare: (k: PicKind) => pics.prepare(id(k), make(k)),
    picture: (k: PicKind) => pics.load(id(k), make(k)),
    share: (k: PicKind, via: string, who?: string) =>
      pics.share(k, id(k), make(k), {
        via,
        file: `akeomepost-${post.id}${k === 'result-square' ? '-sq' : ''}.png`,
        // Story pictures carry the link to the clipboard too, for the Link sticker.
        link: k === 'invite' ? shareUrl(post.id, via, who) : undefined,
      }),
  }
}

const PIC_NOTE: Record<PicKind, string> = {
  invite: 'Instagram・TikTokのストーリーに投稿しよう。',
  story: 'Instagramのストーリーに投稿しよう。',
  'result-story': 'Instagram・TikTokのストーリーに投稿しよう。',
  'result-square': 'X・LINE・Instagramの投稿に添えてどうぞ。',
  kanji: 'Instagram・TikTokのストーリーに投稿しよう。',
  kuji: 'Instagram・TikTokのストーリーに投稿しよう。',
}

/** The picture on screen: save it with a long press on a phone, or download it on a computer. */
export function PicViewer({ shown, post, onClose }: { shown: Shown; post: { id: string; name: string }; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const touch = coarse()
  const story = shown.kind !== 'result-square'
  const link = shown.copied ? 'リンクもコピーしたので、リンクスタンプに貼れます。' : ''
  return (
    <div className="pic-back" onClick={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label="シェア用の画像">
      <div className="pic-box">
        <img src={shown.url} alt={`${post.name}のシェア用画像`} className={story ? 'tall' : 'sq'} />
        <div className="pic-copy">
          <b>{touch ? '画像を長押しして保存' : '画像を保存して投稿しよう'}</b>
          <p>
            {PIC_NOTE[shown.kind]}
            {link}
            {(shown.kind === 'invite' || shown.kind === 'kanji') && `リンクを押せない人は、コード ${formatCode(post.id)} を akeomepost.com/code で入力すれば開けます。`}
          </p>
          <div className="pic-actions">
            <a className="btn btn-gold btn-small" href={shown.url} download={shown.file} onClick={() => track('pic_saved', { kind: shown.kind })}>
              画像を保存
            </a>
            <button className="btn btn-ghost btn-small" onClick={onClose}>
              閉じる
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ---------- the share buttons ---------- */

/**
 * LINE first and biggest (where New Year's greetings are sent), then Instagram, copy, the phone's own share sheet and X.
 * Instagram copies the link first: the visits of December 2026 showed people pasting links into Instagram (DMs, the
 * story Link sticker) rather than posting the story picture, which is offered after the copy. TikTok and X drew next to
 * no one; TikTok is left to the share sheet and the story picture.
 * `who` is 'owner' or 'friend'; friends get the same buttons without the story picture's sales pitch.
 * `group`: the LINE button names group chats, where one message reaches many friends.
 * `igFirst`: Instagram is the big button and LINE the first tile, for owners in Instagram's own browser. On 2026-12-25
 * 4 of the 9 people who made a post there sent it to no one, against none of the 8 elsewhere.
 * `onStory`: opens StorySheet. Owners get it as a button of its own, and the Instagram tile is then for DMs only: up to
 * 2026-12-25, 17 of 38 posts drew 225 of the 254 visits from Instagram, i.e. links put where many friends see them.
 * `onDm`: opens DmSheet, told whether the link was copied. With only a note under the tiles, one owner tapped DM 26 times
 * in 16 seconds.
 */
export function SharePanel({
  post, who, flash, pic, compact, group, igFirst, onStory, onDm,
}: { post: SharePost; who: 'owner' | 'friend'; flash: (t: string) => void; pic: ReturnType<typeof useSharePic>; compact?: boolean; group?: boolean; igFirst?: boolean; onStory?: () => void; onDm?: (copied: boolean) => void }) {
  const link = (via: string) => shareUrl(post.id, via, who)
  const text = who === 'owner' ? inviteText(post) : isUnlocked(post.season) ? `${post.name}に年賀状を届けよう📮 元旦を過ぎても、まだ間に合います` : `${post.name}に年賀状を届けよう📮 元旦まで封をしたまま届くポストです`
  const [canNative, setCanNative] = useState(false)
  const [igCopied, setIgCopied] = useState(false)
  useEffect(() => setCanNative(!!navigator.share && coarse()), [])
  const from = who
  const letters = lettersStep(post.letters.length)
  const sent = () => { if (who === 'owner') markLinkSent(post.id) }
  const copy = async () => {
    await copyText(link('copy'))
    sent()
    track('link_copied', { from, letters })
    flash(who === 'owner' ? 'リンクをコピーしました。グループに貼りつけよう！' : 'リンクをコピーしました')
  }
  const copying = useRef(false)
  const dm = async () => {
    if (copying.current) return
    copying.current = true
    const ok = await copyText(igUrl(post.id, 'dm'))
    copying.current = false
    if (ok) {
      track('link_shared', { from, via: 'instagram', to: 'dm', letters })
      sent()
    }
    onDm?.(ok)
  }
  const instagram = async () => {
    pic.prepare('invite')
    const ok = await copyText(link('instagram'))
    track('link_shared', { from, via: 'instagram', letters })
    sent()
    if (ok) setIgCopied(true)
    else pic.share('invite', 'instagram', who)
  }
  const line = () => {
    track('link_shared', { from, via: 'line', letters })
    sent()
    openOut(lineHref(text, link('line')))
  }
  const copied = igCopied && (
    <div className="send-ig" role="status">
      <b>リンクをコピーしました</b>
      <p>InstagramのDMか、ストーリーのリンクスタンプに貼ってね。</p>
      <button type="button" className="btn btn-ghost btn-small" onClick={() => pic.share('invite', 'instagram', who)} disabled={pic.busy === 'invite'}>
        ストーリー用の画像もつくる
      </button>
    </div>
  )
  const story = onStory && (
    <button type="button" className={`btn btn-ig ${igFirst ? 'send-main' : 'send-story'}`} onPointerEnter={() => pic.prepare('story')} onClick={onStory}>
      <span className="sh-ic">{I.instagram}</span>ストーリーに投稿する
    </button>
  )
  return (
    <div className={`send-panel${compact ? ' compact' : ''}`}>
      {igFirst && story ? story : igFirst ? (
        <button type="button" className="btn btn-ig send-main" onPointerEnter={() => pic.prepare('invite')} onClick={instagram}>
          <span className="sh-ic">{I.instagram}</span>Instagramで送る
        </button>
      ) : (
        <button type="button" className="btn btn-green send-main" onClick={line}>
          <span className="sh-ic">{I.line}</span>
          {group ? 'LINEのグループに送る' : 'LINEで送る'}
        </button>
      )}
      {igFirst && !story && copied}
      {!igFirst && story}
      <div className="send-grid">
        {igFirst && (
          <button type="button" className="send-tile t-line" onClick={line}>
            <span className="sh-ic">{I.line}</span>LINE
          </button>
        )}
        {(!igFirst || story) && (
          <button type="button" className="send-tile t-ig" onPointerEnter={onDm ? undefined : () => pic.prepare('invite')} onClick={onDm ? dm : instagram}>
            <span className="sh-ic">{I.instagram}</span>{onDm ? 'DM' : 'Instagram'}
          </button>
        )}
        <button type="button" className="send-tile t-copy" onClick={copy}>
          <span className="sh-ic">{I.link}</span>コピー
        </button>
        {canNative && (
          <button
            type="button"
            className="send-tile t-more"
            onClick={async () => {
              try {
                await navigator.share({ title: 'あけおめポスト', text, url: link('sheet') })
                track('link_shared', { from, via: 'native', letters })
                sent()
              } catch {}
            }}
          >
            <span className="sh-ic">{I.more}</span>その他
          </button>
        )}
        <button type="button" className="send-tile t-x" onClick={() => { track('link_shared', { from, via: 'x', letters }); sent(); openOut(xHref(who === 'owner' ? xInviteText(post) : text, link('x'))) }}>
          <span className="sh-ic">{I.x}</span>X
        </button>
      </div>
      {!igFirst && copied}
      {pic.busy === 'invite' && <p className="send-note">画像をつくっています…</p>}
      <p className="send-code">
        <span>コード</span>
        <b>{formatCode(post.id)}</b>
        <small>リンクが押せないSNSでは akeomepost.com/code で入力</small>
      </p>
    </div>
  )
}

/** A bottom sheet on phones, a card in the middle on computers. */
export function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-back" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal sheet" role="dialog" aria-modal="true" aria-label={title}>
        <span className="sheet-grip" aria-hidden="true" />
        <button className="x" onClick={onClose} aria-label="閉じる">
          ×
        </button>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}

/**
 * After the DM tile: says the link is copied and where to paste it. `copied` is false when the browser refused; the link
 * is then shown for a long press. Inside Instagram there is no app to open: the DMs are behind this browser.
 */
export function DmSheet({ post, copied, onClose }: { post: SharePost; copied: boolean; onClose: () => void }) {
  const [inside, setInside] = useState(false)
  useEffect(() => setInside(inAppBrowser() === 'instagram'), [])
  const url = igUrl(post.id, 'dm')
  return (
    <Sheet title={copied ? '✓ コピーしました' : 'リンクをコピーしてね'} onClose={onClose}>
      {!copied && <p className="story-link" role="status">長押しでコピーしてね<br /><span>{url}</span></p>}
      <ol className="step-how dm-how">
        <li>{inside ? <>この画面を閉じて、Instagramの<b>DM</b>を開く</> : <>Instagramの<b>DM</b>を開く</>}</li>
        <li>友だちやグループをえらぶ</li>
        <li>入力らんを<b>長押し</b>して、<b>貼りつけて送る</b></li>
      </ol>
      {!inside && (
        <button
          type="button"
          className="btn btn-ig dm-open"
          onClick={() => {
            track('dm_app_opened', { letters: lettersStep(post.letters.length) })
            openOut('https://www.instagram.com/direct/inbox/')
          }}
        >
          <span className="sh-ic">{I.instagram}</span>Instagramを開く
        </button>
      )}
    </Sheet>
  )
}

/**
 * Posting the link in an Instagram story, step by step: save the picture (it leaves room for the sticker), copy the link,
 * then put it in the story's Link sticker. The link counts as sent when it is copied, not when this opens.
 */
export function StorySheet({ post, from, pic, onClose }: { post: SharePost; from: string; pic: ReturnType<typeof useSharePic>; onClose: () => void }) {
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [hold, setHold] = useState(false)
  /** The browser refused to copy: show the link itself, to be copied with a long press. */
  const [manual, setManual] = useState(false)
  const letters = lettersStep(post.letters.length)
  useEffect(() => {
    let live = true
    let made = ''
    // Instagram's and LINE's own browsers can neither share nor download a file: the picture is saved with a long press.
    setHold(!!inAppBrowser())
    track('story_opened', { from, letters })
    pic.picture('story').then((b) => {
      if (!live) return
      made = URL.createObjectURL(b)
      setBlob(b)
      setUrl(made)
    }, () => live && setFailed(true))
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id])
  const save = async () => {
    if (!blob) return
    track('pic_saved', { kind: 'story' })
    if (!(await savePictures([blob], `akeomepost-${post.id}-story`))) setHold(true)
  }
  const copy = async () => {
    if (!(await copyText(igUrl(post.id, 'story')))) return setManual(true)
    setManual(false)
    if (!copied) track('link_shared', { from, via: 'instagram', to: 'story', letters })
    markLinkSent(post.id)
    setCopied(true)
  }
  return (
    <Sheet title="ストーリーに投稿する" onClose={onClose}>
      <div className="story-steps">
        {!failed && (
          <div className="story-pic">
            {url ? <img src={url} alt="ストーリー用の画像" /> : <span role="status">画像を<br />つくっています…</span>}
          </div>
        )}
        <ol className="step-how">
          {!failed && (
            <li>
              {hold ? <><b>画像を長押し</b>して保存</> : <b>画像を保存</b>}
              {!hold && <button type="button" className="btn btn-ghost btn-small" onClick={save} disabled={!blob}>保存する</button>}
            </li>
          )}
          <li>
            <b>リンクをコピー</b>
            <button type="button" className={`btn btn-small ${copied ? 'btn-ghost' : 'btn-gold'}`} onClick={copy}>{copied ? '✓ コピー済み' : 'コピーする'}</button>
            {manual && <span className="story-link" role="status">長押しでコピーしてね<br /><span>{igUrl(post.id, 'story')}</span></span>}
          </li>
          <li>
            Instagramでストーリーをつくり、<b>スタンプ</b>の<b>「リンク」</b>に貼りつける
          </li>
        </ol>
      </div>
      <p className="story-note">リンクは「ここから書いてね」の下に置いてね。</p>
    </Sheet>
  )
}

/** After New Year's Day: share how many cards came, as a picture. */
export function ResultShare({ post, opened, pic, flash }: { post: SharePost; opened: number; pic: ReturnType<typeof useSharePic>; flash: (t: string) => void }) {
  const n = post.letters.length
  useEffect(() => {
    if (n > 0) pic.prepare('result-square')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])
  if (n === 0) return null
  const text = `${n}通の年賀状が届きました🎍 友だちの年賀状が元旦にまとめて届く「あけおめポスト」`
  const site = 'https://akeomepost.com'
  return (
    <div className="send-card result-card">
      <h2>{n}通の年賀状が届きました！</h2>
      <p className="muted-light">{opened < n ? `のこり${n - opened}通。` : ''}届いた数を画像でシェアできます。年賀状の中身や名前は入りません。</p>
      <div className="send-grid">
        <button type="button" className="send-tile t-img" onClick={() => pic.share('result-square', 'square')} disabled={!!pic.busy}>
          <span className="sh-ic">{I.image}</span>シェア画像
        </button>
        <button type="button" className="send-tile t-ig" onPointerEnter={() => pic.prepare('result-story')} onTouchStart={() => pic.prepare('result-story')} onClick={() => pic.share('result-story', 'story')} disabled={!!pic.busy}>
          <span className="sh-ic">{I.instagram}</span>ストーリー
        </button>
        <button type="button" className="send-tile t-x" onClick={() => { track('result_shared', { via: 'x' }); openOut(xHref(text, site)) }}>
          <span className="sh-ic">{I.x}</span>X
        </button>
        <button type="button" className="send-tile t-line" onClick={() => { track('result_shared', { via: 'line' }); openOut(lineHref(text, site)) }}>
          <span className="sh-ic">{I.line}</span>LINE
        </button>
      </div>
      {pic.busy && <p className="send-note">画像をつくっています…</p>}
      <button
        type="button"
        className="btn-link send-copy-site"
        onClick={async () => {
          await copyText(`${text}\n${site}`)
          flash('コピーしました')
        }}
      >
        文章をコピー
      </button>
    </div>
  )
}
