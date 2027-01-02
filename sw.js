// Service worker: lets the app open with no internet, and automatically pulls fresh versions when online.
const BUILD = '20b9f0b3';
const CACHE = 'sales-app-' + BUILD;
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
// Append ?v=BUILD on install fetches so GitHub Pages' 10-minute CDN cache can never serve stale HTML into a new cache.
const freshUrl = url => url + (url.includes('?') ? '&' : '?') + 'v=' + BUILD;

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(FILES.map(url => fetch(new Request(freshUrl(url), { cache: 'reload' })).then(res => { if (res.ok) return c.put(url, res); }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch Supabase or Google Maps
  // Never serve cached sw.js, version.json, or a cache-busted reload (?v=<new build>).
  if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/version.json')) return;
  if (url.searchParams.has('v') && url.searchParams.get('v') !== BUILD) return;
  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const net = fetch(new Request(req, { cache: 'no-cache' })).then(res => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
      if (hit) { void net; return hit; }
      return (await net) || (await cache.match('./index.html')) || new Response('Offline', { status: 503 });
    }),
  );
});
