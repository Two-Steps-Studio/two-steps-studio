import { MetadataRoute } from 'next'
import { LOCALES } from '@/lib/i18n'

// Every page lives under /pl or /en, so the page paths are listed once per
// locale - a bare '/profile/' never matched the real '/pl/profile'.
// /dashboard and /translations aren't auth-gated but are internal tooling.
const PAGE_PATHS = ['/profile/', '/settings/', '/notifications/', '/login/', '/registration', '/forgot-password', '/reset-password', '/dev/game/', '/dashboard/', '/translations/', '/admin/'];
const DISALLOW = [
  // Not /_next/: Google needs the JS and CSS there to render the pages.
  '/api/', '/auth/', '/unity-game/', '/ingest/',
  ...LOCALES.flatMap((lang) => PAGE_PATHS.map((path) => `/${lang}${path}`)),
];

// One rule for everyone, AI crawlers included (GPTBot, ClaudeBot,
// PerplexityBot, Google-Extended...): the public pages are meant to be
// found and cited. proxy.ts lets the same crawlers through.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: DISALLOW }],
    sitemap: 'https://twostepsstudio.gg/sitemap.xml',
  }
}
