import type { NextConfig } from "next";

// Our Supabase address: *.supabase.co on their platform, our own domain when
// self-hosted (tss-supabase/). Read at build time, like the browser bundle's.
// supabase.co stays allowed for links saved before the move.
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL) : null;
const supabaseConnect = supabase ? ` ${supabase.origin} ${supabase.origin.replace(/^http/, "ws")}` : "";

const nextConfig: NextConfig = {
  turbopack: {},
  // Self-contained Node server (`.next/standalone`): the Docker image
  // (Dockerfile) runs it without the full node_modules tree.
  output: 'standalone',
  poweredByHeader: false,
  // PostHog's API uses trailing slashes; without this Next would redirect
  // /ingest/e/ to /ingest/e before the rewrite below runs.
  skipTrailingSlashRedirect: true,
  // C:/tss has its own package.json + lockfile, so Next would otherwise infer
  // the monorepo root and nest the output under .next/standalone/tss-website.
  outputFileTracingRoot: __dirname,
  images: {
    // SECURITY: `/_next/image` is a public endpoint that fetches whatever
    // URL it's given -- wildcarding remotePatterns to '**' (any host, http
    // included) turned the image optimizer into an open fetcher/proxy
    // reachable by anyone, not just through images the app itself renders.
    // The only external <Image> sources in the app are Supabase Storage
    // URLs (avatars, game/music/podcast covers); scope to that.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
      ...(supabase?.protocol === 'https:' ? [{ protocol: 'https' as const, hostname: supabase.hostname }] : []),
    ],
  },
  async headers() {
    return [
      {
        source: '/sitemap.xml',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, s-maxage=3600',
          },
          {
            key: 'Content-Type',
            value: 'application/xml',
          },
          {
            key: 'Access-Control-Allow-Origin',
            value: '*',
          },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'",
          },
        ],
      },
      {
        source: '/robots.txt',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, s-maxage=3600',
          },
          {
            key: 'Content-Type',
            value: 'text/plain',
          },
          {
            key: 'Access-Control-Allow-Origin',
            value: '*',
          },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            // '0', not '1; mode=block': the old XSS auditor is gone from every
            // current browser, and where it lingered it could be abused to
            // blank out parts of a page. CSP below is the real protection.
            key: 'X-XSS-Protection',
            value: '0',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // No CDN hosts: nothing loads scripts from jsDelivr or Supabase,
              // and both serve files anyone can upload, which would let an
              // injected <script src> straight past this policy.
              // 'unsafe-eval' stays for the Unity WebGL build in /unity-game.
              "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://fonts.gstatic.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob: https:",
              // Tracks and episodes play from Supabase Storage, /dev/tools from a
              // file picked on the computer (blob:). Without this line both fall
              // back to default-src and the browser refuses to play them.
              `media-src 'self' blob: https:${supabase ? ` ${supabase.origin}` : ""}`,
              `connect-src 'self' https://api.supabase.co https://*.supabase.co wss://*.supabase.co${supabaseConnect}`,
              "frame-src 'self'",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "upgrade-insecure-requests",
            ].join('; '),
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(), camera=(), microphone=(), magnetometer=(), gyroscope=(), payment=()',
          },
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, proxy-revalidate',
          },
          // COOP: none of the app's window.open() calls (Steam/itch/Epic/
          // Spotify/YouTube links) rely on window.opener, so severing that
          // link for cross-origin popups is safe. CORP: nothing on the site
          // embeds our own pages/assets from another origin.
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'same-origin',
          },
        ],
      },
      {
        source: '/api/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          // Was `process.env.ALLOWED_ORIGIN || "'self'"` - 'self' quoted
          // like that is CSP syntax, not a valid Access-Control-Allow-Origin
          // value, so with ALLOWED_ORIGIN unset (the common case) every API
          // response sent that literal 7-character garbage string, which
          // browsers just discard. Omitting the header entirely in that
          // case is the correct "same-origin only" behavior - same-origin
          // requests never consult CORS headers at all, and cross-origin
          // fetches are blocked exactly as the broken value accidentally,
          // silently achieved.
          ...(process.env.ALLOWED_ORIGIN
            ? [{ key: 'Access-Control-Allow-Origin', value: process.env.ALLOWED_ORIGIN }]
            : []),
        ],
      },
      // Images matched the catch-all '/(.*)' above too, inheriting its
      // Cache-Control: no-store - iOS Safari specifically is known to fail
      // to render (or randomly blank out) images served with no-store, so
      // every image on the site could silently fail to draw there while
      // working fine elsewhere. These entries come after the catch-all, so
      // for these paths this Cache-Control overrides no-store instead of
      // stacking with it.
      {
        source: '/_next/image(.*)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
        ],
      },
      // Build output: every file name carries a content hash, so it never
      // changes under the same URL. Without this the catch-all's no-store
      // made every visit download ~0.7 MB of JS/CSS/fonts again from the
      // home server, and Cloudflare could not keep a copy either.
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/assets/(.*)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      // Site art and link-preview cards. Not immutable: kenic repaints a file
      // under the same name, so browsers re-check after an hour (and may
      // show the old one for up to a day while they do).
      {
        source: '/:dir(art|og)/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' },
        ],
      },
      // WebP copies of the painted art, named by the PNG's hash
      // (scripts/art/art-manifest.mjs), so they never change either. After the
      // /art rule above, so this one wins.
      {
        source: '/art/web/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      // "Made by / Powered by Two Steps Studio" badges are meant to be
      // embedded on other sites (ours and client sites), so only these files
      // relax the catch-all's same-origin CORP. Built by scripts/brand/build-badges.py.
      {
        source: '/badges/:path*',
        headers: [
          { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
        ],
      },
      // The /dev/tools tuner needs the microphone. Same override pattern as
      // above: only this one path relaxes microphone=() to (self) - our own
      // origin, no iframes - and the browser still asks the user first.
      // Everything else in the policy stays identical to the catch-all.
      {
        // Pages live under /pl and /en: '/dev/tools' alone never matched.
        source: '/:lang(pl|en)/dev/tools',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'geolocation=(), camera=(), microphone=(self), magnetometer=(), gyroscope=(), payment=()',
          },
        ],
      },
    ];
  },
  // PostHog (EU) behind our own origin: CSP stays 'self' and ad blockers
  // that block posthog.com don't drop the events.
  async rewrites() {
    return [
      { source: '/ingest/static/:path*', destination: 'https://eu-assets.i.posthog.com/static/:path*' },
      { source: '/ingest/:path*', destination: 'https://eu.i.posthog.com/:path*' },
    ];
  },
  async redirects() {
    return [
      {
        source: '/pages/index.html',
        destination: '/',
        permanent: true,
      },
      {
        source: '/pages/games.html',
        destination: '/games',
        permanent: true,
      },
      {
        // The E-Sport section itself was removed from the site (no
        // /e-sport route exists), so this used to redirect one dead legacy
        // URL straight into another 404 instead of somewhere real.
        source: '/pages/e-sport.html',
        destination: '/',
        permanent: true,
      },
      {
        source: '/pages/records.html',
        destination: '/records',
        permanent: true,
      },
      {
        source: '/pages/dev.html',
        destination: '/dev',
        permanent: true,
      },
      {
        // The real route is /settings (English) - src/app/ustawienia/
        // doesn't exist, so this legacy URL 404'd instead of redirecting.
        source: '/pages/ustawienia.html',
        destination: '/settings',
        permanent: true,
      },
      {
        // /services and /dev/services rendered the same content at two
        // URLs (same /api/services fetch, same UI) - /dev/services was
        // kept as the canonical page, so this consolidates the
        // duplicate-content signal onto one URL instead of leaving both
        // live.
        source: '/services',
        destination: '/dev/services',
        permanent: true,
      },
    ];
  },
  webpack: (config, { isServer }) => {
    config.optimization = {
      ...config.optimization,
      splitChunks: {
        chunks: 'all',
        cacheGroups: {
          default: false,
          vendors: false,
          commons: {
            name: 'commons',
            chunks: 'all',
            minChunks: 2,
          },
        },
      },
    };
    
    return config;
  },
};

export default nextConfig;
