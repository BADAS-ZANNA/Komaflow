// KomaFlow v12.2 Modular — Network-First Smart Service Worker (Zero Blocchi Cache su GitHub Pages!)
const SHELL_CACHE = 'komaflow-modular-v12-2';
const MEDIA_CACHE = 'komaflow-covers-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/data.js',
  './js/core.js',
  './js/engines.js',
  './js/reader.js',
  './js/pro-features.js'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== SHELL_CACHE && k !== MEDIA_CACHE).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // NETWORK-FIRST per HTML, CSS e JS del repo GitHub: scarica SEMPRE l'ultima versione aggiornata e usa la cache solo se sei Offline!
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req).then((netRes) => {
        if (netRes && netRes.status === 200) {
          const copy = netRes.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
        }
        return netRes;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  // Stale-While-Revalidate per librerie CDN (Tailwind, Lucide, Font)
  if (url.hostname.includes('tailwindcss.com') || url.hostname.includes('unpkg.com') || url.hostname.includes('fonts.g') || url.hostname.includes('cdnjs.cloudflare.com')) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const netFetch = fetch(req).then((res) => {
          if (res && res.status === 200) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || netFetch;
      })
    );
    return;
  }

  // Cache-First per Copertine Manga
  if (req.destination === 'image' && (url.hostname.includes('anilist.co') || url.hostname.includes('wsrv.nl') || url.hostname.includes('mangadex.org'))) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      }).catch(() => Response.error())
    );
  }
});
