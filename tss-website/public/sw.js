// Offline reading (decision 12): pages someone has opened stay readable
// without a network - Discover, game pages, the game library, profile,
// inventory - read-only. Purchases, posts and sign-in need the network
// anyway: POSTs and other API calls never come from the cache.
//
// - Pages: network first; the last good copy is the offline fallback.
//   Never cache-first: a cached page must not outlive a deploy.
// - /_next/static: cache first. File names carry a content hash, so a
//   cached file never goes stale; without it an offline page has no CSS/JS.
// - Images and fonts: cache first, at most MAX_MEDIA entries.
// - GET /api/games (the public catalog the library page reads): network
//   first with a cached fallback. No other API response is stored.
//
// Signing out clears PAGES and API (use-auth.tsx): they can hold the
// signed-in person's profile and balance.
//
// Bump VERSION to drop every cache on the next visit.
const VERSION = 'v4';
const PAGES = `tss-pages-${VERSION}`;
const STATIC = `tss-static-${VERSION}`;
const MEDIA = `tss-media-${VERSION}`;
const API = `tss-api-${VERSION}`;
const MAX_PAGES = 60;
const MAX_MEDIA = 200;
const CACHED_API = ['/api/games'];

// The painted picture on offlinePage(), saved while there is a network.
const OFFLINE_ART = '/art/color/empty-offline.png';

self.addEventListener('install', (event) => {
  caches.open(STATIC).then((cache) => cache.add(OFFLINE_ART)).catch(() => {});
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  const keep = [PAGES, STATIC, MEDIA, API];
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      // The page that installed this worker loaded before it was in
      // control, so save it now - otherwise the first page someone opens
      // is the one page missing offline.
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((windows) => Promise.all(windows.map((w) =>
        networkFirst(new Request(w.url, { credentials: 'same-origin' }), PAGES, MAX_PAGES).catch(() => {})
      )))
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

async function networkFirst(request, cacheName, max) {
  try {
    const response = await fetch(request);
    // Only full, plain successes: no redirects (a signed-out visit to
    // /profile redirects to /login) and nothing marked private to a fetch.
    if (response.status === 200 && response.type === 'basic' && !response.redirected) {
      const copy = response.clone();
      caches.open(cacheName).then((cache) => cache.put(request, copy)).then(() => max && trim(cacheName, max));
    }
    return response;
  } catch (error) {
    const cached = await caches.match(request, { ignoreVary: true });
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request, cacheName, max) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.status === 200) {
    const copy = response.clone();
    caches.open(cacheName).then((cache) => cache.put(request, copy)).then(() => max && trim(cacheName, max));
  }
  return response;
}

function offlinePage(request) {
  const pl = !new URL(request.url).pathname.startsWith('/en');
  const text = pl
    ? 'Strona jest chwilowo niedostępna. Sprawdź połączenie i odśwież za chwilę.'
    : 'The site is unavailable right now. Check your connection and refresh in a moment.';
  const again = pl ? 'Spróbuj ponownie' : 'Try again';
  // The link matters in the desktop app, which has no reload button.
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Two Steps Studio</title><body style="background:#f7f4ee;color:#1a1a1a;font:18px system-ui;display:grid;place-items:center;min-height:100vh;margin:0"><main style="text-align:center;padding:24px;max-width:28rem"><img src="${OFFLINE_ART}" alt="" width="800" height="600" style="width:100%;height:auto"><p>${text}</p><a href="" style="display:inline-block;padding:12px 24px;border-radius:12px;background:#1bbdbd;color:#1a1a1a;font-weight:700;text-decoration:none">${again}</a></main>`,
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // No network and no saved copy: answer with a small page instead of
    // rejecting, which the browser shows as its own bare network error.
    event.respondWith(networkFirst(request, PAGES, MAX_PAGES).catch(() => offlinePage(request)));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request, STATIC));
  } else if (CACHED_API.includes(url.pathname)) {
    event.respondWith(networkFirst(request, API));
  } else if (['image', 'font'].includes(request.destination) && !url.pathname.startsWith('/api/')) {
    event.respondWith(cacheFirst(request, MEDIA, MAX_MEDIA));
  }
  // Everything else (API, RSC payloads, analytics) goes to the network as
  // usual; offline it fails and the page shows its own error state.
});
