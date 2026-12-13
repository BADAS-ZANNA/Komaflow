// KomaFlow v12.9 Turbo — Service Worker: network-first con timeout (aggiornamenti immediati da GitHub, avvio rapido anche con rete lenta)
const VERSION = '12.9';
const SHELL_CACHE = 'komaflow-modular-v' + VERSION.replace(/\./g, '-');
const MEDIA_CACHE = 'komaflow-covers-v1';
const NETWORK_TIMEOUT_MS = 3500;
const CORE_ASSETS = [
  './', './index.html', './manifest.json',
  './css/styles.css', './css/tailwind.css',
  './js/data.js', './js/core.js', './js/engines.js', './js/reader.js', './js/pro-features.js',
  './vendor/lucide.min.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) =>
    // un file mancante non deve far fallire l'intera installazione
    Promise.all(CORE_ASSETS.map((u) => cache.add(u).catch(() => null)))
  ));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== MEDIA_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function networkFirst(req) {
  return new Promise((resolve) => {
    let settled = false;
    const fallback = () => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'));
    const timer = setTimeout(() => {
      if (settled) return;
      fallback().then((hit) => { if (hit && !settled) { settled = true; resolve(hit); } });
    }, NETWORK_TIMEOUT_MS);
    fetch(req).then((res) => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
      }
      if (!settled) { settled = true; clearTimeout(timer); resolve(res); }
    }).catch(() => {
      clearTimeout(timer);
      if (settled) return;
      fallback().then((hit) => { settled = true; resolve(hit || Response.error()); });
    });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(req));
    return;
  }

  // Font: stale-while-revalidate
  if (url.hostname.includes('fonts.g')) {
    event.respondWith(caches.open(SHELL_CACHE).then(async (cache) => {
      const cached = await cache.match(req);
      const net = fetch(req).then((res) => { if (res && res.status === 200) cache.put(req, res.clone()); return res; }).catch(() => cached);
      return cached || net;
    }));
    return;
  }

  // Copertine: cache-first
  if (req.destination === 'image' && (url.hostname.includes('anilist.co') || url.hostname.includes('wsrv.nl') || url.hostname.includes('mangadex.org'))) {
    event.respondWith(caches.open(MEDIA_CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => Response.error()));
  }
});
