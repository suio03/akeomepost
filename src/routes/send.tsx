import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { PageHero, seo } from '../components/Chrome'
import { api, errorText, rememberGift, track, writerKey } from '../lib/client'
import { LIMITS } from '../lib/shared'

// 先に出す年賀状: write to a friend who has no post yet. Naming the friend makes a post for them; the letter is then
// written on that post's page, which also gives the link the friend receives the post with.
export const Route = createFileRoute('/send')({
  head: () =>
    seo({
      title: '友だちに年賀状を先に出す｜あけおめポスト',
      description: 'ポストを持っていない友だちにも、こちらから年賀状を出せます。LINEでリンクを送ると友だちが受け取り、1月1日0時に開けられます。登録不要・無料。',
      path: '/send',
    }),
  component: SendPage,
})

function SendPage() {
  const navigate = useNavigate()
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const name = to.trim()
    if (!name) return setError('送る相手の名前を入れてください。')
    setBusy(true)
    setError('')
    try {
      const r = await api<{ id: string; giftKey: string }>('/gift', { body: { to: name, w: writerKey() } })
      rememberGift(r.id, r.giftKey, name)
      track('gift_started')
      navigate({ to: '/p/$id', params: { id: r.id }, search: {} })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }
  return (
    <>
      <PageHero title="友だちに、先に年賀状を出す" sub="ポストを持っていない友だちにも出せます" sticker="tsuru" />
      <div className="narrow">
        <form className="create-card code-card gift-form" onSubmit={submit}>
          <label className="field">
            だれに出しますか？
            <input
              className="input"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="例：ゆい"
              autoComplete="off"
              enterKeyHint="next"
              maxLength={LIMITS.giftTo}
              required
            />
          </label>
          <button className="btn btn-red" style={{ width: '100%' }} disabled={busy}>
            {busy ? '用意しています…' : '年賀状を書く'}
          </button>
          {error && <p className="error">{error}</p>}
          <p className="muted" style={{ margin: '14px 0 0', fontSize: '0.9rem' }}>
            相手に見える名前です。あだ名でも大丈夫。無料で、メールも登録もいりません。
          </p>
        </form>
        <ol className="gift-steps">
          <li><b>1</b>年賀状を書く。切手をえらんで、ひとこと。絵や写真も1枚そえられます。</li>
          <li><b>2</b>できたリンクを、LINEで相手に送る。</li>
          <li><b>3</b>相手が受け取ると、相手のポストができます。中身は1月1日0時まで開きません。</li>
          <li><b>4</b>あなたもポストを持っていれば、相手から返事の年賀状が届きます。</li>
        </ol>
      </div>
    </>
  )
}
