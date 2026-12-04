import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: () =>
        new Response('User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /p/\nDisallow: /my\n\nSitemap: https://akeomepost.com/sitemap.xml\n', {
          headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
        }),
    },
  },
})
