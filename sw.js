// Caches the app files so the app also starts offline.
// Each release has its own cache: a page always gets all files of one version, never a mix.
// A new version is loaded completely in the background and takes over when the app asks for it
// (see app.js) or after the app was closed. Requests to ListenBrainz (other origin) are not touched.
const CACHE = 'wrapped-2026-12-20-10'; // change on every release
const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/app.js',
  'js/charts.js',
  'js/dashboard.js',
  'js/db.js',
  'js/format.js',
  'js/hall.js',
  'js/import.js',
  'js/library.js',
  'js/listenbrainz.js',
  'js/parse.js',
  'js/search.js',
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
  // cache: 'reload' bypasses the browser's HTTP cache, so the new version is really fetched.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = url.origin + url.pathname; // ignore ?query and #hash
  event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(key)) ?? fetch(event.request)));
});
