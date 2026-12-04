import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { THEMES, type ThemeId, LIMITS } from '../lib/shared'
import { api, errorText, rememberOwned, track } from '../lib/client'

export const SWATCH: Record<ThemeId, { bg: string; r: string }> = {
  pine: { bg: '#1f4e3b', r: '#d63b35' },
  candy: { bg: '#fff5f1', r: '#c8242f' },
  frost: { bg: '#e8f2fb', r: '#2b4f86' },
  cocoa: { bg: '#f2e2c6', r: '#b8462f' },
}

export function CreateForm({ placement, compact }: { placement: string; compact?: boolean }) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [theme, setTheme] = useState<ThemeId>('candy')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('ポストの名前を入れてください。')
    setBusy(true)
    setError('')
    try {
      const r = await api<{ id: string; ownerKey: string }>('/p', { body: { name, theme } })
      rememberOwned(r.id, r.ownerKey, name.trim())
      track('post_created', { theme, placement })
      navigate({ to: '/p/$id', params: { id: r.id }, search: { new: 1 } })
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <form className={`create-card${compact ? ' compact' : ''}`} onSubmit={submit}>
      {!compact && (
        <>
          <h2>あけおめポストをつくる</h2>
          <p className="sub">10秒でできます。メールも登録もいりません。</p>
        </>
      )}
      <label className="field">
        ポストの名前
        <input
          className="input"
          value={name}
          maxLength={LIMITS.name}
          onChange={(e) => setName(e.target.value)}
          placeholder="例：ゆいのあけおめポスト"
          autoComplete="off"
        />
      </label>
      <div className="field" role="group" aria-label="デザイン">
        <b>デザイン</b>
        <div className="themes">
          {THEMES.map((t) => (
            <button
              type="button"
              key={t.id}
              className="theme-opt"
              aria-pressed={theme === t.id}
              onClick={() => setTheme(t.id)}
            >
              <span
                className="swatch"
                style={{ background: SWATCH[t.id].bg, ['--sw-r' as string]: SWATCH[t.id].r }}
              />
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <button className="btn btn-red" style={{ width: '100%' }} disabled={busy}>
        {busy ? 'ポストを立てています…' : '無料でポストをつくる'}
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  )
}
