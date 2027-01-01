import { useEffect, useState, type FormEvent } from 'react'
import { LIMITS } from '../lib/shared'
import { ApiError, api, track } from '../lib/client'

/** One question or reply, as /api/qa gives it. */
type Item = { id: number; parent: number | null; name: string | null; body: string; owner: boolean; at: number }

const ERRORS: Record<string, string> = {
  body_required: '内容を入力してください。',
  no_links: 'リンクや連絡先（メール・電話番号）は書けません。',
  staff_name: '運営とまちがえやすい名前は使えません。別の名前にしてください。',
  filler: '同じ文字のくり返しが多すぎます。内容を書いてください。',
  qa_blocked: 'このネットワークからは投稿できません。',
  report_limit: '今日はこれ以上報告できません。',
  limit: '今日はこれ以上投稿できません。また明日どうぞ。',
  not_found: '返信先が見つかりませんでした。ページを再読み込みしてください。',
}

/** Threads shown at first, and added by each tap on もっと見る: 31 of them took 15,700 px on a phone (2026-12-31). */
const FIRST = 3
const MORE = 10

function ago(at: number, now: number) {
  const m = Math.floor((now - at) / 60000)
  if (m < 1) return 'たった今'
  if (m < 60) return `${m}分前`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}時間前`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d}日前`
  const t = new Date(at)
  return `${t.getFullYear()}年${t.getMonth() + 1}月${t.getDate()}日`
}

/**
 * 質問・アイデア: anyone can ask how something works or wish for a feature, and read the answers. Replies are one level
 * deep; the site's own answers carry 運営. Loaded after the page, so the home page itself stays static.
 */
export function Questions({ from = 'home' }: { from?: 'home' | 'post' | 'letter' | 'header' }) {
  const inSheet = from !== 'home'
  const [items, setItems] = useState<Item[] | null>(null)
  const [total, setTotal] = useState(0)
  const [replyTo, setReplyTo] = useState<number | null>(null)
  const [show, setShow] = useState(FIRST)
  const now = Date.now()

  useEffect(() => {
    api<{ items: Item[]; total: number }>('/qa')
      .then((r) => { setItems(r.items); setTotal(r.total) })
      .catch(() => setItems([]))
  }, [])

  const added = (it: Item) => {
    setItems((xs) => [...(xs ?? []), it])
    setTotal((n) => n + 1)
    // A new question goes on top without pushing out one that was on screen.
    if (it.parent === null) setShow((n) => n + 1)
    setReplyTo(null)
  }
  const threads = (items ?? []).filter((x) => x.parent === null).sort((a, b) => b.at - a.at)
  const replies = (id: number) => (items ?? []).filter((x) => x.parent === id).sort((a, b) => a.at - b.at)

  const body = (
    <>
      <QaForm onDone={added} from={from} />
      {items === null ? null : threads.length === 0 ? (
        <p className="qa-empty">まだ質問はありません。最初のひとつをどうぞ。</p>
      ) : (
        <ol className="qa-list">
          {threads.slice(0, show).map((q) => (
            <li key={q.id} className="qa-thread">
              <Entry it={q} now={now} onReply={() => setReplyTo(replyTo === q.id ? null : q.id)} />
              {(replies(q.id).length > 0 || replyTo === q.id) && (
                <ol className="qa-replies">
                  {replies(q.id).map((r) => (
                    <li key={r.id}>
                      <Entry it={r} now={now} onReply={() => setReplyTo(replyTo === q.id ? null : q.id)} />
                    </li>
                  ))}
                  {replyTo === q.id && (
                    <li>
                      <QaForm parent={q.id} onDone={added} onCancel={() => setReplyTo(null)} from={from} />
                    </li>
                  )}
                </ol>
              )}
            </li>
          ))}
        </ol>
      )}
      {threads.length > show && (
        <button type="button" className="btn btn-ghost btn-small qa-more" onClick={() => { track('qa_more', { from, shown: show }); setShow(show + MORE) }}>
          もっと見る（あと{threads.length - show}件）
        </button>
      )}
    </>
  )
  // Away from the home page's section it opens in a sheet, which carries the title; the answers below show it's a real person replying.
  if (inSheet) {
    return (
      <div className="qa qa-sheet" data-nosnippet="">
        <p className="muted qa-lead">投函できない、画面が動かないなど、困ったことがあれば書いてください。運営が返信します。返信はここと、トップページの「質問・アイデア」で見られます。</p>
        {body}
      </div>
    )
  }
  return (
    // data-nosnippet: visitors' words never show up as the site's description in search results.
    <section className="block narrow qa" id="qa" data-nosnippet="">
      <div className="section-head">
        <h2>質問・アイデア{total > 0 && <span className="qa-count">{total}</span>}</h2>
        <p>使い方でわからないことや、ほしい機能があれば気軽にどうぞ。運営が返信します。</p>
      </div>
      {body}
    </section>
  )
}

function Entry({ it, now, onReply }: { it: Item; now: number; onReply: () => void }) {
  return (
    <article className="qa-entry">
      <p className="qa-meta">
        <b>{it.owner ? 'あけおめポスト' : it.name || '匿名'}</b>
        {it.owner && <span className="qa-badge">運営</span>}
        <time dateTime={new Date(it.at).toISOString()}>{ago(it.at, now)}</time>
      </p>
      <p className="qa-body">{it.body}</p>
      <div className="qa-acts">
        <button type="button" className="btn-link qa-reply" onClick={onReply}>返信</button>
        {!it.owner && <Report id={it.id} />}
      </div>
    </article>
  )
}

/** Reporting an entry takes a second tap, so a slip of the finger doesn't send one. */
function Report({ id }: { id: number }) {
  const [step, setStep] = useState<'idle' | 'ask' | 'busy' | 'done'>('idle')
  const [error, setError] = useState('')
  async function send() {
    setStep('busy')
    setError('')
    try {
      await api(`/qa/${id}/report`, { body: {} })
      track('qa_reported')
      setStep('done')
    } catch (err) {
      const code = err instanceof ApiError ? err.code : ''
      // Already hidden by others' reports: nothing left to do.
      if (code === 'not_found') return setStep('done')
      setError(ERRORS[code] ?? '報告できませんでした。時間をおいてもう一度お試しください。')
      setStep('idle')
    }
  }
  if (step === 'done') return <span className="qa-said" role="status">報告しました。運営が確認します。</span>
  if (step === 'idle') {
    return (
      <>
        <button type="button" className="btn-link qa-report" onClick={() => setStep('ask')}>報告</button>
        {error && <span className="error" role="alert">{error}</span>}
      </>
    )
  }
  return (
    <span className="qa-ask">
      悪口や迷惑な投稿ですか？
      <button type="button" className="btn-link" disabled={step === 'busy'} onClick={send}>報告する</button>
      <button type="button" className="btn-link" disabled={step === 'busy'} onClick={() => setStep('idle')}>やめる</button>
    </span>
  )
}

function QaForm({ parent, onDone, onCancel, from }: { parent?: number; onDone: (it: Item) => void; onCancel?: () => void; from: string }) {
  const [name, setName] = useState('')
  const [body, setBody] = useState('')
  const [trap, setTrap] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!body.trim()) return setError(ERRORS.body_required)
    setBusy(true)
    setError('')
    try {
      const r = await api<{ item: Item | null }>('/qa', { body: { name, body, parent, website: trap } })
      if (r.item) onDone(r.item)
      setBody('')
      track('qa_posted', { reply: !!parent, from })
    } catch (err) {
      setError(ERRORS[err instanceof ApiError ? err.code : ''] ?? '送信できませんでした。時間をおいてもう一度お試しください。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={`qa-form${parent ? ' is-reply' : ''}`} onSubmit={submit}>
      <label className="field">
        名前 <span className="hint">（任意）</span>
        <input className="input" value={name} maxLength={LIMITS.qaName} onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
      </label>
      <label className="field">
        {parent ? '返信' : '内容'}
        <textarea
          className="input" value={body} maxLength={LIMITS.qaBody} onChange={(e) => setBody(e.target.value)} autoFocus={!!parent}
          placeholder={parent ? '' : '使い方の質問や、ほしい機能など（友だちへのメッセージは、ここではなく年賀状に）'}
        />
      </label>
      {/* Hidden from people; bots that fill every field give themselves away. */}
      <input className="qa-trap" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} name="website" />
      <p className="hint qa-note">ここに書いた内容は誰でも見られます。リンクや連絡先は書けません。</p>
      {error && <p className="error">{error}</p>}
      <div className="qa-actions">
        <button type="submit" className="btn btn-red btn-small" disabled={busy}>{busy ? '送信中…' : parent ? '返信する' : '投稿する'}</button>
        {onCancel && <button type="button" className="btn-link" onClick={onCancel}>やめる</button>}
      </div>
    </form>
  )
}
