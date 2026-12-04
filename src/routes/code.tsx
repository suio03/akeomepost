import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { PageHero, seo } from '../components/Chrome'
import { api, errorText, track } from '../lib/client'
import { parseCode } from '../lib/shared'

// Friends who saw a post on Instagram or TikTok, where the link can't be tapped, type the code from the picture here.
export const Route = createFileRoute('/code')({
  head: () =>
    seo({
      title: 'コードでポストを開く｜あけおめポスト',
      description: 'Instagram・TikTokで見たあけおめポストのコード（8文字）を入力すると、そのポストが開きます。',
      path: '/code',
    }),
  component: CodePage,
})

function CodePage() {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const id = parseCode(value)
    if (!id) {
      setError('コードは英数字8文字です（例：7RJC UGNZ）。もう一度たしかめてね。')
      return
    }
    setBusy(true)
    try {
      await api(`/p/${id}`)
      track('code_opened')
      navigate({ to: '/p/$id', params: { id } })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }
  return (
    <>
      <PageHero title="コードでポストを開く" sub="画像に書かれた8文字のコードを入力してね" sticker="omikuji" />
      <div className="narrow">
        <form className="create-card code-card" onSubmit={submit}>
          <label className="field">
            コード
            <input
              className="input code-input"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="7RJC UGNZ"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              inputMode="text"
              enterKeyHint="go"
              maxLength={80}
              required
            />
          </label>
          <button className="btn btn-red" style={{ width: '100%' }} disabled={busy}>
            {busy ? '開いています…' : 'ポストを開く'}
          </button>
          {error && <p className="error">{error}</p>}
          <p className="muted" style={{ margin: '14px 0 0', fontSize: '0.9rem' }}>
            大文字・小文字やスペースはどちらでも大丈夫。リンクを貼りつけても開けます。
          </p>
        </form>
      </div>
    </>
  )
}
