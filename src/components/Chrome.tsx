import { Link } from '@tanstack/react-router'
import { useMemo, useState, type ComponentType, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { track } from '../lib/client'
import { Sticker } from './Sticker'

/** The mark: the first sunrise over the sea on an indigo tile with a gold rim and a thick bottom edge, same as the favicon. */
export function Logo() {
  return (
    <svg className="brand-mark" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id="lg-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2e4577" />
          <stop offset="1" stopColor="#22355e" />
        </linearGradient>
        <radialGradient id="lg-sun" cx=".42" cy=".3" r=".75">
          <stop offset="0" stopColor="#ffd0a0" />
          <stop offset=".4" stopColor="#f58250" />
          <stop offset="1" stopColor="#c2421f" />
        </radialGradient>
        <clipPath id="lg-tile">
          <rect x="8" y="6" width="104" height="100" rx="26" />
        </clipPath>
      </defs>
      <rect x="8" y="14" width="104" height="100" rx="26" fill="#0c1430" />
      <rect x="8" y="6" width="104" height="100" rx="26" fill="url(#lg-sky)" />
      <g clipPath="url(#lg-tile)">
        <circle cx="60" cy="68" r="40" fill="#f58250" opacity=".22" />
        <circle cx="60" cy="68" r="28" fill="url(#lg-sun)" />
        <rect x="8" y="68" width="104" height="40" fill="#1a2848" />
        <path d="M44 74h32M50 80h20M55 86h10" stroke="#f58250" strokeWidth="3.5" strokeLinecap="round" opacity=".75" />
        <path d="M8 80 q13 -8 26 0 t26 0 t26 0 t26 0" fill="none" stroke="#4b67a6" strokeWidth="5" strokeLinecap="round" />
        <path d="M8 95 q13 -8 26 0 t26 0 t26 0 t26 0" fill="none" stroke="#3b5288" strokeWidth="5" strokeLinecap="round" />
        <path d="M22 14h76a14 14 0 0 1 14 14v2H8v-2a14 14 0 0 1 14-14z" fill="#fff" opacity=".12" />
      </g>
      <rect x="11.5" y="9.5" width="97" height="93" rx="23" fill="none" stroke="#ebb84a" strokeWidth="3" />
    </svg>
  )
}

export function Header() {
  return (
    <header className="site-header">
      <div className="wrap">
        <Link to="/" className="brand">
          <Logo />
          <span>
            あけおめ<em>ポスト</em>
          </span>
        </Link>
        <nav className="nav">
          <a href="/#how" className="hide-sm">つかい方</a>
          <a href="/#faq" className="hide-sm">よくある質問</a>
          <Link to="/nengajo-template" className="hide-xs">
            <span className="hide-sm">年賀状</span>テンプレ<span className="hide-sm">ート</span>
          </Link>
          <AskLink />
          <Link to="/my">マイポスト</Link>
        </nav>
      </div>
      <div className="mizuhiki" aria-hidden="true" />
    </header>
  )
}

/**
 * 質問 in the header of every page, phones included: it opens over the page the visitor is stuck on. The sheet is loaded
 * when tapped; without it (no script yet, or a failed load) the link goes to the same section on the home page.
 */
function AskLink() {
  const [Ask, setAsk] = useState<ComponentType<{ onClose: () => void }> | null>(null)
  const [open, setOpen] = useState(false)
  const ask = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    track('qa_opened', { from: 'header' })
    setOpen(true)
    if (!Ask) import('./AskSheet').then((m) => setAsk(() => m.AskSheet)).catch(() => { location.href = '/#qa' })
  }
  return (
    <>
      <a href="/#qa" className="nav-ask" onClick={ask}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5z" />
          <path d="M10 9.4a2.5 2.5 0 0 1 4.8.8c0 1.6-2.4 2.1-2.4 3.2M12.4 16v.01" />
        </svg>
        質問
      </a>
      {/* In the body: the header sits below the bars that stick to the bottom of a post page. */}
      {open && Ask && createPortal(<Ask onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

export function Footer() {
  return (
    <footer className="site-footer">
      <svg className="footer-hills" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0 H1440 V30 C 1200 70 1000 20 760 44 S 300 70 0 34Z" fill="#f6f1e7" />
      </svg>
      <div className="wrap">
        <div className="footer-brand">
          <Link to="/" className="brand">
            <Logo />
            <span>
              あけおめ<em>ポスト</em>
            </span>
          </Link>
          <p>
            友だちの年賀状がひとつのポストに集まり、元旦にまとめて開けるサービス。
            <br />
            無料・登録不要。届いた年賀状は、印刷や画像で残せます。
          </p>
        </div>
        <nav>
          <Link to="/my">マイポスト</Link>
          <Link to="/code">コードで開く</Link>
          <Link to="/nengajo-template">年賀状テンプレート</Link>
          <a href="/#qa">質問・アイデア</a>
          <Link to="/pricing">料金</Link>
          <Link to="/privacy">プライバシー</Link>
          <Link to="/terms">利用規約</Link>
          <Link to="/tokushoho">特定商取引法に基づく表記</Link>
          <Link to="/content-policy">コンテンツポリシー</Link>
          <a href="mailto:contact@akeomepost.com">お問い合わせ：contact@akeomepost.com</a>
        </nav>
      </div>
    </footer>
  )
}

/** Dawn-sky banner for inner pages, in the same look as the home hero. */
export function PageHero({ title, sub, sticker }: { title: string; sub: string; sticker?: string }) {
  return (
    <section className="page-hero">
      <Twinkle count={22} />
      <div className="hero-sun" aria-hidden="true" />
      <Sea />
      <div className="narrow">
        {sticker && <Sticker s={sticker} className="page-hero-stk" decorative />}
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
    </section>
  )
}

/** Layered waves in front of the rising sun; the last layer is the page color. */
export function Sea() {
  return (
    <svg className="hero-sea" viewBox="0 0 1440 200" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 60 C 120 40 240 40 360 60 S 600 80 720 60 S 960 40 1080 60 S 1320 80 1440 60 V200 H0Z" fill="#1a2848" />
      <path d="M0 92 C 160 72 320 72 480 92 S 800 112 960 92 S 1280 72 1440 92 V200 H0Z" fill="#22355e" />
      <path d="M0 96 C 160 76 320 76 480 96 S 800 116 960 96 S 1280 76 1440 96" fill="none" stroke="#f58250" strokeOpacity=".45" strokeWidth="3" />
      <path d="M0 128 C 180 110 360 110 540 128 S 900 146 1080 128 S 1350 112 1440 124 V200 H0Z" fill="#2e4577" />
      <path d="M0 162 C 240 142 480 178 720 160 S 1200 142 1440 162 V200 H0Z" fill="#f6f1e7" />
    </svg>
  )
}

/** Twinkling stars in the dawn sky; still for reduced motion. Deterministic so SSR and hydration match. */
export function Twinkle({ count = 28 }: { count?: number }) {
  const stars = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const r = (n: number) => ((i * 9301 + n * 49297) % 233280) / 233280
        const size = 2 + r(1) * 3
        return {
          left: `${r(2) * 100}%`,
          top: `${r(5) * 100}%`,
          width: size,
          height: size,
          animationDuration: `${2.5 + r(3) * 3}s`,
          animationDelay: `-${r(4) * 5}s`,
        }
      }),
    [count],
  )
  return (
    <div className="twinkle" aria-hidden="true">
      {stars.map((s, i) => (
        <i key={i} style={s} />
      ))}
    </div>
  )
}

export function seo({ title, description, path, noindex }: { title: string; description: string; path: string; noindex?: boolean }) {
  const url = `https://akeomepost.com${path}`
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: url },
      { property: 'og:site_name', content: 'あけおめポスト' },
      { property: 'og:locale', content: 'ja_JP' },
      { property: 'og:image', content: 'https://akeomepost.com/og.png?v=2' },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'あけおめポスト：友だちの年賀状が集まって、元旦にまとめて開けるポスト' },
      { name: 'twitter:card', content: 'summary_large_image' },
      ...(noindex ? [{ name: 'robots', content: 'noindex' }] : []),
    ],
    links: noindex ? [] : [{ rel: 'canonical', href: url }],
  }
}
