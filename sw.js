const SCOPE_PATH = new URL(self.registration.scope).pathname;
const SCOPE_KEY = SCOPE_PATH.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
const CACHE_PREFIX = `grafia-questions-${SCOPE_KEY}-`;
const CACHE_NAME = `${CACHE_PREFIX}v1.15.0`;
const CORE_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css?v=1.15.0',
  './js/app.js?v=1.15.0',
  './js/db.js?v=1.15.0',
  './js/importer.js?v=1.15.0',
  './js/zip.js?v=1.15.0',
  './js/enem-strategy.js?v=1.15.0',
  './js/import-worker.js?v=1.15.0',
  './js/command-deduplicator.js?v=1.15.0',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isAppAsset = /\.(?:js|css|html|webmanifest)$/.test(url.pathname);
  if (request.mode === 'navigate' || isAppAsset) {
    event.respondWith(
      fetch(request, { cache: 'no-store' }).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const fallback = await cache.match('./index.html');
          if (fallback) return fallback;
        }
        return Response.error();
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
  );
});
