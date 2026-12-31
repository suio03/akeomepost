import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'

const SITE_URL = 'https://akeomepost.com'
// Post pages (/p/…), "My posts", the operator page and the API are per-visitor: never prerendered or in the sitemap.
const PRIVATE = ['/p/', '/film/', '/my', '/api/', '/lab']

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart({
      prerender: {
        enabled: true,
        crawlLinks: true,
        autoSubfolderIndex: false,
        failOnError: true,
        filter: (page) => {
          const skip = page.path.includes('#') || PRIVATE.some((p) => page.path.startsWith(p))
          if (skip) page.sitemap = { ...page.sitemap, exclude: true }
          return !skip
        },
      },
      sitemap: { enabled: true, host: SITE_URL },
    }),
    viteReact(),
  ],
})
