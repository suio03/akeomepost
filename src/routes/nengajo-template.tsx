import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { CardFace } from '../components/CardFace'
import { Sea, Twinkle, seo } from '../components/Chrome'
import { Sticker } from '../components/Sticker'
import { inAppBrowser, savePictures, track } from '../lib/client'
import { DESIGNS, GREETS, STICKERS, STICKER_ART, TONES, etoOf, warekiOf } from '../lib/shared'

// 年賀状テンプレート: anyone makes the picture side of a 年賀状 from the same parts a letter in a post uses (stamp, layout,
// greeting, colour) and keeps it as a hagaki-size picture or prints it. Registered as a ChatGPT experiment
// (gpt-researcher experiments/2026-12-14-akeomepost-nengajo-template.md): title, H1 and the first sentence stay as they are
// until 14 days after launch.
const YEAR = 2027
const TITLE = '年賀状 2027 無料テンプレート｜登録不要・スマホで作ってダウンロード・印刷'
const LEAD =
  '2027年（令和九年・未年）の年賀状を、登録不要・無料のテンプレートで。スマホで絵柄・デザイン・賀詞・色を選ぶだけで、はがきサイズ（100×148mm）の画像をダウンロードしたり、そのまま印刷したりできます。'

const FAQ = [
  { q: '本当に無料ですか？登録はいりますか？', a: 'すべて無料で、会員登録・メールアドレス・アプリのインストールはいりません。作った画像に広告やロゴは入りません。' },
  { q: '画像の大きさは？', a: '1000×1480ピクセルのPNG画像です。はがき（100×148mm）に印刷すると約254dpiで、家庭のプリンターできれいに印刷できます。' },
  { q: '家のプリンターで印刷するには？', a: '「印刷する」を押すと、はがきサイズ1枚で印刷画面が開きます。用紙サイズを「はがき」、余白を「なし（フチなし）」にして、年賀はがきの裏面（絵柄面）に印刷してください。ダウンロードした画像を、プリンターのアプリで印刷することもできます。' },
  { q: 'LINEやメールで送れますか？', a: 'はい。スマホでは「画像をダウンロード」から写真に保存したり、そのままLINEに送ったりできます。LINEの中で開いているときは、画像を長押しして保存してください。' },
  { q: '写真は入れられますか？', a: 'このテンプレートでは入れられません。写真やイラストを添えたいときは、あけおめポストで友だちに年賀状を書くと、写真やお絵かきを1枚つけられます。' },
  { q: '宛名面（住所）も作れますか？', a: '作れるのは絵柄面だけです。宛名は手書きか、プリンターの宛名印刷をお使いください。住所を知らない友だちには、あけおめポストのリンクで年賀状を届けられます。' },
]

export const Route = createFileRoute('/nengajo-template')({
  head: () => {
    const s = seo({ title: TITLE, description: LEAD, path: '/nengajo-template' })
    return {
      ...s,
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
          }),
        },
      ],
    }
  },
  component: TemplatePage,
})

function TemplatePage() {
  const [sticker, setSticker] = useState<string>('hitsuji')
  const [design, setDesign] = useState<string>('fude')
  const [greet, setGreet] = useState<string>('kinga')
  const [tone, setTone] = useState<string>('washi')
  const [busy, setBusy] = useState<'' | 'save' | 'print'>('')
  const [shown, setShown] = useState<string | null>(null)
  const [printing, setPrinting] = useState<string | null>(null)
  const [error, setError] = useState('')
  const choice = { sticker, greet, tone, design }
  const props = { sticker, greet, tone, design }

  useEffect(() => () => {
    if (shown) URL.revokeObjectURL(shown)
  }, [shown])

  async function picture() {
    const { makeTemplatePic } = await import('../lib/templatePic')
    return makeTemplatePic(choice, YEAR)
  }

  async function save() {
    setBusy('save')
    setError('')
    try {
      const blob = await picture()
      track('template_saved', props)
      if (!(await savePictures([blob], `nengajo-${YEAR}`))) setShown(URL.createObjectURL(blob))
    } catch {
      setError('画像を作れませんでした。もう一度お試しください。')
    }
    setBusy('')
  }

  async function print() {
    if (inAppBrowser()) {
      setError('LINEなどアプリの中では印刷できません。「画像をダウンロード」で保存するか、SafariやChromeで開いてください。')
      return
    }
    setBusy('print')
    setError('')
    try {
      const blob = await picture()
      track('template_printed', props)
      setPrinting(URL.createObjectURL(blob))
    } catch {
      setError('画像を作れませんでした。もう一度お試しください。')
      setBusy('')
    }
  }

  return (
    <>
      <section className="page-hero tpl-hero no-print">
        <Twinkle count={22} />
        <div className="hero-sun" aria-hidden="true" />
        <div className="narrow">
          <h1>年賀状 2027 無料テンプレート<span className="tpl-nw">（登録不要）</span></h1>
          <p className="tpl-lead">{LEAD}</p>
        </div>
        <Sea />
      </section>

      <div className="narrow no-print">
        <div className="create-card tpl-card">
          <div className="tpl-maker">
            <div className="tpl-preview">
              <CardFace {...props} year={YEAR} />
              <p className="hint">はがき 100×148mm<br />{warekiOf(YEAR)}・{etoOf(YEAR)}年</p>
            </div>
            <div className="tpl-opts">
              <div className="field">
                <b>絵柄</b>
                <div className="sticker-grid tpl-stickers">
                  {STICKERS.map((s) => (
                    <button type="button" key={s} aria-pressed={sticker === s} onClick={() => setSticker(s)} aria-label={`絵柄：${STICKER_ART[s]?.name ?? s}`}>
                      <Sticker s={s} decorative />
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <b>デザイン</b>
                <div className="face-greets" role="group" aria-label="デザイン">
                  {DESIGNS.map((d) => (
                    <button type="button" key={d.id} aria-pressed={design === d.id} onClick={() => setDesign(d.id)}>{d.label}</button>
                  ))}
                </div>
              </div>
              <div className="field">
                <b>賀詞</b>
                <div className="face-greets" role="group" aria-label="賀詞">
                  {GREETS.map((g) => (
                    <button type="button" key={g.id} aria-pressed={greet === g.id} onClick={() => setGreet(g.id)}>{g.label}</button>
                  ))}
                </div>
              </div>
              <div className="field">
                <b>色</b>
                <div className="face-tones" role="group" aria-label="色">
                  {TONES.map((t) => (
                    <button type="button" key={t.id} aria-pressed={tone === t.id} onClick={() => setTone(t.id)} aria-label={`色：${t.label}`} style={{ background: t.bg }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="tpl-actions">
            <button type="button" className="btn btn-red" onClick={save} disabled={!!busy}>
              {busy === 'save' ? '画像を作っています…' : '画像をダウンロード'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={print} disabled={!!busy}>
              {busy === 'print' ? '用意しています…' : 'はがきに印刷する'}
            </button>
          </div>
          {error && <p className="error">{error}</p>}
          {shown && (
            <div className="tpl-shown">
              <p className="hint">画像を長押しして保存してください。</p>
              <img src={shown} alt="作った年賀状の画像" width={500} height={740} />
            </div>
          )}
        </div>
      </div>

      <section className="block narrow no-print">
        <div className="section-head">
          <h2>登録不要で年賀状を作成する3ステップ</h2>
        </div>
        <ol className="tpl-steps">
          <li><b>絵柄を選ぶ</b>干支のひつじ、門松、鏡餅、富士山など24種類から。</li>
          <li><b>デザイン・賀詞・色を選ぶ</b>デザインは4種類（いつもの・筆・丸窓・初日の出）、賀詞は「謹賀新年」「あけましておめでとう！」など6種類、色は5色。上司や先生には「謹んで新春のお慶びを申し上げます」も選べます。</li>
          <li><b>ダウンロードか印刷</b>はがきサイズのPNG画像で保存してLINEで送るか、そのまま年賀はがきに印刷。日付は「{warekiOf(YEAR)} 元旦」、{etoOf(YEAR)}の落款入りです。</li>
        </ol>
      </section>

      <section className="block narrow faq no-print">
        <div className="section-head">
          <h2>年賀状テンプレートのよくある質問</h2>
        </div>
        {FAQ.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>

      <section className="wrap no-print">
        <div className="cta-band">
          <Twinkle count={18} />
          <Sticker s="kadomatsu" className="cta-stk s1" decorative />
          <Sticker s="hitsuji" className="cta-stk s3" decorative />
          <h2>友だちからの年賀状も、集めてみませんか</h2>
          <p>あけおめポストは、友だちの年賀状がひとつのポストに集まり、元旦にまとめて開けるサービス。住所を知らない相手にもリンクで届きます。無料・登録不要。</p>
          <Link to="/" className="btn btn-gold" onClick={() => track('template_to_post')}>
            あけおめポストをつくる
          </Link>
        </div>
      </section>

      {printing && (
        <div className="tpl-print">
          {/* Only on this page: one hagaki, no margins. */}
          <style>{'@media print { @page { size: 100mm 148mm; margin: 0; } }'}</style>
          <img
            src={printing}
            alt=""
            onLoad={() => {
              setBusy('')
              window.print()
            }}
          />
        </div>
      )}
    </>
  )
}
