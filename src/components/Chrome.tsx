import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { Sticker } from './Sticker'

/** The mark: a round-topped red post with a letter half dropped into its slot. */
export function Logo() {
  return (
    <svg className="brand-mark" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id="lg-front" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ef5247" />
          <stop offset="1" stopColor="#b3261f" />
        </linearGradient>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="1" stopColor="#e2a93b" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="110" rx="34" ry="6" fill="#000" opacity=".18" />
      <rect x="44" y="92" width="32" height="16" rx="3" fill="#7e1914" />
      <path d="M26 46a34 30 0 0 1 68 0v48a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6z" fill="url(#lg-front)" />
      <path d="M26 46a34 30 0 0 1 68 0v4H26z" fill="#f26a5c" />
      <rect x="22" y="44" width="76" height="8" rx="4" fill="url(#lg-gold)" />
      <rect x="38" y="62" width="44" height="7" rx="3.5" fill="#4a0e0b" />
      <g transform="rotate(-8 60 50)">
        <rect x="42" y="28" width="36" height="38" rx="3" fill="#fffaf1" stroke="#e7dcc7" strokeWidth="1.5" />
        <path d="M42 31l18 14 18-14" fill="none" stroke="#e7dcc7" strokeWidth="2" />
        <circle cx="60" cy="47" r="6" fill="#d63b35" />
      </g>
      <rect x="38" y="64" width="44" height="5" fill="#4a0e0b" />
      <rect x="44" y="78" width="32" height="10" rx="2" fill="#fffaf1" opacity=".9" />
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
          <Link to="/my">マイポスト</Link>
        </nav>
      </div>
      <div className="mizuhiki" aria-hidden="true" />
    </header>
  )
}

export function Footer() {
  return (
    <footer className="site-footer">
      <svg className="footer-hills" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0 H1440 V30 C 1200 70 1000 20 760 44 S 300 70 0 34Z" fill="#fbf4e6" />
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
            友だちの年賀状がひとつのポストに集まり、元旦にいっしょに開くサービス。
            <br />
            無料・登録不要。年賀状は1月31日を過ぎるとすべて削除されます。
          </p>
        </div>
        <nav>
          <Link to="/my">マイポスト</Link>
          <Link to="/privacy">プライバシー</Link>
          <Link to="/terms">利用規約</Link>
          <a href="mailto:contact@akeomepost.com">お問い合わせ</a>
        </nav>
      </div>
    </footer>
  )
}

/** Night-sky banner for inner pages, in the same look as the home hero. */
export function PageHero({ title, sub, sticker }: { title: string; sub: string; sticker?: string }) {
  return (
    <section className="page-hero">
      <Snow count={16} />
      <svg className="hero-hills" viewBox="0 0 1440 200" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 110 C 220 50 420 130 640 90 S 1040 30 1240 90 S 1400 80 1440 70 V200 H0Z" fill="#fff" opacity=".07" />
        <path d="M0 150 C 300 110 520 170 820 140 S 1240 110 1440 150 V200 H0Z" fill="#fbf4e6" />
      </svg>
      <div className="narrow">
        {sticker && <Sticker s={sticker} className="page-hero-stk" decorative />}
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
    </section>
  )
}

/** Light CSS snowfall; hidden for reduced motion. Deterministic so SSR and hydration match. */
export function Snow({ count = 28 }: { count?: number }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const r = (n: number) => ((i * 9301 + n * 49297) % 233280) / 233280
        const size = 3 + r(1) * 5
        return {
          left: `${r(2) * 100}%`,
          width: size,
          height: size,
          animationDuration: `${9 + r(3) * 12}s`,
          animationDelay: `-${r(4) * 20}s`,
          opacity: 0.35 + r(5) * 0.5,
        }
      }),
    [count],
  )
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((s, i) => (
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
      { property: 'og:image', content: 'https://akeomepost.com/og.png' },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'あけおめポスト：友だちの年賀状が集まって、元旦にいっしょに開くポスト' },
      { name: 'twitter:card', content: 'summary_large_image' },
      ...(noindex ? [{ name: 'robots', content: 'noindex' }] : []),
    ],
    links: noindex ? [] : [{ rel: 'canonical', href: url }],
  }
}
