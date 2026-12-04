import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'
import { Sticker } from './Sticker'

/** The mark: a 年賀はがき with the rising sun over a wave, tilted like it is being dropped in. */
export function Logo() {
  return (
    <svg className="brand-mark" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <radialGradient id="lg-sun" cx=".42" cy=".34" r=".7">
          <stop offset="0" stopColor="#ffc58f" />
          <stop offset=".45" stopColor="#f0703f" />
          <stop offset="1" stopColor="#c2421f" />
        </radialGradient>
        <clipPath id="lg-card">
          <rect x="30" y="14" width="60" height="88" rx="6" />
        </clipPath>
      </defs>
      <g transform="rotate(-8 60 60)">
        <rect x="30" y="20" width="60" height="88" rx="6" fill="#c9b893" />
        <rect x="30" y="14" width="60" height="88" rx="6" fill="#fffdf8" />
        <g clipPath="url(#lg-card)">
          <circle cx="60" cy="64" r="17" fill="url(#lg-sun)" />
          <rect x="30" y="64" width="60" height="40" fill="#22355e" />
          <path d="M30 74 q7.5 -6 15 0 t15 0 t15 0 t15 0" fill="none" stroke="#4b67a6" strokeWidth="3" />
          <path d="M30 86 q7.5 -6 15 0 t15 0 t15 0 t15 0" fill="none" stroke="#3b5288" strokeWidth="3" />
        </g>
        <rect x="68" y="22" width="15" height="18" rx="1.5" fill="none" stroke="#dd5530" strokeWidth="2" strokeDasharray="3 2" />
        <rect x="38" y="24" width="5" height="7" fill="none" stroke="#dd5530" strokeWidth="1.6" />
        <rect x="45" y="24" width="5" height="7" fill="none" stroke="#dd5530" strokeWidth="1.6" />
        <rect x="52" y="24" width="5" height="7" fill="none" stroke="#dd5530" strokeWidth="1.6" />
      </g>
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
