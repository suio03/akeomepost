import { HeadContent, Link, Scripts, createRootRoute } from '@tanstack/react-router'
import { Footer, Header } from '../components/Chrome'
import { Diagnostics } from '../components/Diagnostics'
import '../lib/domGuard'
import appCss from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#121c37' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    ],
    scripts: [
      {
        // Recount (recount.tools)
        src: 'https://recount.tools/js/script.js',
        defer: true,
        'data-domain': 'akeomepost.com',
      },
      {
        children:
          'window.plausible=window.plausible||function(){(window.plausible.q=window.plausible.q||[]).push(arguments)}',
      },
      {
        // Google AdSense. No ad shows until the site is approved and units or Auto ads are set up in AdSense.
        src: 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8372997811102254',
        async: true,
        crossOrigin: 'anonymous',
      },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: () => (
    <div className="narrow loading">
      <h1>ページが見つかりません</h1>
      <Link to="/" className="btn btn-red">
        あけおめポストをつくる
      </Link>
    </div>
  ),
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <head>
        <HeadContent />
      </head>
      <body>
        <Header />
        <main>{children}</main>
        <Footer />
        <Diagnostics />
        <Scripts />
      </body>
    </html>
  )
}
