/* درع · Dar3 — offline shell. Same-origin assets only; external lookups always go to the network. */
const CACHE = 'dar3-et-v1';
const ASSETS = [
  './',
  'index.html',
  'style.css',
  'core.js',
  'qr.js',
  'app-manifest.json',
  'icon-192.png',
  'icon-512.png',
  'training.html',
  'logo.svg',
  'tajawal-ar-400.woff2',
  'tajawal-ar-700.woff2',
  'tajawal-la-400.woff2',
  'tajawal-la-700.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // never cache or intercept external APIs
  e.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req).then((res) => {
        if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      }).catch(() => hit);
      return hit || network;
    })
  );
});
