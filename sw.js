// Caches the app files so the app also starts offline.
// Strategy: answer from the cache, refresh it in the background (new version on the next start).
// Requests to ListenBrainz (other origin) are not touched.
const CACHE = 'wrapped';
const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/app.js',
  'js/dashboard.js',
  'js/db.js',
  'js/format.js',
  'js/import.js',
  'js/listenbrainz.js',
  'js/parse.js',
  'js/settings.js',
  'js/stats.js',
  'js/time.js',
  'js/wrapped.js',
  'lib/chart.umd.min.js',
  'lib/dexie.mjs',
  'icons/apple-touch-icon.png',
  'icons/favicon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = url.origin + url.pathname; // ignore ?query and #hash
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(key);
      const network = fetch(event.request).then((res) => {
        if (res.ok) cache.put(key, res.clone());
        return res;
      });
      if (!cached) return network;
      event.waitUntil(network.catch(() => {}));
      return cached;
    })
  );
});
