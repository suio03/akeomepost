import { HeadContent, Link, Scripts, createRootRoute } from '@tanstack/react-router'
import { Footer, Header } from '../components/Chrome'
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
        // Recount (recount.tools); data-mirror also sends every event to Plausible (actone.app) until it is retired.
        src: 'https://recount.tools/js/script.js',
        defer: true,
        'data-domain': 'akeomepost.com',
        'data-mirror': 'https://actone.app/api/event',
      },
      {
        children:
          'window.plausible=window.plausible||function(){(window.plausible.q=window.plausible.q||[]).push(arguments)}',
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
        <Scripts />
      </body>
    </html>
  )
}
