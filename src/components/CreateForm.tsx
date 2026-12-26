import { useNavigate } from '@tanstack/react-router'
import { useState, type ReactNode } from 'react'
import { THEMES, type RewardId, type ThemeId, LIMITS } from '../lib/shared'
import { api, errorText, linkReply, rememberOwned, track } from '../lib/client'

export const SWATCH: Record<ThemeId | RewardId, { bg: string; r: string }> = {
  frost: { bg: '#22355e', r: '#dd5530' },
  candy: { bg: '#c2421f', r: '#ebb84a' },
  pine: { bg: '#1f4035', r: '#ebb84a' },
  cocoa: { bg: '#e2c393', r: '#a8743c' },
  take: { bg: '#5fbfa8', r: '#f4ffd9' },
  ume: { bg: '#d9648c', r: '#fff1f5' },
  kin: { bg: '#e0b445', r: '#fff6d6' },
  fuji: { bg: 'linear-gradient(#3a2f6e, #c84a34)', r: '#ffd9a0' },
}

/**
 * `replyTo`: the post the visitor just wrote to. Once the new post exists, its owner is told about it,
 * so they can write back.
 */
/**
 * `preview`: drawn above the fields, live with what is typed and picked.
 * `dots`: the design picker as four colour dots (for the short form after writing a letter).
 */
export function CreateForm({
  placement, compact, initialName = '', replyTo, submitLabel, preview, dots,
}: {
  placement: string; compact?: boolean; initialName?: string; replyTo?: string; submitLabel?: string
  preview?: (name: string, theme: ThemeId) => ReactNode; dots?: boolean
}) {
  const navigate = useNavigate()
  const [name, setName] = useState(initialName)
  const [theme, setTheme] = useState<ThemeId>('frost')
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
      if (replyTo) {
        await linkReply(replyTo, r.id, r.ownerKey).then(
          () => track('reply_linked', { via: 'new' }),
          () => {},
        )
        // The new post's page offers an お守り for the letter just written (experiment invite_first).
        try { localStorage.setItem(`ap_wrote_to:${r.id}`, replyTo) } catch {}
      }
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
      {preview?.(name.trim(), theme)}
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
      {dots ? (
        <div className="field dot-row" role="group" aria-label="デザイン">
          <b>色</b>
          {THEMES.map((t) => (
            <button
              type="button"
              key={t.id}
              className="theme-dot"
              aria-pressed={theme === t.id}
              aria-label={t.label}
              title={t.label}
              onClick={() => setTheme(t.id)}
            >
              <span className="swatch" style={{ background: SWATCH[t.id].bg, ['--sw-r' as string]: SWATCH[t.id].r }} />
            </button>
          ))}
        </div>
      ) : (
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
      )}
      <button className="btn btn-red" style={{ width: '100%' }} disabled={busy}>
        {busy ? 'ポストを立てています…' : (submitLabel ?? '無料でポストをつくる')}
      </button>
      {dots && <p className="create-note">10秒でできます。メールも登録もいりません。</p>}
      {error && <p className="error">{error}</p>}
    </form>
  )
}
